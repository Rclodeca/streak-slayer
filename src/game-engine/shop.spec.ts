import { describe, expect, it } from 'vitest';
import { GEM_WARE_PRICES, ITEM_PRICES, WEEKLY_STOCK, restockFee } from './constants/economy';
import { ITEM_CATALOG, dropRarityShares } from './items';
import { createRng } from './rng';
import { buyWare, drawStock, headlineFloor, restockShop, sellItem, shopRarityShares, stockShop, wareState } from './shop';
import type { Character, ShopWare } from './types';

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

const DAY = '2026-11-13';
const rarityOf = (ware: ShopWare) => ITEM_CATALOG.find((item) => item.id === ware.itemId)!.rarity;
const allWares = (c: Character) => [...(c.shop?.featured ? [c.shop.featured] : []), ...(c.shop?.wares ?? [])];

const RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, relic: 4 } as const;
/** Rolls an epic, turns it relic, then picks the last item: a relic headline. */
const relicRng = () => {
  let i = 0;
  const values = [0.99, 0.05];
  return () => values[i++ % 2];
};
const stocks = (level: number, count = 40) => Array.from({ length: count }, (_, seed) => stockShop(makeCharacter({ level }), DAY, createRng(seed + 1)).shop!);

describe('stockShop', () => {
  it('stockShop draws once a day', () => {
    const stocked = stockShop(makeCharacter(), DAY, createRng(1));
    expect(stocked.shop?.dayKey).toBe(DAY);
    expect(stockShop(stocked, DAY, createRng(2))).toBe(stocked);
    const next = stockShop(stocked, '2026-11-14', createRng(2));
    expect(next.shop?.dayKey).toBe('2026-11-14');
    expect(next.shop?.restocks).toBe(0);
  });

  it('holds seven items, the best of them the headline, in gold', () => {
    for (const shop of stocks(10)) {
      expect(shop.wares).toHaveLength(6);
      expect(shop.featured!.currency).toBeUndefined();
      for (const ware of shop.wares) expect(RANK[rarityOf(ware)]).toBeLessThanOrEqual(RANK[rarityOf(shop.featured!)]);
    }
  });

  it('the headline is at least uncommon below level 14, and at least rare from level 14', () => {
    for (const shop of stocks(1)) expect(RANK[rarityOf(shop.featured!)]).toBeGreaterThanOrEqual(RANK.uncommon);
    for (const shop of stocks(14)) expect(RANK[rarityOf(shop.featured!)]).toBeGreaterThanOrEqual(RANK.rare);
    expect(headlineFloor(13)).toBe('uncommon');
    expect(headlineFloor(14)).toBe('rare');
  });

  it("others of a rare-or-better headline's rarity cost gems, at most two, ahead of the gold rows", () => {
    let gemDays = 0;
    for (const shop of stocks(30)) {
      const headline = rarityOf(shop.featured!);
      const gems = shop.wares.filter((w) => w.currency === 'gems');
      expect(gems.length).toBeLessThanOrEqual(2);
      expect(shop.wares.slice(0, gems.length)).toEqual(gems);
      for (const ware of gems) {
        expect(rarityOf(ware)).toBe(headline);
        expect(ware.price).toBe(GEM_WARE_PRICES[headline as keyof typeof GEM_WARE_PRICES]);
      }
      for (const ware of shop.wares.filter((w) => w.currency !== 'gems')) expect(rarityOf(ware)).not.toBe(headline);
      if (gems.length > 0) gemDays++;
    }
    expect(gemDays).toBeGreaterThan(0);
  });

  it('an uncommon headline sells nothing for gems', () => {
    const plain = stocks(1).filter((shop) => rarityOf(shop.featured!) === 'uncommon');
    expect(plain.length).toBeGreaterThan(0);
    for (const shop of plain) expect(shop.wares.some((w) => w.currency === 'gems')).toBe(false);
  });

  it('the shop table is kinder than the drop table early, and the same from level 14', () => {
    expect(shopRarityShares(1).rare).toBeGreaterThan(dropRarityShares(1).rare);
    expect(shopRarityShares(1).epic).toBeGreaterThan(0);
    expect(shopRarityShares(14)).toEqual(dropRarityShares(14));
    expect(shopRarityShares(25)).toEqual(dropRarityShares(25));
  });

  it('stock never offers an owned item', () => {
    const owned = ITEM_CATALOG.filter((item) => item.rarity !== 'relic').slice(0, 60).map((item) => item.id);
    for (let seed = 1; seed <= 10; seed++) {
      const stocked = stockShop(makeCharacter({ ownedItemIds: owned }), DAY, createRng(seed));
      for (const ware of allWares(stocked)) expect(owned).not.toContain(ware.itemId);
    }
  });

  it('offers no relic already earned this run', () => {
    const earned = ITEM_CATALOG.filter((item) => item.rarity === 'relic').map((item) => item.id);
    const stocked = stockShop(makeCharacter({ earnedRelicIds: earned }), DAY, relicRng());
    expect(allWares(stocked).some((ware) => rarityOf(ware) === 'relic')).toBe(false);
  });

  it.each([0, 3])('a gold ware costs its rarity’s fixed price at prestige %i', (prestige) => {
    const stocked = stockShop(makeCharacter({ prestige }), DAY, createRng(4));
    const gold = allWares(stocked).filter((w) => w.currency !== 'gems');
    expect(gold.length).toBeGreaterThan(0);
    for (const ware of gold) expect(ware.price).toBe(ITEM_PRICES[rarityOf(ware)]);
  });
});

describe('buyWare', () => {
  const stocked = (gold: number) => stockShop(makeCharacter({ gold }), DAY, createRng(7));
  const gemStock = () => stocks(30).find((shop) => shop.wares[0]?.currency === 'gems')!;

  it('buyWare takes the gold and hands over the item', () => {
    const c = stocked(100000);
    const featured = c.shop!.featured!;
    const result = buyWare(c, featured.itemId, 0)!;
    expect(result.item.id).toBe(featured.itemId);
    expect(result.gemsSpent).toBe(0);
    expect(result.character.gold).toBe(100000 - featured.price);
    expect(result.character.ownedItemIds).toContain(featured.itemId);
    expect(result.character.shop!.featured!.sold).toBe(true);
    expect(wareState(result.character, result.character.shop!.featured!, 0)).toBe('sold');
  });

  it('a gem ware takes no gold and reports its gems', () => {
    const c = { ...makeCharacter({ level: 30, gold: 50 }), shop: gemStock() };
    const ware = c.shop.wares[0];
    expect(wareState(c, ware, ware.price - 1)).toBe('short');
    expect(buyWare(c, ware.itemId, ware.price - 1)).toBeNull();
    const result = buyWare(c, ware.itemId, ware.price)!;
    expect(result.gemsSpent).toBe(ware.price);
    expect(result.character.gold).toBe(50);
  });

  it('buyWare twice buys once', () => {
    const c = stocked(100000);
    const ware = c.shop!.wares.find((w) => w.currency !== 'gems')!;
    const once = buyWare(c, ware.itemId, 0)!.character;
    expect(buyWare(once, ware.itemId, 0)).toBeNull();
    expect(once.gold).toBe(100000 - ware.price);
  });

  it('short on gold buys nothing', () => {
    const c = stocked(0);
    expect(wareState(c, c.shop!.featured!, 0)).toBe('short');
    expect(buyWare(c, c.shop!.wares[0].itemId, 0)).toBeNull();
  });

  it('a stocked item that dropped meanwhile reads owned', () => {
    const c = stocked(100000);
    const ware = c.shop!.wares[0];
    const dropped = { ...c, ownedItemIds: [ware.itemId] };
    expect(wareState(dropped, ware, 0)).toBe('owned');
    expect(buyWare(dropped, ware.itemId, 0)).toBeNull();
  });

  it('an item not in stock is not for sale', () => {
    const c = stocked(100000);
    const elsewhere = ITEM_CATALOG.find((item) => !allWares(c).some((w) => w.itemId === item.id))!;
    expect(buyWare(c, elsewhere.id, 0)).toBeNull();
  });

  it('buying a relic records it earned', () => {
    const c = stockShop(makeCharacter({ gold: 100000 }), DAY, relicRng());
    const relic = c.shop!.featured!;
    expect(rarityOf(relic)).toBe('relic');
    expect(buyWare(c, relic.itemId, 0)!.character.earnedRelicIds).toContain(relic.itemId);
  });
});

describe('restockShop', () => {
  it('restock doubles its fee and resets next day', () => {
    const c = stockShop(makeCharacter({ gold: 10000 }), DAY, createRng(3));
    const first = restockShop(c, createRng(4))!;
    expect(first.fee).toBe(100);
    expect(first.character.gold).toBe(10000 - 100);
    expect(first.character.shop!.dayKey).toBe(DAY);
    const second = restockShop(first.character, createRng(5))!;
    expect(second.fee).toBe(200);
    expect(second.character.shop!.restocks).toBe(2);
    expect(restockShop(second.character, createRng(8))!.fee).toBe(400);
    const nextDay = stockShop(second.character, '2026-11-14', createRng(6));
    expect(restockShop(nextDay, createRng(7))!.fee).toBe(restockFee(0));
  });

  it('restock with too little gold does nothing', () => {
    const c = stockShop(makeCharacter({ gold: 0 }), DAY, createRng(3));
    expect(restockShop(c, createRng(4))).toBeNull();
  });

  it('restock with no stock does nothing', () => {
    expect(restockShop(makeCharacter({ gold: 10000 }), createRng(4))).toBeNull();
  });
});

describe('a fallen hero', () => {
  // A reload can leave the death screen down with the hero at 0 HP.
  const fallen = () => ({ ...stockShop(makeCharacter({ gold: 100000 }), DAY, createRng(7)), currentHealth: 0 });

  it('buys no ware or restock', () => {
    const c = fallen();
    expect(buyWare(c, c.shop!.wares[0].itemId, 0)).toBeNull();
    expect(restockShop(c, createRng(1))).toBeNull();
  });
});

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

  it('stocks 4 rares below level 5', () => {
    for (const stock of stocks(4, 20)) expect(counts(stock)).toEqual([0, 0, 4, 0, 0]);
  });

  it('stocks 2 epics and 2 rares from level 5 to 29', () => {
    for (const stock of [...stocks(5, 20), ...stocks(29, 20)]) expect(counts(stock)).toEqual([0, 0, 2, 2, 0]);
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
    const rareIds = [...of(['rare'])];
    for (const stock of stocks(5, 10, { ownedItemIds: rareIds })) expect(counts(stock)).toEqual([0, 0, 0, 4, 0]);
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

  it('sells only rare deals below level 5 once every rare is found', () => {
    const stock = drawStock(hero({ level: 1 }), createRng(1), WEEKLY_STOCK, false, of(['rare']));
    expect(counts(stock.itemIds)).toEqual([0, 0, 4, 0, 0]);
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
