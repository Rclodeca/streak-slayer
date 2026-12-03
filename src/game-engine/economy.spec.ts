import { describe, expect, it } from 'vitest';
import { TALENT_DEFS } from './constants/talentTree';
import {
  DAILY_PURSE_BOSS_KILLS,
  FREE_GEM_SOURCES,
  GEM_WARE_PRICES,
  GOLD_POUCH,
  ITEM_PRICES,
  LEVEL_GEM_MILESTONES,
  REVIVE_GEMS,
  SERVICE_PRICES,
  SHOP_PRICE_FACTOR,
  SKIN_PRICES,
  SLOT_PRICES,
  SLOT_PRICE_FACTORS,
  TALENT_COST,
  TALENT_RANK_BOSS_KILLS,
  UPGRADE_PRICES,
  bossGold,
  goldPrice,
  goldPriceFactor,
  ladderPrice,
  pouchGold,
  prestigeGold,
  purseGold,
  roundPrice,
  sellPrice,
  servicePrice,
  slotPrice,
  talentRankGold,
  trialGold,
  warePrice,
} from './constants/economy';
import { talentMaxRank } from './talents';
import { TRIAL_GEMS_TOTAL, TRIAL_GOLD_KILLS_TOTAL, TRIAL_SETS } from './constants/trials';

const sumGems = (from: number, to: number) => {
  let total = 0;
  for (let n = from; n <= to; n++) total += TALENT_COST(n, 1, 0).gems;
  return total;
};
// Every main and offshoot takes one more rank per Deeper roots (two of them); tops don't.
const totalRanks = TALENT_DEFS.reduce((s, d) => s + d.maxRank + (d.kind === 'top' ? 0 : 2), 0);

describe('the gem price sheet', () => {
  it('the tree runs to 163 ranks', () => expect(totalRanks).toBe(163));

  it('the tree costs the spec gem bands', () => {
    expect([3, 4, 20, 21, 40, 41, 60, 61, 163].map((n) => TALENT_COST(n, 1, 0).gems)).toEqual([0, 2, 2, 3, 3, 4, 4, 5, 5]);
  });

  it('the whole tree is 689 gems, the base tree 359', () => {
    expect(sumGems(1, totalRanks)).toBe(689);
    expect(sumGems(1, 97)).toBe(359);
  });

  it('level milestones run to 70 and pay 120', () => {
    expect(LEVEL_GEM_MILESTONES.map((m) => m.level)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70]);
    expect(LEVEL_GEM_MILESTONES.map((m) => m.gems)).toEqual([4, 4, 4, 4, 8, 8, 8, 8, 12, 12, 12, 12, 12, 12]);
  });

  it('the one-time sources total 925', () => {
    expect(FREE_GEM_SOURCES).toEqual({ start: 30, levels: 120, trials: 275, dungeonFirstClears: 100, prestige: 400 });
  });

  it('one-time gems cover the tree, a hero skin and two revives, with 86 to spare', () => {
    const oneTime = Object.values(FREE_GEM_SOURCES).reduce((a, b) => a + b, 0);
    const need = sumGems(1, totalRanks) + SKIN_PRICES.hero + 2 * REVIVE_GEMS;
    expect(need).toBe(839);
    expect(oneTime - need).toBe(86);
  });

  it('prices the gem sinks', () => {
    expect(REVIVE_GEMS).toBe(15);
    expect(SKIN_PRICES).toEqual({ hero: 120, home: 90, arena: 90, premium: 150 });
    expect(GEM_WARE_PRICES).toEqual({ rare: 6, epic: 12, relic: 20 });
    expect(GOLD_POUCH.gems).toBe(15);
  });

  it('the trial sets pay 275 gems and 4 boss kills of gold', () => {
    expect(TRIAL_GEMS_TOTAL).toBe(275);
    expect(TRIAL_GOLD_KILLS_TOTAL).toBe(4);
  });

  it('every trial rung pays at least the one before it, and gems rise where gold stops', () => {
    for (const set of TRIAL_SETS) {
      set.rungs.slice(1).forEach((rung, i) => {
        const before = set.rungs[i];
        const label = `${set.id}: ${rung.deed}`;
        expect(rung.gems, label).toBeGreaterThanOrEqual(before.gems);
        if (before.goldKills && !rung.goldKills) expect(rung.gems, label).toBeGreaterThan(before.gems);
        else expect(rung.goldKills ?? 0, label).toBeGreaterThanOrEqual(before.goldKills ?? 0);
      });
    }
  });
});

describe('economy gold sheet', () => {
  it('bossGold rises with the boss', () => expect(bossGold(10)).toBeGreaterThan(bossGold(1)));

  it('ware prices climb with rarity and the boss', () => {
    expect(warePrice('common', 1, 2)).toBeLessThan(warePrice('rare', 1, 2));
    expect(warePrice('rare', 1, 2)).toBeLessThan(warePrice('relic', 1, 2));
    expect(warePrice('rare', 10, 2)).toBeGreaterThan(warePrice('rare', 1, 2));
  });

  it("an epic costs about three bosses' worth (4 × the run price factor)", () => {
    for (const i of [1, 10, 30]) {
      const bosses = warePrice('epic', i, 2) / bossGold(i);
      expect(bosses).toBeGreaterThanOrEqual(2.5);
      expect(bosses).toBeLessThanOrEqual(3.5);
    }
  });

  it('roundPrice rounds to 5', () => {
    expect(roundPrice(52)).toBe(50);
    expect(roundPrice(1)).toBe(5);
  });
});

describe('the gold price sheet', () => {
  it('prices rise 0.1 per prestige rank from 0.8, clamped to the ladder', () => {
    expect([0, 1, 2, 3, 4, 5].map(goldPriceFactor)).toEqual([0.8, 0.9, 1, 1.1, 1.2, 1.3]);
    expect(goldPriceFactor(-1)).toBe(0.8);
    expect(goldPriceFactor(2.7)).toBe(1);
    expect(goldPriceFactor(9)).toBe(1.3);
  });

  it('a price is boss kills at the current boss, times the factor, rounded to 5', () => {
    expect(goldPrice(1, 10, 2)).toBe(140); // 140 × 1.0
    expect(goldPrice(1, 10, 0)).toBe(110); // 112 → 110
    expect(goldPrice(0.5, 1, 0)).toBe(20);
  });

  it('a talent rank is half a kill, whatever ranks came before', () => {
    expect(TALENT_COST(1, 20, 2).gold).toBe(120);
    expect(TALENT_COST(150, 20, 2).gold).toBe(120);
    expect(TALENT_COST(150, 20, 4).gold).toBe(145); // 144 → 145
  });

  it('slots, services and the climbs follow the spec', () => {
    // Each × RUN_PRICE_FACTOR (0.7), rounded to 5.
    expect([0, 1, 2, 3].map((u) => slotPrice(u, 10, 2))).toEqual([195, 390, 590, 785]);
    expect(slotPrice(4, 10, 2)).toBeNull();
    expect([0, 1, 2].map((b) => servicePrice('enchant', b, 10, 2))).toEqual([295, 590, 1175]);
    expect([0, 1].map((b) => servicePrice('reroll', b, 10, 2))).toEqual([195, 390]);
    expect([0, 1].map((b) => servicePrice('overdrive', b, 10, 2))).toEqual([490, 980]);
  });

  it('the Pouch pays more after a prestige; the purse does not', () => {
    expect(pouchGold(10, 4)).toBeGreaterThan(pouchGold(10, 0));
    expect(purseGold(10)).toBe(30); // 0.2 × 140 = 28 → 30
  });
});

describe('the fixed gold prices', () => {
  it('items cost the same at every boss and prestige; a sale takes 0.3', () => {
    expect(ITEM_PRICES).toEqual({ common: 30, uncommon: 235, rare: 375, epic: 1235, relic: 2110 });
    expect((['common', 'uncommon', 'rare', 'epic', 'relic'] as const).map(sellPrice)).toEqual([10, 70, 115, 370, 635]);
  });

  it('slots cost 255 to 1,040', () => expect(SLOT_PRICES).toEqual([255, 535, 780, 1040]));

  it('the upgrade ladders take the nth step on the nth buy, the last repeating', () => {
    const steps = (ladder: readonly number[], n: number) => Array.from({ length: n }, (_, i) => ladderPrice(ladder, i));
    expect(steps(UPGRADE_PRICES.enchant, 9)).toEqual([1370, 2130, 3300, 5120, 7945, 12325, 19120, 29660, 29660]);
    expect(steps(UPGRADE_PRICES.overdrive, 4)).toEqual([385, 770, 1545, 1545]);
    expect(steps(UPGRADE_PRICES.reroll, 4)).toEqual([145, 310, 660, 660]);
  });

  it('a talent rank costs its node height’s gold, a top node 1,500', () => {
    const ids = ['might', 'precision', 'keen-edge', 'brawn', 'arcana', 'might-2', 'precision-2', 'leech', 'executioner', 'unbroken', 'blessed'] as const;
    expect(ids.map(talentRankGold)).toEqual([25, 50, 50, 100, 175, 275, 400, 400, 1500, 1500, 1500]);
  });

  it('the whole tree, both Deeper roots included, is 32,050 gold', () => {
    expect(TALENT_DEFS.reduce((s, d) => s + talentMaxRank({ prestige: 5 }, d) * talentRankGold(d.id), 0)).toBe(32050);
  });

  it('prestige costs 1,000 to 3,060, the last step repeating', () => {
    expect([0, 1, 2, 3, 4, 5].map(prestigeGold)).toEqual([1000, 1325, 1750, 2315, 3060, 3060]);
  });

  it('trial gold is boss kills at the current boss, no factor', () => {
    expect(trialGold(0.5, 10)).toBe(roundPrice(0.5 * bossGold(10)));
    expect(trialGold(0.5, 10)).toBe(70);
    expect(trialGold(0, 10)).toBe(0);
  });
});

describe('the gold budget', () => {
  // The gold spec §6 climbs: a good player, one talent rank per level gained, no deaths. Climb I adds the trial gold (trial sets spec §2).
  const CLIMBS = [
    { prestige: 0, days: 45, bosses: 34, ranks: 29 },
    { prestige: 1, days: 55, bosses: 44, ranks: 39 },
    { prestige: 2, days: 65, bosses: 52, ranks: 49 },
    { prestige: 3, days: 75, bosses: 62, ranks: 46 },
    { prestige: 4, days: 85, bosses: 72, ranks: 0 },
  ];
  type Climb = (typeof CLIMBS)[number];
  const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);
  const svc = (id: keyof typeof SERVICE_PRICES, n: number) => SERVICE_PRICES[id].base * SERVICE_PRICES[id].climb ** n;
  // All in boss kills, unrounded.
  const core = (c: Climb) =>
    sum(SLOT_PRICE_FACTORS) +
    TALENT_RANK_BOSS_KILLS * c.ranks +
    Math.floor(c.days / 3) * 0.4 + // Health Potions: 0.4 per 3-day window, one kill each
    2 * SERVICE_PRICES.reroll.base + // two rerolls on different turns
    svc('enchant', 0);
  // §6's full extras list, in order: 2nd enchant, Overdrive, a 3rd reroll, rare, rare, epic, rare, 3rd enchant, 2nd Overdrive, epic.
  const { rare, epic } = SHOP_PRICE_FACTOR;
  const extras = sum([svc('enchant', 1), svc('overdrive', 0), SERVICE_PRICES.reroll.base, rare, rare, epic, rare, svc('enchant', 2), svc('overdrive', 1), epic]);
  // Trial gold sits on the easiest rungs, all reached in climb I, and is already priced with the factor.
  const trialGold = (c: Climb) => (c.prestige === 0 ? TRIAL_GOLD_KILLS_TOTAL : 0);
  const earned = (c: Climb) => (c.bosses + DAILY_PURSE_BOSS_KILLS * c.days) / goldPriceFactor(c.prestige) + trialGold(c);

  it('the full extras list is 50.5 kills', () => expect(extras).toBe(50.5));

  it.each(CLIMBS)('climb at prestige $prestige covers its core build', (c) => expect(earned(c)).toBeGreaterThanOrEqual(core(c)));

  it.each(CLIMBS)('climb at prestige $prestige leaves a choice: not every extra', (c) => expect(earned(c)).toBeLessThan(core(c) + extras));
});
