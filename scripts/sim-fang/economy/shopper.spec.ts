import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCharacter } from '../../../src/game-engine/character';
import { ITEM_CATALOG } from '../../../src/game-engine/constants/itemCatalog';
import { TUNING } from '../../../src/game-engine/constants/tuning';
import { createHabit } from '../../../src/game-engine/habits';
import { activeExpBoost } from '../../../src/game-engine/leveling';
import { createRng } from '../../../src/game-engine/rng';
import type { Character, Habit } from '../../../src/game-engine/types';
import { log, sum } from './ledger';
import { PRICES, sellPrice } from './prices';
import { createEcon, pickGoal, retarget, spendGems, spendGold, wantsRevive, wearAndSell, wornGear } from './shopper';

// These tests read a fixed sheet (the stage 0 draft), so tuning the real one doesn't move them.
const tuned = structuredClone(PRICES);
beforeEach(() => {
  Object.assign(PRICES, structuredClone(tuned), {
    items: { common: 30, uncommon: 90, rare: 360, epic: 1500, relic: 4800 },
    stock: tuned.stock,
    slots: [300, 800, 2000, 4500],
    upgrades: { enchant: [400, 800, 1600, 3200], overdrive: [1000, 2000, 4000], reroll: [200, 400, 800] },
    talentGold: { byHeight: [50, 100, 200, 350, 550, 800], top: 3000 },
  });
});
afterEach(() => {
  Object.assign(PRICES, structuredClone(tuned));
});

const WEEK = '2026-W02';
const DAY = '2026-01-05';

function hero(gold: number, extra: Partial<Character> = {}): Character {
  return { ...createCharacter(createRng(1), 'warrior'), level: 10, talentsUnlocked: true, gold, ...extra };
}

const habits: Habit[] = [createHabit('Run', 'daily', 'medium', false, createRng(2), undefined, true, false, 'warrior', false)];
const rares = ITEM_CATALOG.filter((item) => item.rarity === 'rare');

describe('spendGold', () => {
  it('buys the 5th slot when the goal is a slot', () => {
    const econ = createEcon('free', {});
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    const after = spendGold(hero(300), habits, econ, 1, 1, WEEK, createRng(3));
    expect(after.slotUpgrades).toBe(1);
    expect(after.gold).toBe(0);
    expect(sum(econ.ledger, { currency: 'gold', key: 'slots' })).toBe(300);
  });

  it('notes the 7th slot', () => {
    const econ = createEcon('free', {});
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    spendGold(hero(PRICES.slots[2], { slotUpgrades: 2 }), habits, econ, 1, 4, WEEK, createRng(3));
    expect(econ.hits['slot-7']).toEqual({ day: 4, climb: 1, climbDay: 4 });
    expect(sum(econ.ledger, { currency: 'count', key: 'slots' })).toBe(1);
  });

  it('buys a wearable rare from the stock at the shop price', () => {
    const econ = createEcon('free', {});
    econ.stock = { weekKey: WEEK, itemIds: [rares[0].id], deals: [] };
    econ.goal = { kind: 'item', itemId: rares[0].id, from: 'stock' };
    const after = spendGold(hero(360), habits, econ, 1, 2, WEEK, createRng(3));
    expect(after.equippedItemIds).toContain(rares[0].id);
    expect(sum(econ.ledger, { currency: 'gold', key: 'shop' })).toBe(360);
    expect(econ.hits['first-rare']).toEqual({ day: 2, climb: 1, climbDay: 2 });
    expect(econ.hits['first-uncommon']).toEqual({ day: 2, climb: 1, climbDay: 2 });
    expect(econ.hits['first-epic']).toBeUndefined();
    expect(sum(econ.ledger, { currency: 'count', key: 'shop' })).toBe(1);
    expect(econ.stock.itemIds).not.toContain(rares[0].id);
    expect(econ.catalog.has(rares[0].id)).toBe(true);
  });

  it('notes a bought rare as worn from the shop', () => {
    const econ = createEcon('free', {});
    econ.stock = { weekKey: WEEK, itemIds: [rares[0].id], deals: [] };
    econ.goal = { kind: 'item', itemId: rares[0].id, from: 'stock' };
    spendGold(hero(360), habits, econ, 1, 2, WEEK, createRng(3));
    expect(econ.hits['worn-rare']).toEqual({ day: 2, climb: 1, climbDay: 2, from: 'shop' });
    expect(econ.hits['worn-epic']).toBeUndefined();
    expect(econ.sources.get(rares[0].id)).toBe('shop');
  });

  it('buys nothing while saving for the prestige price', () => {
    const econ = createEcon('free', {});
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    econ.saving = true;
    const after = spendGold(hero(5000), habits, econ, 1, 1, WEEK, createRng(3));
    expect(after.gold).toBe(5000);
    expect(sum(econ.ledger, { currency: 'gold', flow: 'spend' })).toBe(0);
  });

  it('counts each upgrade bought by kind', () => {
    const econ = createEcon('free', {});
    econ.goal = { kind: 'overdrive' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    spendGold(hero(1000), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'count', key: 'overdrive' })).toBe(1);
    expect(sum(econ.ledger, { currency: 'count', key: 'upgrades' })).toBe(1);
  });

  it('buys an enchant without waiting for slots', () => {
    const econ = createEcon('free', {});
    econ.goal = { kind: 'enchant' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    spendGold(hero(400), habits, econ, 1, 1, WEEK, createRng(3));
    expect(econ.upgrades.enchant).toBe(1);
    expect(sum(econ.ledger, { currency: 'gold', key: 'upgrades' })).toBe(400);
  });

  it('lets an eager player buy a rank for each point first', () => {
    const econ = createEcon('free', { talentStyle: 'eager' });
    econ.points = 2;
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    const after = spendGold(hero(200), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'gold', key: 'talents' })).toBe(100);
    expect(econ.points).toBe(0);
    expect(after.slotUpgrades ?? 0).toBe(0);
  });

  it('gives a light player\'s talents a tenth of the climb\'s gold', () => {
    const econ = createEcon('free', { talentStyle: 'light' });
    log(econ.ledger, 1, 1, 'gold', 'earn', 'kills', 1000);
    econ.points = 5;
    econ.goal = { kind: 'reroll' };
    econ.upgrades.reroll = 2; // the next reroll costs 800, out of reach
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    spendGold(hero(1000), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'gold', key: 'talents' })).toBe(100);
    expect(econ.points).toBe(3);
  });

  it('needs a point for a rank', () => {
    const econ = createEcon('free', { talentStyle: 'eager' });
    econ.goal = { kind: 'reroll' };
    econ.upgrades.reroll = 2;
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    spendGold(hero(500), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'gold', key: 'talents' })).toBe(0);
    econ.points = 1;
    const after = spendGold(hero(500), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'gold', key: 'talents' })).toBe(50);
    expect(Object.values(after.talents ?? {}).reduce((a, b) => a + b, 0)).toBe(1);
    expect(econ.points).toBe(0);
  });
});

describe('wearAndSell', () => {
  it('notes the first rare and epic worn, with where each came from', () => {
    const epic = ITEM_CATALOG.find((item) => item.rarity === 'epic')!;
    const econ = createEcon('free', {});
    econ.sources.set(epic.id, 'drop');
    const after = wearAndSell(hero(0, { ownedItemIds: [epic.id] }), habits, econ, 7);
    expect(after.equippedItemIds).toContain(epic.id);
    expect(econ.hits['worn-epic']).toEqual({ day: 7, climb: 1, climbDay: 7, from: 'drop' });
    expect(econ.hits['worn-rare']).toEqual({ day: 7, climb: 1, climbDay: 7, from: 'drop' });
    expect(econ.hits['first-epic']).toBeUndefined();
  });

  it('reads an item nothing recorded as from elsewhere', () => {
    const econ = createEcon('free', {});
    const after = wearAndSell(hero(0, { ownedItemIds: [rares[0].id] }), habits, econ, 3);
    expect(wornGear(after, econ)).toEqual(['rare|other']);
  });

  it('notes when the catalog first holds every non-relic, then every item', () => {
    const econ = createEcon('free', {});
    for (const item of ITEM_CATALOG.filter((i) => i.rarity !== 'relic').slice(1)) econ.catalog.add(item.id);
    const last = ITEM_CATALOG.find((i) => i.rarity !== 'relic' && !econ.catalog.has(i.id))!;
    wearAndSell(hero(0), habits, econ, 5);
    expect(econ.hits['catalog-gear']).toBeUndefined();
    wearAndSell(hero(0, { ownedItemIds: [last.id] }), habits, econ, 6);
    expect(econ.hits['catalog-gear']?.day).toBe(6);
    expect(econ.hits['catalog-full']).toBeUndefined();
    for (const item of ITEM_CATALOG) econ.catalog.add(item.id);
    wearAndSell(hero(0), habits, econ, 9);
    expect(econ.hits['catalog-full']?.day).toBe(9);
  });
});

describe('retarget', () => {
  const epics = ITEM_CATALOG.filter((item) => item.rarity === 'epic');

  it('keeps saving for the same rarity when the saved-for item leaves at the turnover', () => {
    const econ = createEcon('free', {});
    const wearable = epics.filter((item) => wearAndSell(hero(0, { ownedItemIds: [item.id] }), habits, createEcon('free', {}), 1).equippedItemIds.includes(item.id));
    econ.stock = { weekKey: WEEK, itemIds: [rares[0].id, wearable[1].id], deals: [] };
    expect(retarget(hero(0), habits, econ, { kind: 'item', itemId: wearable[0].id, from: 'stock' })).toEqual({ kind: 'item', itemId: wearable[1].id, from: 'stock' });
  });

  it('goes on to a deal of the same rarity when the new stock sells it as one', () => {
    const econ = createEcon('free', {});
    const wearable = epics.filter((item) => wearAndSell(hero(0, { ownedItemIds: [item.id] }), habits, createEcon('free', {}), 1).equippedItemIds.includes(item.id));
    econ.catalog.add(wearable[1].id);
    econ.stock = { weekKey: WEEK, itemIds: [wearable[1].id], deals: [wearable[1].id] };
    expect(retarget(hero(0), habits, econ, { kind: 'item', itemId: wearable[0].id, from: 'stock' })).toEqual({ kind: 'item', itemId: wearable[1].id, from: 'deal' });
  });

  it('leaves the goal as it was when the item is still there, or none of its rarity is', () => {
    const econ = createEcon('free', {});
    econ.stock = { weekKey: WEEK, itemIds: [epics[0].id], deals: [] };
    const goal = { kind: 'item' as const, itemId: epics[0].id, from: 'stock' as const };
    expect(retarget(hero(0), habits, econ, goal)).toBe(goal);
    econ.stock = { weekKey: WEEK, itemIds: [rares[0].id], deals: [] };
    expect(retarget(hero(0), habits, econ, goal)).toBe(goal);
    expect(retarget(hero(0), habits, econ, { kind: 'slot' })).toEqual({ kind: 'slot' });
  });
});

describe('item goals', () => {
  const epic = ITEM_CATALOG.find((item) => item.rarity === 'epic')!;
  const pickItem = (gold: number, income: number) => {
    const econ = createEcon('free', { goalWeights: { slot: 0, item: 1, upgrade: 0 } });
    log(econ.ledger, 1, 1, 'gold', 'earn', 'kills', income * 3);
    econ.stock = { weekKey: WEEK, itemIds: [rares[0].id, epic.id], deals: [] };
    return pickGoal(hero(gold), habits, econ, createRng(4), 3);
  };

  it('aims for the best item it can afford within about 3 days', () => {
    expect(pickItem(100, 100)).toEqual({ kind: 'item', itemId: rares[0].id, from: 'stock' });
    expect(pickItem(1200, 100)).toEqual({ kind: 'item', itemId: epic.id, from: 'stock' });
  });

  it('saves for the best item when none is in reach', () => {
    expect(pickItem(0, 0)).toEqual({ kind: 'item', itemId: epic.id, from: 'stock' });
  });

  it('buys an item in both places from the cheaper', () => {
    const goal = () => {
      const econ = createEcon('free', { goalWeights: { slot: 0, item: 1, upgrade: 0 } });
      econ.catalog.add(epic.id);
      econ.stock = { weekKey: WEEK, itemIds: [epic.id], deals: [] };
      return pickGoal(hero(5000), habits, econ, createRng(4), 3);
    };
    expect(goal()).toEqual({ kind: 'item', itemId: epic.id, from: 'catalog' });
    PRICES.catalogShare = 1;
    expect(goal()).toEqual({ kind: 'item', itemId: epic.id, from: 'stock' });
  });

  it('buys a deal before the catalog, at the deal price', () => {
    const econ = createEcon('free', { goalWeights: { slot: 0, item: 1, upgrade: 0 } });
    econ.catalog.add(epic.id);
    econ.stock = { weekKey: WEEK, itemIds: [epic.id], deals: [epic.id] };
    expect(pickGoal(hero(5000), habits, econ, createRng(4), 3)).toEqual({ kind: 'item', itemId: epic.id, from: 'deal' });
    econ.goal = { kind: 'item', itemId: epic.id, from: 'deal' };
    spendGold(hero(450), habits, econ, 1, 3, WEEK, createRng(4));
    expect(sum(econ.ledger, { currency: 'gold', key: 'deal' })).toBe(450);
    expect(econ.sources.get(epic.id)).toBe('deal');
    expect(econ.stock).toMatchObject({ itemIds: [], deals: [] });
  });

  it('sells every item of catalogAll\'s rarities, found or not', () => {
    const goal = () => {
      const econ = createEcon('free', { goalWeights: { slot: 0, item: 1, upgrade: 0 } });
      econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
      return pickGoal(hero(5000), habits, econ, createRng(4), 3);
    };
    const got = goal();
    expect(got).toMatchObject({ kind: 'item', from: 'catalog' });
    expect(['common', 'uncommon']).toContain(ITEM_CATALOG.find((item) => got?.kind === 'item' && item.id === got.itemId)?.rarity);
    PRICES.catalogAll = [];
    expect(goal()).toBeNull();
  });
});

describe('balanced talents', () => {
  /** Talent gold spent from 900 earned, with 20 points and a reroll goal. */
  const talentSpend = () => {
    const econ = createEcon('free', { talentStyle: 'balanced' });
    log(econ.ledger, 1, 1, 'gold', 'earn', 'kills', 900);
    econ.points = 20;
    econ.goal = { kind: 'reroll' };
    econ.upgrades.reroll = 2;
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    spendGold(hero(900), habits, econ, 1, 1, WEEK, createRng(3));
    return sum(econ.ledger, { currency: 'gold', key: 'talents' });
  };

  it('get 40% of the climb\'s gold', () => {
    const spent = talentSpend();
    expect(spent).toBeGreaterThanOrEqual(240);
    expect(spent).toBeLessThanOrEqual(360);
  });

  it('reads the balanced share from the sheet', () => {
    const share = talentSpend();
    PRICES.talentShare.balanced = 0.5;
    const half = talentSpend();
    expect(half).toBeGreaterThan(share);
    expect(half).toBeLessThanOrEqual(450);
  });
});

describe('Gold Pouch', () => {
  it('opens the large pouch when the goal is short, then the small if still short, each once a day', () => {
    const econ = createEcon('heavy', {});
    econ.shortcutPot = 200;
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    const p = PRICES.gems.pouches;
    spendGold(hero(0), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'gems', key: 'pouch' })).toBe(p.large.gems + p.small.gems);
    spendGold(hero(0), habits, econ, 1, 1, WEEK, createRng(3));
    expect(sum(econ.ledger, { currency: 'gems', key: 'pouch' })).toBe(p.large.gems + p.small.gems);
  });

  it('opens no pouch when the gold covers the goal', () => {
    // The last slot, and only slots to aim for, so no short goal follows it.
    const econ = createEcon('heavy', { goalWeights: { slot: 1, item: 0, upgrade: 0 } });
    econ.shortcutPot = 200;
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    const after = spendGold(hero(PRICES.slots[3], { slotUpgrades: 3 }), habits, econ, 1, 1, WEEK, createRng(3));
    expect(after.slotUpgrades).toBe(4);
    expect(sum(econ.ledger, { currency: 'gems', key: 'pouch' })).toBe(0);
  });

  it('opens each at most every `everyDays` days, day 1 included', () => {
    PRICES.gems.pouches.everyDays = 2;
    const econ = createEcon('heavy', {});
    econ.shortcutPot = 500;
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    const pouches = [1, 2, 3].map((day) => {
      spendGold(hero(0), habits, econ, 1, day, WEEK, createRng(3));
      return sum(econ.ledger, { currency: 'gems', key: 'pouch', toDay: day });
    });
    const gems = PRICES.gems.pouches.large.gems + PRICES.gems.pouches.small.gems;
    expect(pouches).toEqual([gems, gems, 2 * gems]);
  });
});

describe('the talent reserve', () => {
  const reserveCase = (extra: Partial<Character>, points: number) => {
    const econ = createEcon('free', { talentStyle: 'balanced' });
    log(econ.ledger, 1, 1, 'gold', 'earn', 'kills', 900);
    econ.points = points;
    econ.goal = { kind: 'slot' };
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    return spendGold(hero(300, extra), habits, econ, 1, 1, WEEK, createRng(3));
  };

  it('holds nothing back while talents are locked', () => {
    expect(reserveCase({ level: 1, talentsUnlocked: false }, 5).slotUpgrades).toBe(1);
  });

  it('holds nothing back without a point to spend', () => {
    expect(reserveCase({}, 0).slotUpgrades).toBe(1);
  });
});

describe('pickGoal', () => {
  it('picks an upgrade only within a week of income', () => {
    const econ = createEcon('free', { goalWeights: { slot: 0, item: 0, upgrade: 1 } });
    econ.upgrades.overdrive = 2; // 4000 next
    econ.upgrades.reroll = 2; // 800 next
    econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    log(econ.ledger, 1, 1, 'gold', 'earn', 'kills', 700); // 100 held + 700 this week: the enchant (400) and reroll (800), not the Overdrive
    const picks = new Set(Array.from({ length: 40 }, (_, i) => pickGoal(hero(100), habits, econ, createRng(i), 7)!.kind));
    expect(picks).toEqual(new Set(['enchant', 'reroll']));
  });

  it('picks by weight and only open goals', () => {
    const slotOnly = createEcon('free', { goalWeights: { slot: 1, item: 0, upgrade: 0 } });
    slotOnly.stock = { weekKey: WEEK, itemIds: [], deals: [] };
    expect(pickGoal(hero(0), habits, slotOnly, createRng(4), 1)).toEqual({ kind: 'slot' });
    expect(pickGoal(hero(0, { slotUpgrades: 4 }), habits, slotOnly, createRng(4), 1)).toBeNull();
  });
});

describe('wearAndSell', () => {
  it('sells a worn item a swap replaces', () => {
    const econ = createEcon('free', {});
    const worn = rares.slice(0, 4).map((item) => item.id);
    const epic = ITEM_CATALOG.find((item) => item.rarity === 'epic')!;
    const before = hero(0, { equippedItemIds: worn, ownedItemIds: [...worn, epic.id] });
    const after = wearAndSell(before, habits, econ, 3);
    const sold = worn.filter((id) => !after.equippedItemIds.includes(id)).length;
    expect(after.equippedItemIds).toContain(epic.id);
    expect(sold).toBe(1);
    expect(sum(econ.ledger, { currency: 'gold', key: 'sell' })).toBe(sellPrice('rare') * sold);
    expect(after.gold).toBe(sellPrice('rare') * sold);
  });
});

const count = (ids: string[], rarity: string) => ids.filter((id) => ITEM_CATALOG.find((item) => item.id === id)?.rarity === rarity).length;

describe('relic guarantee', () => {
  const stock = PRICES.stock;
  beforeEach(() => {
    PRICES.stock = structuredClone(stock);
    PRICES.stock.bands.at(-1)!.relicChance = 1e-9; // relics can stock, but never by chance
  });
  afterEach(() => {
    PRICES.stock = stock;
  });

  it('puts a relic in the third stock after two dry ones', () => {
    const econ = createEcon('free', {});
    const h = hero(0, { level: 30 });
    for (const week of ['2026-W02', '2026-W03']) spendGold(h, habits, econ, 3, 1, week, createRng(4));
    expect(econ.dryStocks).toBe(2);
    spendGold(h, habits, econ, 3, 1, '2026-W04', createRng(4));
    expect(count(econ.stock!.itemIds, 'relic')).toBe(1);
    expect(econ.dryStocks).toBe(0);
  });

  it('starts the count again in a band without relics', () => {
    const econ = createEcon('free', {});
    econ.dryStocks = 2;
    spendGold(hero(0, { level: 20 }), habits, econ, 3, 1, WEEK, createRng(4));
    expect(econ.dryStocks).toBe(0);
  });
});

describe('gems', () => {
  it('revives every fall for a gem buyer, once a climb otherwise', () => {
    for (const payer of ['free', 'speed'] as const) {
      const econ = createEcon(payer, {});
      expect(wantsRevive(econ)).toBe(true);
      econ.revivedThisClimb = true;
      expect(wantsRevive(econ)).toBe(false);
      econ.revivedThisClimb = false;
      econ.account = { ...econ.account, gems: PRICES.gems.revive - 1 };
      expect(wantsRevive(econ)).toBe(false);
    }
    const heavy = createEcon('heavy', {});
    heavy.revivedThisClimb = true;
    expect(wantsRevive(heavy)).toBe(true);
  });

  it('buys a free player dungeons only, a revive kept back', () => {
    const econ = createEcon('free', {});
    const g = PRICES.gems;
    econ.account = { ...econ.account, gems: g.dungeon + g.revive - 1 };
    spendGems(hero(0), econ, 1, DAY);
    expect(econ.hits['first-dungeon']).toBeUndefined();
    econ.account = { ...econ.account, gems: 3 * g.dungeon + g.heroSkin + g.revive };
    spendGems(hero(0), econ, 2, DAY);
    expect([econ.hits['first-dungeon']?.day, econ.hits['second-dungeon']?.day, econ.hits['first-skin']]).toEqual([2, 2, undefined]);
    expect(sum(econ.ledger, { currency: 'gems', key: 'dungeon' })).toBe(3 * g.dungeon);
    expect(econ.looks).toEqual([]);
  });

  it('buys a payer the first dungeon, then the hero skin, then the second dungeon', () => {
    const econ = createEcon('light', {});
    const g = PRICES.gems;
    econ.account = { ...econ.account, gems: g.dungeon + g.heroSkin + g.revive - 1 };
    spendGems(hero(0), econ, 2, DAY);
    expect([econ.hits['first-dungeon']?.day, econ.hits['first-skin']]).toEqual([2, undefined]);
    econ.account = { ...econ.account, gems: g.heroSkin + g.dungeon + g.revive };
    spendGems(hero(0), econ, 3, DAY);
    expect([econ.hits['first-skin']?.day, econ.hits['second-dungeon']?.day]).toEqual([3, 3]);
    expect(econ.account.gems).toBe(g.revive);
  });

  it('gives a speed spender no looks and puts its gems into savers', () => {
    const econ = createEcon('speed', {});
    econ.account = { ...econ.account, gems: 200 };
    const after = spendGems(hero(0), econ, 1, DAY);
    expect(econ.hits['first-dungeon']).toBeUndefined();
    expect(sum(econ.ledger, { currency: 'gems', key: 'double-exp' })).toBe(PRICES.gems.doubleExp);
    expect(activeExpBoost(after, DAY)?.bonus).toBe(TUNING.DOUBLE_EXP_BONUS);
    expect(econ.account.gems).toBe(PRICES.gems.revive + 7 * PRICES.gems.freezePerDay);
  });

  it('drinks the EXP Potion when Double EXP is off the list, and nothing while a boost runs', () => {
    const econ = createEcon('free', { shortcuts: ['exp'] });
    econ.looks = [];
    econ.shortcutPot = 100;
    const boosted = spendGems(hero(0), econ, 1, DAY);
    expect(sum(econ.ledger, { currency: 'gems', key: 'exp' })).toBe(PRICES.gems.expPotion);
    spendGems(boosted, econ, 2, '2026-01-06');
    expect(sum(econ.ledger, { currency: 'gems', key: 'exp' })).toBe(PRICES.gems.expPotion);
  });

  it('pays a heavy payer\'s gems on day 1, half to shortcuts, and buys the first dungeon', () => {
    const econ = createEcon('heavy', {});
    spendGems(hero(0), econ, 1, DAY);
    expect(sum(econ.ledger, { currency: 'gems', key: 'bought' })).toBe(500);
    expect(econ.shortcutPot).toBe(250);
    expect(econ.hits['first-dungeon']?.day).toBe(1);
    expect(econ.hits['first-skin']).toBeUndefined();
    expect(econ.account.gems).toBe(30 + 250 - PRICES.gems.dungeon);
  });
});
