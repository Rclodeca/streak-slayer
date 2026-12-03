// The shop (docs/ideas/2026-11-13-shop-economy.md §4): a stock drawn once a
// day, rolled like boss drops (its headline in gold, others of its rarity in
// gems), restocked for a climbing gold fee. The potions are in supplies.ts.
// The stock lives on Character.shop. Everything here is pure;
// composables/useShop.ts runs it against the stores.

import { foundOf, spendGems } from './account';
import type { Account } from './account';
import { CATALOG_ALL, GEM_WARE_PRICES, ITEM_PRICES, RESTOCK_CAP, RESTOCK_GEMS, SHOP_STOCK, WEEKLY_STOCK, catalogPrice, dealPrice, restockFee, sellPrice, warePrice } from './constants/economy';
import type { StockBand, StockRules } from './constants/economy';
import { TUNING } from './constants/tuning';
import { characterGold } from './gold';
import { DROP_RARITIES, ITEM_CATALOG, availableRelics, blendByLevel, normalizeShares, recordRelicEarned } from './items';
import type { DropRarity, ItemDef, ItemRarity } from './items';
import { pickRandom, pickWeighted, type Rng } from './rng';
import { daysBetweenDayKeys, weekStartOf } from './time';
import type { Character, ShopStock, ShopWare, WeeklyStock, WeeklyWare } from './types';

const RARITIES: ItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'relic'];
const byId = new Map(ITEM_CATALOG.map((item) => [item.id, item]));

/** The weekly stock's band for a hero's level. */
export function stockBand(level: number, stock: StockRules = WEEKLY_STOCK): StockBand {
  return [...stock.bands].reverse().find((b) => level >= b.fromLevel) ?? stock.bands[0];
}

/**
 * A week's stock, by the band for the hero's level (WEEKLY_STOCK): `size`
 * slots, at the band's chance (or always, when `forceRelic`) one a relic, then
 * each rarity's count, then the band's `rest`. Each slot takes an item of its
 * rarity drawn evenly from what the hero doesn't own (with `unfoundOnly`,
 * nothing in `found`, the permanent shop). A slot whose rarity has run dry
 * takes one of the band's other rarities (`rest` first, a relic last and only
 * where the band stocks them); a slot still empty takes a deal, an item found
 * before, by the same order. Never more than one relic. The run sim draws
 * with this too, so keep its rng calls as they are.
 */
export function drawStock(character: Character, rng: Rng, stock: StockRules = WEEKLY_STOCK, forceRelic = false, found: ReadonlySet<string> = new Set()): { itemIds: string[]; deals: string[] } {
  const band = stockBand(character.level, stock);
  const slots: ItemRarity[] = [];
  if (band.relicChance > 0 && (forceRelic || rng() < band.relicChance)) slots.push('relic');
  for (const rarity of RARITIES) {
    const want = band.counts[rarity as keyof StockBand['counts']];
    const n = want === undefined ? 0 : typeof want === 'number' ? want : want[0] + Math.floor(rng() * (want[1] - want[0] + 1));
    for (let i = 0; i < n; i++) slots.push(rarity);
  }
  while (slots.length < stock.size) slots.push(band.rest);
  const rarities: ItemRarity[] = [band.rest, ...RARITIES.filter((r) => r !== band.rest && r !== 'relic' && band.counts[r as keyof StockBand['counts']] !== undefined), ...(band.relicChance > 0 ? ['relic' as const] : [])];
  const ids: string[] = [];
  const deals: string[] = [];
  const take = (rarity: ItemRarity, deal: boolean) => {
    if (rarity === 'relic' && ids.some((id) => byId.get(id)!.rarity === 'relic')) return false;
    const pool = (rarity === 'relic' ? availableRelics(character) : ITEM_CATALOG.filter((item) => item.rarity === rarity && !character.ownedItemIds.includes(item.id)))
      .filter((item) => !ids.includes(item.id) && (deal ? found.has(item.id) : !(stock.unfoundOnly && found.has(item.id))));
    if (!pool.length) return false;
    const id = pool[Math.floor(rng() * pool.length)].id;
    ids.push(id);
    if (deal) deals.push(id);
    return true;
  };
  let open = slots.slice(0, stock.size).filter((rarity) => !take(rarity, false));
  open = open.filter((rarity) => !rarities.some((r) => r !== rarity && take(r, false)));
  open = open.filter((rarity) => !take(rarity, true));
  open.forEach((rarity) => rarities.some((r) => r !== rarity && take(r, true)));
  return { itemIds: ids, deals };
}

/** Whether the hero still stands: a fallen hero buys nothing, even with the death screen waiting behind a popup. */
export function standing(character: Character): boolean {
  return Math.round(character.currentHealth) > 0;
}

const RANK: Record<ItemRarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, relic: 4 };
const TIER_BELOW: Partial<Record<ItemRarity, ItemRarity>> = { uncommon: 'common', rare: 'uncommon', epic: 'rare', relic: 'epic' };

/** The shop's rarity shares at `level`, as fractions summing to 1: the drop table, kinder below level 14 (SHOP_EARLY_RARITY_SHARES). */
export function shopRarityShares(level: number): Record<DropRarity, number> {
  const early = TUNING.SHOP_EARLY_RARITY_SHARES;
  const late = TUNING.DROP_RARITY_SHARES_BY_LEVEL.filter(([rowLevel]) => rowLevel > early[early.length - 1][0]);
  return normalizeShares(blendByLevel([...early, ...late], level));
}

/** The lowest rarity the headline can be at `level` (SHOP_STOCK.headlineFloor). */
export function headlineFloor(level: number): ItemRarity {
  return SHOP_STOCK.headlineFloor.filter(([rowLevel]) => rowLevel <= level).at(-1)?.[1] ?? 'common';
}

/**
 * One item for the stock from `pool` (what's left to draw): a rarity, at least
 * `floor`, on `shares` among those with something left, then any item of it.
 * An epic turns relic SHOP_STOCK.relicShare of the time while a relic is
 * left (always, once no epic is). Null when nothing is left at `floor` or up.
 */
function drawOne(pool: ItemDef[], shares: Record<DropRarity, number>, floor: ItemRarity, rng: Rng): ItemDef | null {
  const of = (rarity: ItemRarity) => pool.filter((item) => item.rarity === rarity);
  const left = DROP_RARITIES.filter((rarity) => RANK[rarity] >= RANK[floor] && shares[rarity] > 0 && of(rarity).length + (rarity === 'epic' ? of('relic').length : 0) > 0);
  if (left.length === 0) return null;
  let rarity: ItemRarity = pickWeighted<DropRarity>(Object.fromEntries(left.map((r) => [r, shares[r]])), rng);
  if (rarity === 'epic' && of('relic').length > 0 && (of('epic').length === 0 || rng() < SHOP_STOCK.relicShare)) rarity = 'relic';
  return pickRandom(of(rarity), rng);
}

/**
 * A fresh stock: SHOP_STOCK.size items, each rolled like a boss drop on
 * shopRarityShares, from what the character doesn't own (and, for relics,
 * hasn't earned). The best is the headline,
 * in gold; below the level's headlineFloor it's redrawn from the floor up.
 * When the headline is rare or better, the other items of its rarity cost
 * gems and lead the rows, at most SHOP_STOCK.gemCap of them; any more are
 * redrawn a tier lower. The rest are gold, best first.
 */
function drawDailyStock(character: Character, dayKey: string, restocks: number, rng: Rng): ShopStock {
  const shares = shopRarityShares(character.level);
  const pool = [...ITEM_CATALOG.filter((item) => item.rarity !== 'relic' && !character.ownedItemIds.includes(item.id)), ...availableRelics(character)];
  const take = (item: ItemDef | null | undefined) => {
    if (item) pool.splice(pool.indexOf(item), 1);
    return item ?? null;
  };

  const drawn: ItemDef[] = [];
  for (let i = 0; i < SHOP_STOCK.size; i++) {
    const item = take(drawOne(pool, shares, 'common', rng));
    if (item) drawn.push(item);
  }
  const byRank = (a: ItemDef, b: ItemDef) => RANK[b.rarity] - RANK[a.rarity];
  drawn.sort(byRank);
  const floor = headlineFloor(character.level);
  if (drawn.length > 0 && RANK[drawn[0].rarity] < RANK[floor]) drawn[0] = take(drawOne(pool, shares, floor, rng)) ?? drawn[0];

  const [headline, ...rest] = drawn;
  if (!headline) return { dayKey, featured: null, wares: [], restocks };
  const gemRarity = RANK[headline.rarity] >= RANK.rare ? headline.rarity : null;
  const same = rest.filter((item) => item.rarity === gemRarity);
  const gems = same.slice(0, SHOP_STOCK.gemCap);
  const lower = same.slice(SHOP_STOCK.gemCap).flatMap((item) => {
    const tier = TIER_BELOW[item.rarity];
    return take(tier && pickSome(pool.filter((candidate) => candidate.rarity === tier), rng)) ?? [];
  });
  const gold = [...rest.filter((item) => item.rarity !== gemRarity), ...lower].sort(byRank);

  const goldWare = (item: ItemDef): ShopWare => ({ itemId: item.id, price: warePrice(item.rarity) });
  const gemWare = (item: ItemDef): ShopWare => ({ itemId: item.id, price: GEM_WARE_PRICES[item.rarity as keyof typeof GEM_WARE_PRICES], currency: 'gems' });
  return { dayKey, featured: goldWare(headline), wares: [...gems.map(gemWare), ...gold.map(goldWare)], restocks };
}

/** A random item from `items`, or undefined when there's none. */
function pickSome(items: ItemDef[], rng: Rng): ItemDef | undefined {
  return items.length > 0 ? pickRandom(items, rng) : undefined;
}

/** Today's stock: the same character when it already has one for `dayKey`, else a new draw. The potions bought keep their window. */
export function stockShop(character: Character, dayKey: string, rng: Rng): Character {
  const shop = character.shop;
  if (shop?.dayKey === dayKey) return character;
  return { ...character, shop: drawDailyStock(character, dayKey, 0, rng) };
}

/** Pays restockFee, redraws today's stock and puts every potion back. Null with no stock or too little gold. */
export function restockShop(character: Character, rng: Rng): { character: Character; fee: number } | null {
  const shop = character.shop;
  if (!shop || !standing(character)) return null;
  const fee = restockFee(shop.restocks);
  const gold = characterGold(character);
  if (gold < fee) return null;
  const paid = { ...character, gold: gold - fee };
  return { character: { ...paid, shop: drawDailyStock(paid, shop.dayKey, shop.restocks + 1, rng) }, fee };
}

/** What a stocked ware's row shows: buyable, too dear (in gold, or in the account's `gems` for a gem ware), bought, or already owned another way. */
export function wareState(character: Character, ware: ShopWare, gems: number): 'buy' | 'short' | 'sold' | 'owned' {
  if (ware.sold) return 'sold';
  if (character.ownedItemIds.includes(ware.itemId)) return 'owned';
  const purse = ware.currency === 'gems' ? gems : characterGold(character);
  return purse >= ware.price ? 'buy' : 'short';
}

/**
 * Buys a stocked item: takes its gold price (a gem ware's the caller spends,
 * as `gemsSpent`), marks it sold and adds it to the owned items (a relic is
 * recorded earned). Null if it isn't in stock or can't be bought (see wareState).
 */
export function buyWare(character: Character, itemId: string, gems: number): { character: Character; item: ItemDef; gemsSpent: number } | null {
  const shop = character.shop;
  const ware = shop && [shop.featured, ...shop.wares].find((w) => w?.itemId === itemId);
  const item = ITEM_CATALOG.find((candidate) => candidate.id === itemId);
  if (!shop || !ware || !item || !standing(character) || wareState(character, ware, gems) !== 'buy') return null;
  const sell = (w: ShopWare | null) => (w?.itemId === itemId ? { ...w, sold: true } : w);
  const inGems = ware.currency === 'gems';
  const bought: Character = {
    ...character,
    gold: characterGold(character) - (inGems ? 0 : ware.price),
    ownedItemIds: [...character.ownedItemIds, itemId],
    shop: { ...shop, featured: sell(shop.featured), wares: shop.wares.map((w) => sell(w)!) },
  };
  return { character: recordRelicEarned(bought, itemId), item, gemsSpent: inGems ? ware.price : 0 };
}

/**
 * Sells an owned item on a swap: it leaves the hero (and returns to the drop
 * pool) as a discard does, and pays sellPrice for its rarity. A relic stays
 * earned. Null if it isn't owned.
 */
export function sellItem(character: Character, itemId: string): { character: Character; gold: number } | null {
  const item = ITEM_CATALOG.find((candidate) => candidate.id === itemId);
  if (!item || !character.ownedItemIds.includes(itemId)) return null;
  const gold = sellPrice(item.rarity);
  const sold: Character = {
    ...character,
    gold: characterGold(character) + gold,
    ownedItemIds: character.ownedItemIds.filter((id) => id !== itemId),
    equippedItemIds: character.equippedItemIds.filter((id) => id !== itemId),
    doubledItemIds: character.doubledItemIds?.filter((id) => id !== itemId),
  };
  return { character: sold, gold };
}

/** The week's four drawn for `character`'s level, as wares; how many relic-less stocks in a row that makes. */
function drawWeek(account: Account, character: Character, rng: Rng, forceRelic: boolean, dryStocks: number): { wares: WeeklyWare[]; dryStocks: number } {
  const band = stockBand(character.level);
  const { itemIds, deals } = drawStock(character, rng, WEEKLY_STOCK, forceRelic, new Set(foundOf(account)));
  const wares = itemIds.map((itemId): WeeklyWare => (deals.includes(itemId) ? { itemId, deal: true } : { itemId }));
  const relic = itemIds.some((id) => byId.get(id)!.rarity === 'relic');
  return { wares, dryStocks: band.relicChance === 0 || relic ? 0 : dryStocks + 1 };
}

/**
 * This week's stock: the same account when it already holds the week of
 * `dayKey`, else four drawn by the hero's level now, from items the account
 * never found (deals where none fit). After WEEKLY_STOCK.relicAfterDry
 * relic-less stocks in a band that can stock relics, this one has one.
 */
export function stockWeek(account: Account, character: Character, dayKey: string, rng: Rng): Account {
  const weekKey = weekStartOf(dayKey);
  if (account.weeklyStock?.weekKey === weekKey) return account;
  const dry = account.weeklyStock?.dryStocks ?? 0;
  const forceRelic = stockBand(character.level).relicChance > 0 && dry >= WEEKLY_STOCK.relicAfterDry;
  return { ...account, weeklyStock: { weekKey, ...drawWeek(account, character, rng, forceRelic, dry) } };
}

/** The days left in `dayKey`'s week, today counted: 7 on a Monday, 1 on a Sunday. */
export function weekDaysLeft(dayKey: string): number {
  return 7 - daysBetweenDayKeys(weekStartOf(dayKey), dayKey);
}

/** A weekly ware's price: the deal price for a deal, or for an item found since it was stocked; else the full price. */
export function weeklyPrice(account: Account, ware: WeeklyWare): number {
  const rarity = byId.get(ware.itemId)!.rarity;
  return ware.deal || foundOf(account).includes(ware.itemId) ? dealPrice(rarity) : ITEM_PRICES[rarity];
}

/** What a weekly ware's row shows: buyable, too dear, bought (`sold`), or held by the hero (`owned`). */
export function weeklyState(account: Account, character: Character, ware: WeeklyWare): 'buy' | 'short' | 'sold' | 'owned' {
  if (ware.sold) return 'sold';
  if (character.ownedItemIds.includes(ware.itemId)) return 'owned';
  return characterGold(character) >= weeklyPrice(account, ware) ? 'buy' : 'short';
}

/** Buys a ware from this week's four: the gold taken, the item held (a relic earned), the ware sold. Null unless its row reads `buy`, or for a fallen hero. */
export function buyWeekly(account: Account, character: Character, itemId: string): { account: Account; character: Character; item: ItemDef; price: number } | null {
  const week = account.weeklyStock;
  const ware = week?.wares.find((w) => w.itemId === itemId);
  const item = byId.get(itemId);
  if (!week || !ware || !item || !standing(character) || weeklyState(account, character, ware) !== 'buy') return null;
  const price = weeklyPrice(account, ware);
  const bought: Character = { ...character, gold: characterGold(character) - price, ownedItemIds: [...character.ownedItemIds, itemId] };
  const wares = week.wares.map((w): WeeklyWare => (w.itemId === itemId ? { ...w, sold: true } : w));
  return { account: { ...account, weeklyStock: { ...week, wares } }, character: recordRelicEarned(bought, itemId), item, price };
}

/** The restock key on `dayKey`: its gems, and whether it can be bought, is too dear, or has been used RESTOCK_CAP times today. */
export function restockState(account: Account, dayKey: string): { gems: number; status: 'buy' | 'short' | 'used' } {
  const week = account.weeklyStock;
  const used = week?.restockDayKey === dayKey ? (week.restocks ?? 0) : 0;
  const status = used >= RESTOCK_CAP ? 'used' : account.gems < RESTOCK_GEMS ? 'short' : 'buy';
  return { gems: RESTOCK_GEMS, status };
}

/** Spends RESTOCK_GEMS and redraws this week's four (no forced relic, the dry count kept). Null unless the key reads `buy`, without this week's stock, or for a fallen hero. */
export function restockWeek(account: Account, character: Character, dayKey: string, rng: Rng): Account | null {
  const week = account.weeklyStock;
  if (!week || week.weekKey !== weekStartOf(dayKey) || !standing(character) || restockState(account, dayKey).status !== 'buy') return null;
  const paid = spendGems(account, RESTOCK_GEMS)!;
  const restocks = (week.restockDayKey === dayKey ? (week.restocks ?? 0) : 0) + 1;
  const stock: WeeklyStock = { ...week, wares: drawWeek(paid, character, rng, false, week.dryStocks).wares, restockDayKey: dayKey, restocks };
  return { ...paid, weeklyStock: stock };
}

/** Whether the permanent shop sells `item`: every common and uncommon, and every item the account found. */
function inCatalog(account: Account, item: ItemDef): boolean {
  return CATALOG_ALL.includes(item.rarity) || foundOf(account).includes(item.id);
}

/** The permanent shop: every item, relics first down to commons (catalog order within), each with whether it's for sale yet. */
export function catalogEntries(account: Account): { item: ItemDef; found: boolean }[] {
  return [...ITEM_CATALOG].sort((a, b) => RANK[b.rarity] - RANK[a.rarity]).map((item) => ({ item, found: inCatalog(account, item) }));
}

/** What a permanent shop row shows: buyable, too dear, held by the hero (`owned`), or not yet found (`unfound`, a dark shape). */
export function catalogState(account: Account, character: Character, itemId: string): 'buy' | 'short' | 'owned' | 'unfound' {
  const item = byId.get(itemId);
  if (!item || !inCatalog(account, item)) return 'unfound';
  if (character.ownedItemIds.includes(itemId)) return 'owned';
  return characterGold(character) >= catalogPrice(item.rarity) ? 'buy' : 'short';
}

/** Buys from the permanent shop at catalogPrice: the gold taken, the item held (a relic earned). Null unless its row reads `buy`, or for a fallen hero. */
export function buyCatalog(account: Account, character: Character, itemId: string): { character: Character; item: ItemDef; price: number } | null {
  const item = byId.get(itemId);
  if (!item || !standing(character) || catalogState(account, character, itemId) !== 'buy') return null;
  const price = catalogPrice(item.rarity);
  const bought: Character = { ...character, gold: characterGold(character) - price, ownedItemIds: [...character.ownedItemIds, itemId] };
  return { character: recordRelicEarned(bought, itemId), item, price };
}
