// The price sheet, pinned: fixed gold prices (the economy rework, stage 1),
// the free gem sources and the gem sinks.
import { describe, expect, it } from 'vitest';
import { TALENT_DEFS } from './constants/talentTree';
import {
  CATALOG_ALL,
  FREE_GEM_SOURCES,
  GEM_WARE_PRICES,
  GOLD_POUCH,
  ITEM_PRICES,
  LEVEL_GEM_MILESTONES,
  RESTOCK_CAP,
  RESTOCK_GEMS,
  REVIVE_GEMS,
  SKIN_PRICES,
  SLOT_PRICES,
  UPGRADE_PRICES,
  WEEKLY_STOCK,
  bossGold,
  catalogPrice,
  dealPrice,
  ladderPrice,
  pouchGold,
  prestigeGold,
  purseGold,
  restockFee,
  roundPrice,
  sellPrice,
  servicePrice,
  slotPrice,
  talentRankGold,
  tonicPrice,
  trialGold,
  warePrice,
} from './constants/economy';
import { talentMaxRank } from './talents';
import { TRIAL_GEMS_TOTAL, TRIAL_GOLD_KILLS_TOTAL, TRIAL_SETS } from './constants/trials';

// Every main and offshoot takes one more rank per Deeper roots (two of them); tops don't.
const totalRanks = TALENT_DEFS.reduce((s, d) => s + d.maxRank + (d.kind === 'top' ? 0 : 2), 0);

describe('the gem price sheet', () => {
  it('the tree runs to 163 ranks', () => expect(totalRanks).toBe(163));

  it('level milestones run to 70 and pay 120', () => {
    expect(LEVEL_GEM_MILESTONES.map((m) => m.level)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70]);
    expect(LEVEL_GEM_MILESTONES.map((m) => m.gems)).toEqual([4, 4, 4, 4, 8, 8, 8, 8, 12, 12, 12, 12, 12, 12]);
  });

  it('the one-time sources total 925', () => {
    expect(FREE_GEM_SOURCES).toEqual({ start: 30, levels: 120, trials: 275, dungeonFirstClears: 100, prestige: 400 });
  });

  it('one-time gems cover a hero skin and two revives, with 775 to spare (talents take no gems)', () => {
    const oneTime = Object.values(FREE_GEM_SOURCES).reduce((a, b) => a + b, 0);
    const need = SKIN_PRICES.hero + 2 * REVIVE_GEMS;
    expect(need).toBe(150);
    expect(oneTime - need).toBe(775);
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

  it('ware prices climb with rarity and ignore the boss', () => {
    expect(warePrice('common')).toBeLessThan(warePrice('rare'));
    expect(warePrice('rare')).toBeLessThan(warePrice('relic'));
    expect(warePrice('rare')).toBe(ITEM_PRICES.rare);
  });

  it('a restock is 100 gold, doubling; a potion 60', () => {
    expect([0, 1, 2].map(restockFee)).toEqual([100, 200, 400]);
    expect(tonicPrice()).toBe(60);
  });

  it('roundPrice rounds to 5', () => {
    expect(roundPrice(52)).toBe(50);
    expect(roundPrice(1)).toBe(5);
  });

  it('slots and services follow their ladders, at every boss and prestige', () => {
    expect([0, 1, 2, 3].map((u) => slotPrice(u))).toEqual([255, 535, 780, 1040]);
    expect(slotPrice(4)).toBeNull();
    expect([0, 1, 2].map((b) => servicePrice('enchant', b))).toEqual([1370, 2130, 3300]);
    expect([0, 1].map((b) => servicePrice('reroll', b))).toEqual([145, 310]);
    expect([0, 1].map((b) => servicePrice('overdrive', b))).toEqual([385, 770]);
  });

  it('the Pouch pays three kills at the current boss; the purse a fifth of one', () => {
    expect(pouchGold(10)).toBe(420);
    expect(purseGold(10)).toBe(30); // 0.2 × 140 = 28 → 30
  });
});

describe('the fixed gold prices', () => {
  it('items cost the same at every boss and prestige; a sale takes 0.2', () => {
    expect(ITEM_PRICES).toEqual({ common: 30, uncommon: 235, rare: 375, epic: 1235, relic: 2110 });
    expect((['common', 'uncommon', 'rare', 'epic', 'relic'] as const).map(sellPrice)).toEqual([5, 45, 75, 245, 420]);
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

describe('the weekly stock and the permanent shop', () => {
  const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'relic'] as const;

  it('sells the permanent shop at 60% and a deal at 30%', () => {
    expect(RARITIES.map(catalogPrice)).toEqual([20, 140, 225, 740, 1265]);
    expect(RARITIES.map(dealPrice)).toEqual([10, 70, 115, 370, 635]);
    expect(CATALOG_ALL).toEqual(['common', 'uncommon']);
  });

  it('stocks 4 a week by level band, and restocks for 10 gems once a day', () => {
    expect(WEEKLY_STOCK).toEqual({
      size: 4,
      bands: [
        { fromLevel: 1, counts: {}, rest: 'rare', relicChance: 0 },
        { fromLevel: 5, counts: { epic: 2 }, rest: 'rare', relicChance: 0 },
        { fromLevel: 30, counts: { epic: [1, 3] }, rest: 'rare', relicChance: 1 / 3 },
      ],
      relicAfterDry: 2,
      unfoundOnly: true,
    });
    expect([RESTOCK_GEMS, RESTOCK_CAP]).toEqual([10, 1]);
  });
});
