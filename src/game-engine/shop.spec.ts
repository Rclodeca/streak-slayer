import { describe, expect, it } from 'vitest';
import { ITEM_PRICES, PIN_CAP, WEEKLY_STOCK } from './constants/economy';
import { ITEM_CATALOG } from './items';
import { createRng } from './rng';
import { createAccount, foundOf, recordFound } from './account';
import type { Account } from './account';
import { buyCatalog, buyWeekly, canPinMore, catalogEntries, catalogState, drawStock, pinWare, restockState, restockWeek, sellItem, stockWeek, weekDaysLeft, weeklyPrice, weeklyState } from './shop';
import type { Character } from './types';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  const starterStats = { physicalDamage: 10, magicDamage: 10, healing: 6, health: 50, trueDamage: 6 };
  return {
    level: 10,
    exp: 0,
    starterStats,
    currentHealth: starterStats.health,
    ownedItemIds: [],
    equippedItemIds: [],
    critChance: 0.01,
    ...overrides,
  };
}

describe('sellItem', () => {
  const first = (rarity: string) => ITEM_CATALOG.find((item) => item.rarity === rarity)!.id;

  it('a sold rare pays 75 and leaves the hero', () => {
    const id = first('rare');
    const result = sellItem(makeCharacter({ gold: 100, ownedItemIds: [id], equippedItemIds: [id] }), id)!;
    expect(result.gold).toBe(75);
    expect(result.character.gold).toBe(175);
    expect(result.character.ownedItemIds).not.toContain(id);
    expect(result.character.equippedItemIds).not.toContain(id);
  });

  it('an enchanted epic sells at its rarity’s price, not double', () => {
    const id = first('epic');
    const result = sellItem(makeCharacter({ ownedItemIds: [id], equippedItemIds: [id], doubledItemIds: [id] }), id)!;
    expect(result.gold).toBe(245);
    expect(result.character.doubledItemIds).not.toContain(id);
  });

  it('a relic sells for 420 and stays earned', () => {
    const id = first('relic');
    const result = sellItem(makeCharacter({ ownedItemIds: [id], equippedItemIds: [id], earnedRelicIds: [id] }), id)!;
    expect(result.gold).toBe(420);
    expect(result.character.earnedRelicIds).toEqual([id]);
  });

  it('an item not owned sells for nothing', () => {
    expect(sellItem(makeCharacter({ gold: 100 }), first('rare'))).toBeNull();
  });
});

describe('drawStock', () => {
  // The weekly stock's draw, which the run sim plays too (scripts/sim/economy/shopper.ts).
  const hero = (extra: Partial<Character> = {}) => makeCharacter(extra);
  const count = (ids: string[], rarity: string) => ids.filter((id) => ITEM_CATALOG.find((item) => item.id === id)?.rarity === rarity).length;
  const ids = (level: number, seed: number, extra: Partial<Character> = {}, found?: Set<string>) => drawStock(hero({ level, ...extra }), createRng(seed), WEEKLY_STOCK, false, found).itemIds;
  const stocks = (level: number, n: number, extra: Partial<Character> = {}) => Array.from({ length: n }, (_, seed) => ids(level, seed, extra));
  const counts = (stock: string[]) => ['common', 'uncommon', 'rare', 'epic', 'relic'].map((rarity) => count(stock, rarity));
  const of = (rarities: string[]) => new Set(ITEM_CATALOG.filter((item) => rarities.includes(item.rarity)).map((item) => item.id));

  it('stocks 2 uncommons and 2 rares below level 5', () => {
    for (const stock of stocks(4, 20)) expect(counts(stock)).toEqual([0, 2, 2, 0, 0]);
  });

  it('stocks 2 epics, up to 1 uncommon and the rest rares from level 5 to 29', () => {
    const all = [...stocks(5, 20), ...stocks(29, 20)];
    for (const stock of all) expect([[0, 0, 2, 2, 0], [0, 1, 1, 2, 0]]).toContainEqual(counts(stock));
    expect(new Set(all.map((stock) => count(stock, 'uncommon')))).toEqual(new Set([0, 1]));
  });

  it('stocks rares in place of uncommons once every uncommon is found', () => {
    for (let seed = 0; seed < 10; seed++) expect(counts(ids(1, seed, {}, of(['uncommon'])))).toEqual([0, 0, 4, 0, 0]);
  });

  it('stocks 1–3 epics and the rest rares from level 30, a relic in about a third', () => {
    const all = stocks(30, 90);
    for (const stock of all) {
      const [common, uncommon, rare, epic, relic] = counts(stock);
      expect(stock).toHaveLength(4);
      expect(common + uncommon).toBe(0);
      expect(epic).toBeGreaterThanOrEqual(1);
      expect(epic).toBeLessThanOrEqual(3);
      expect(relic).toBeLessThanOrEqual(1);
      expect(rare + relic).toBe(4 - epic);
    }
    expect(new Set(all.map((stock) => count(stock, 'epic')))).toEqual(new Set([1, 2, 3]));
    const share = all.filter((stock) => count(stock, 'relic') > 0).length / all.length;
    expect(share).toBeGreaterThan(0.2);
    expect(share).toBeLessThan(0.5);
  });

  it('leaves out what the hero owns, and fills from the band\'s other rarity when one runs dry', () => {
    const owned = [...of(['uncommon', 'rare'])];
    for (const stock of stocks(5, 10, { ownedItemIds: owned })) expect(counts(stock)).toEqual([0, 0, 0, 4, 0]);
  });

  it('leaves out every item found before with unfoundOnly, and only then', () => {
    const found = new Set(ITEM_CATALOG.filter((item) => item.rarity === 'rare' || item.rarity === 'epic').slice(0, 20).map((item) => item.id));
    const seen = (unfoundOnly: boolean) => Array.from({ length: 30 }, (_, seed) => drawStock(hero({ level: 30 }), createRng(seed), { ...WEEKLY_STOCK, unfoundOnly }, false, found).itemIds).flat();
    expect(seen(true).some((id) => found.has(id))).toBe(false);
    expect(seen(false).some((id) => found.has(id))).toBe(true);
  });

  it('makes up the slots no unfound item can fill with deals, after one relic', () => {
    const lastEpic = ITEM_CATALOG.find((item) => item.rarity === 'epic')!.id;
    const found = new Set([...of(['rare', 'epic'])].filter((id) => id !== lastEpic));
    for (let seed = 0; seed < 10; seed++) {
      const stock = drawStock(hero({ level: 30 }), createRng(seed), WEEKLY_STOCK, false, found);
      expect(stock.itemIds).toHaveLength(4);
      const unfound = stock.itemIds.filter((id) => !stock.deals.includes(id));
      expect(unfound).toHaveLength(2);
      expect(unfound).toContain(lastEpic);
      expect(count(stock.itemIds, 'relic')).toBe(1);
      expect(stock.deals).toHaveLength(2);
      expect(stock.deals.every((id) => found.has(id))).toBe(true);
    }
  });

  it('sells only deals below level 5 once every uncommon and rare is found', () => {
    const stock = drawStock(hero({ level: 1 }), createRng(1), WEEKLY_STOCK, false, of(['uncommon', 'rare']));
    expect(counts(stock.itemIds)).toEqual([0, 2, 2, 0, 0]);
    expect(stock.deals).toEqual(stock.itemIds);
  });

  it('always has a relic when forced, while one is unfound', () => {
    for (let seed = 0; seed < 10; seed++) {
      expect(count(drawStock(hero({ level: 30 }), createRng(seed), WEEKLY_STOCK, true).itemIds, 'relic')).toBe(1);
    }
  });

  it('still stocks 4 items when forced and every relic is held', () => {
    const stock = ids(30, 1, { ownedItemIds: [...of(['relic'])] });
    expect(stock).toHaveLength(4);
    expect(count(stock, 'relic')).toBe(0);
  });
});

describe('the weekly stock', () => {
  // 2026-12-02 is a Wednesday; its week starts Monday 2026-11-30.
  const WED = '2026-12-02';
  const MON = '2026-11-30';
  const rarityOfId = (id: string) => ITEM_CATALOG.find((item) => item.id === id)!.rarity;
  const ids = (account: Account) => account.weeklyStock!.wares.map((ware) => ware.itemId);
  const stocked = (level: number, seed = 1, account: Account = createAccount(), extra: Partial<Character> = {}) =>
    stockWeek(account, makeCharacter({ level, ...extra }), WED, createRng(seed));
  const of = (rarities: string[]) => ITEM_CATALOG.filter((item) => rarities.includes(item.rarity)).map((item) => item.id);

  it('draws four for the week once, and hands the same account back the rest of the week', () => {
    const account = stocked(12);
    expect(account.weeklyStock).toMatchObject({ weekKey: MON });
    expect(account.weeklyStock!.wares).toHaveLength(4);
    expect(stockWeek(account, makeCharacter({ level: 12 }), '2026-12-06', createRng(9))).toBe(account);
    expect(stockWeek(account, makeCharacter({ level: 12 }), '2026-12-07', createRng(9)).weeklyStock!.weekKey).toBe('2026-12-07');
  });

  it('stocks two uncommons and two rares at level 3, and two epics and two rares at level 12, none found or held', () => {
    expect(ids(stocked(3)).map(rarityOfId).sort()).toEqual(['rare', 'rare', 'uncommon', 'uncommon']);
    const found = recordFound(createAccount(), [...of(['uncommon']), ...of(['rare']).slice(0, 10)]);
    const held = of(['epic']).slice(0, 4);
    const week = ids(stocked(12, 2, found, { ownedItemIds: held, equippedItemIds: held }));
    expect(week.map(rarityOfId).sort()).toEqual(['epic', 'epic', 'rare', 'rare']);
    expect(week.some((id) => foundOf(found).includes(id) || held.includes(id))).toBe(false);
  });

  it('puts a relic in the stock after two dry ones at level 30, and counts the dry ones', () => {
    const dry = { ...createAccount(), weeklyStock: { weekKey: '2026-11-23', wares: [], dryStocks: 2 } };
    const forced = stocked(30, 1, dry);
    expect(ids(forced).filter((id) => rarityOfId(id) === 'relic')).toHaveLength(1);
    expect(forced.weeklyStock!.dryStocks).toBe(0);
    const draws = Array.from({ length: 12 }, (_, seed) => stocked(30, seed, { ...dry, weeklyStock: { ...dry.weeklyStock, dryStocks: 0 } }).weeklyStock!);
    for (const week of draws) expect(week.dryStocks).toBe(week.wares.some((w) => rarityOfId(w.itemId) === 'relic') ? 0 : 1);
    expect(draws.some((week) => week.dryStocks === 1)).toBe(true);
    expect(stocked(12, 1, dry).weeklyStock!.dryStocks).toBe(0);
  });

  it('sells found items as deals when every uncommon, rare and epic is found', () => {
    const week = stocked(12, 3, recordFound(createAccount(), of(['uncommon', 'rare', 'epic']))).weeklyStock!;
    expect(week.wares).toHaveLength(4);
    expect(week.wares.every((ware) => ware.deal)).toBe(true);
  });

  it('counts the days left in the week', () => {
    expect(weekDaysLeft(MON)).toBe(7);
    expect(weekDaysLeft(WED)).toBe(5);
    expect(weekDaysLeft('2026-12-06')).toBe(1);
  });

  describe('buying', () => {
    const epicId = of(['epic'])[0];
    const relicId = of(['relic'])[0];
    const rareId = of(['rare'])[0];
    const account: Account = { ...createAccount(), weeklyStock: { weekKey: MON, wares: [{ itemId: epicId }, { itemId: relicId }, { itemId: rareId, deal: true }], dryStocks: 0 } };
    const ware = (itemId: string) => account.weeklyStock!.wares.find((w) => w.itemId === itemId)!;

    it('takes the full price for an unfound ware, hands it over and marks it sold', () => {
      const bought = buyWeekly(account, makeCharacter({ gold: ITEM_PRICES.epic }), epicId)!;
      expect(bought.price).toBe(1235);
      expect(bought.character.gold).toBe(0);
      expect(bought.character.ownedItemIds).toEqual([epicId]);
      expect(bought.account.weeklyStock!.wares[0]).toEqual({ itemId: epicId, sold: true });
      expect(weeklyState(bought.account, bought.character, bought.account.weeklyStock!.wares[0])).toBe('sold');
      expect(buyWeekly(bought.account, { ...bought.character, gold: 99999, ownedItemIds: [] }, epicId)).toBeNull();
    });

    it('records a relic earned', () => {
      expect(buyWeekly(account, makeCharacter({ gold: 99999 }), relicId)!.character.earnedRelicIds).toEqual([relicId]);
    });

    it('sells nothing short, to a fallen hero, or what the hero holds', () => {
      expect(weeklyState(account, makeCharacter({ gold: 1234 }), ware(epicId))).toBe('short');
      expect(buyWeekly(account, makeCharacter({ gold: 1234 }), epicId)).toBeNull();
      expect(buyWeekly(account, makeCharacter({ gold: 99999, currentHealth: 0 }), epicId)).toBeNull();
      const holding = makeCharacter({ gold: 99999, ownedItemIds: [epicId], equippedItemIds: [epicId] });
      expect(weeklyState(account, holding, ware(epicId))).toBe('owned');
      expect(buyWeekly(account, holding, epicId)).toBeNull();
    });

    it('prices a deal, or a ware found since it was stocked, at the deal price', () => {
      expect(weeklyPrice(account, ware(rareId))).toBe(115);
      expect(weeklyPrice(account, ware(epicId))).toBe(1235);
      expect(weeklyPrice(recordFound(account, [epicId]), ware(epicId))).toBe(370);
      expect(buyWeekly(recordFound(account, [epicId]), makeCharacter({ gold: 370 }), epicId)!.price).toBe(370);
    });
  });

  describe('restocking', () => {
    const rich = (gems: number) => ({ ...stocked(12), gems });

    const poor = makeCharacter({ level: 12, gold: 249 });
    const flush = makeCharacter({ level: 12, gold: 300 });
    const goldSpent = (account: Account) => ({ ...account, weeklyStock: { ...account.weeklyStock!, goldRestocked: true } });

    it('the week\'s first restock costs 250 gold, once a week', () => {
      expect(restockState(rich(30), flush, WED)).toEqual({ currency: 'gold', price: 250, status: 'buy' });
      const after = restockWeek(rich(30), flush, WED, createRng(4))!;
      expect(after).toMatchObject({ currency: 'gold', price: 250 });
      expect(after.character.gold).toBe(50);
      expect(after.account.gems).toBe(30);
      expect(after.account.weeklyStock).toMatchObject({ weekKey: MON, goldRestocked: true });
      expect(after.account.weeklyStock!.restocks).toBeUndefined();
      expect(ids(after.account)).not.toEqual(ids(rich(30)));
      expect(restockState(after.account, flush, WED)).toEqual({ currency: 'gems', price: 15, status: 'buy' });
      expect(restockState(after.account, flush, '2026-12-06').currency).toBe('gems');
    });

    it('shows the gem key while the hero is short of the gold one, and the gold one when both are short', () => {
      expect(restockState(rich(30), poor, WED)).toEqual({ currency: 'gems', price: 15, status: 'buy' });
      expect(restockState(rich(14), poor, WED)).toEqual({ currency: 'gold', price: 250, status: 'short' });
    });

    it('then reads buy with 15 gems, short with 14, used after one restock that day, and buy again the next day', () => {
      expect(restockState(goldSpent(rich(15)), flush, WED)).toEqual({ currency: 'gems', price: 15, status: 'buy' });
      expect(restockState(goldSpent(rich(14)), flush, WED).status).toBe('short');
      const once = restockWeek(goldSpent(rich(30)), flush, WED, createRng(4))!.account;
      expect(restockState(once, flush, WED).status).toBe('used');
      expect(restockState(once, flush, '2026-12-03').status).toBe('buy');
    });

    it('takes 15 gems and redraws the four, keeping the week and its dry count', () => {
      const before = { ...rich(30), weeklyStock: { ...rich(30).weeklyStock!, dryStocks: 1, goldRestocked: true } };
      const after = restockWeek(before, flush, WED, createRng(4))!;
      expect(after.account.gems).toBe(15);
      expect(after.character.gold).toBe(300);
      expect(after.account.weeklyStock).toMatchObject({ weekKey: MON, dryStocks: 1, restockDayKey: WED, restocks: 1 });
      expect(after.account.weeklyStock!.wares).toHaveLength(4);
      expect(ids(after.account)).not.toEqual(ids(before));
    });

    it('restocks nothing when used, short, without this week\'s stock, or for a fallen hero', () => {
      const once = restockWeek(goldSpent(rich(30)), poor, WED, createRng(4))!.account;
      expect(restockWeek(once, poor, WED, createRng(5))).toBeNull();
      expect(restockWeek(rich(14), poor, WED, createRng(5))).toBeNull();
      expect(restockWeek({ ...createAccount(), gems: 30 }, flush, WED, createRng(5))).toBeNull();
      expect(restockWeek(rich(30), flush, '2026-12-07', createRng(5))).toBeNull();
      expect(restockWeek(rich(30), { ...flush, currentHealth: 0 }, WED, createRng(5))).toBeNull();
    });
  });
});

describe('pinning a weekly ware', () => {
  // 2026-12-02 is a Wednesday; its week starts Monday 2026-11-30.
  const WED = '2026-12-02';
  const NEXT_MON = '2026-12-07';
  const hero = makeCharacter({ level: 12, gold: 5000 });
  const stocked = (seed = 1) => stockWeek(createAccount(), hero, WED, createRng(seed));
  const ids = (account: Account) => account.weeklyStock!.wares.map((ware) => ware.itemId);
  const rarityOfId = (id: string) => ITEM_CATALOG.find((item) => item.id === id)!.rarity;
  const pinned = (account: Account) => account.weeklyStock!.wares.filter((ware) => ware.pinned).map((ware) => ware.itemId);

  it("pins and unpins one of the four, and says nothing of one that isn't there", () => {
    const account = stocked();
    const [first] = ids(account);
    const on = pinWare(account, hero, first, true)!;
    expect(pinned(on)).toEqual([first]);
    expect(pinWare(on, hero, first, true)).toBe(on);
    expect(pinned(pinWare(on, hero, first, false)!)).toEqual([]);
    expect(pinWare(account, hero, first, false)).toBe(account);
    expect(pinWare(account, hero, 'not-an-item', true)).toBeNull();
    expect(pinWare(createAccount(), hero, first, true)).toBeNull();
  });

  it('holds PIN_CAP pins at most, and counts the room left', () => {
    let account = stocked();
    const week = ids(account);
    for (const id of week.slice(0, PIN_CAP)) account = pinWare(account, hero, id, true)!;
    expect(canPinMore(account)).toBe(false);
    expect(pinWare(account, hero, week[PIN_CAP], true)).toBeNull();
    expect(canPinMore(pinWare(account, hero, week[0], false)!)).toBe(true);
  });

  it("won't pin a ware that is sold or held", () => {
    const account = stocked();
    const [first, second] = ids(account);
    const sold = { ...account, weeklyStock: { ...account.weeklyStock!, wares: account.weeklyStock!.wares.map((w) => (w.itemId === first ? { ...w, sold: true as const } : w)) } };
    expect(pinWare(sold, hero, first, true)).toBeNull();
    expect(pinWare(account, { ...hero, ownedItemIds: [second] }, second, true)).toBeNull();
  });

  it('keeps a pinned ware, first, through a new week, and draws the rest around it', () => {
    for (let seed = 0; seed < 12; seed++) {
      const account = stocked(seed);
      const keep = ids(account).find((id) => rarityOfId(id) === 'epic')!;
      const next = stockWeek(pinWare(account, hero, keep, true)!, hero, NEXT_MON, createRng(seed + 50));
      expect(next.weeklyStock!.weekKey).toBe(NEXT_MON);
      const week = ids(next);
      expect(week).toHaveLength(4);
      expect(week[0]).toBe(keep);
      expect(new Set(week).size).toBe(4);
      // level 12: two epics, then an uncommon or a rare for the rest; the pinned epic is one of the two
      expect(week.filter((id) => rarityOfId(id) === 'epic')).toHaveLength(2);
      expect(week.filter((id) => ['rare', 'uncommon'].includes(rarityOfId(id)))).toHaveLength(2);
      expect(next.weeklyStock!.wares[0]).toMatchObject({ itemId: keep, pinned: true });
    }
  });

  it('keeps it through a restock, deal price and all, and redraws the others', () => {
    const base = stocked(3);
    const deal = { ...base, gems: 30, weeklyStock: { ...base.weeklyStock!, goldRestocked: true, wares: base.weeklyStock!.wares.map((w, i) => (i === 0 ? { ...w, deal: true as const } : w)) } };
    const on = pinWare(deal, hero, ids(deal)[0], true)!;
    const after = restockWeek(on, hero, WED, createRng(9))!.account;
    expect(after.weeklyStock!.wares[0]).toMatchObject({ itemId: ids(deal)[0], deal: true, pinned: true });
    expect(weeklyPrice(after, after.weeklyStock!.wares[0])).toBe(weeklyPrice(on, on.weeklyStock!.wares[0]));
    expect(ids(after)).toHaveLength(4);
    expect(ids(after).slice(1)).not.toEqual(ids(deal).slice(1));
  });

  it('reads pinned on the restock key, and restocks nothing, with all four pinned', () => {
    const account = { ...stocked(5), gems: 30 };
    const all = { ...account, weeklyStock: { ...account.weeklyStock!, wares: account.weeklyStock!.wares.map((w) => ({ ...w, pinned: true as const })) } };
    expect(restockState(all, hero, WED)).toMatchObject({ status: 'pinned' });
    expect(restockWeek(all, hero, WED, createRng(1))).toBeNull();
    const three = { ...all, weeklyStock: { ...all.weeklyStock!, wares: all.weeklyStock!.wares.map((w, i) => (i === 0 ? { ...w, pinned: undefined } : w)) } };
    expect(restockState(three, hero, WED).status).toBe('buy');
    expect(restockWeek(three, hero, WED, createRng(1))!.account.weeklyStock!.wares.slice(0, 3)).toEqual(three.weeklyStock!.wares.slice(1));
  });

  it('lets go of a pinned ware once it is bought, or the hero comes to hold it', () => {
    const account = stocked(4);
    const keep = ids(account)[0];
    const on = pinWare(account, hero, keep, true)!;
    const bought = buyWeekly(on, hero, keep)!;
    expect(bought.account.weeklyStock!.wares.find((w) => w.itemId === keep)).toMatchObject({ sold: true });
    expect(pinned(bought.account)).toEqual([]);
    expect(ids(stockWeek(bought.account, bought.character, NEXT_MON, createRng(1)))).not.toContain(keep);
    expect(ids(stockWeek(on, { ...hero, ownedItemIds: [keep] }, NEXT_MON, createRng(1)))).not.toContain(keep);
  });

  it('can pin a relic, and a week with one pinned counts as having a relic', () => {
    const relic = ITEM_CATALOG.find((item) => item.rarity === 'relic')!.id;
    const high = makeCharacter({ level: 30, gold: 9000 });
    const account = stockWeek({ ...createAccount(), weeklyStock: { weekKey: '2026-11-23', wares: [{ itemId: relic, pinned: true }], dryStocks: 2 } }, high, WED, createRng(1));
    const week = account.weeklyStock!;
    expect(week.wares[0].itemId).toBe(relic);
    expect(week.wares.filter((w) => rarityOfId(w.itemId) === 'relic')).toHaveLength(1);
    expect(week.dryStocks).toBe(0);
  });

  it('draws the same without pins', () => {
    const plain = drawStock(hero, createRng(7));
    expect(drawStock(hero, createRng(7), WEEKLY_STOCK, false, new Set(), [])).toEqual(plain);
  });
});

describe('the permanent shop', () => {
  const of = (rarity: string) => ITEM_CATALOG.filter((item) => item.rarity === rarity).map((item) => item.id);
  const RANKED = ['relic', 'epic', 'rare', 'uncommon', 'common'];

  it('lists every item, relics first down to commons, with every common found', () => {
    const entries = catalogEntries(createAccount());
    expect(entries).toHaveLength(100);
    const ranks = entries.map((entry) => RANKED.indexOf(entry.item.rarity));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(entries.filter((entry) => entry.found).map((entry) => entry.item.id).sort()).toEqual([...of('common')].sort());
    expect(entries.filter((entry) => entry.item.rarity === 'epic').map((entry) => entry.item.id)).toEqual(of('epic'));
  });

  it('opens an epic once it is found', () => {
    const epic = of('epic')[0];
    expect(catalogEntries(recordFound(createAccount(), [epic])).find((entry) => entry.item.id === epic)!.found).toBe(true);
  });

  it('reads unfound, owned, short or buy', () => {
    const epic = of('epic')[0];
    const found = recordFound(createAccount(), [epic]);
    expect(catalogState(createAccount(), makeCharacter({ gold: 99999 }), of('rare')[0])).toBe('unfound');
    expect(catalogState(found, makeCharacter({ gold: 99999, ownedItemIds: [epic], equippedItemIds: [epic] }), epic)).toBe('owned');
    expect(catalogState(found, makeCharacter({ gold: 739 }), epic)).toBe('short');
    expect(catalogState(found, makeCharacter({ gold: 740 }), epic)).toBe('buy');
    expect(catalogState(createAccount(), makeCharacter({ gold: 20 }), of('common')[0])).toBe('buy');
  });

  it('sells a found epic for 740 and a found relic as earned', () => {
    const [epic, relic] = [of('epic')[0], of('relic')[0]];
    const found = recordFound(createAccount(), [epic, relic]);
    const bought = buyCatalog(found, makeCharacter({ gold: 1000 }), epic)!;
    expect(bought.price).toBe(740);
    expect(bought.character.gold).toBe(260);
    expect(bought.character.ownedItemIds).toEqual([epic]);
    expect(buyCatalog(found, makeCharacter({ gold: 1265 }), relic)!.character.earnedRelicIds).toEqual([relic]);
  });

  it('sells nothing unfound, owned, short, or to a fallen hero', () => {
    const epic = of('epic')[0];
    const found = recordFound(createAccount(), [epic]);
    expect(buyCatalog(createAccount(), makeCharacter({ gold: 99999 }), epic)).toBeNull();
    expect(buyCatalog(found, makeCharacter({ gold: 99999, ownedItemIds: [epic], equippedItemIds: [epic] }), epic)).toBeNull();
    expect(buyCatalog(found, makeCharacter({ gold: 739 }), epic)).toBeNull();
    expect(buyCatalog(found, makeCharacter({ gold: 99999, currentHealth: 0 }), epic)).toBeNull();
  });
});
