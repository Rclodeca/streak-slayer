// The shop's Wares side (the economy rework, stage 2; spec §7): this week's
// four, items the account never found (deals when none fit), on the account
// so a death or a prestige keeps them, redrawn for gold once a week and for
// gems once a day; and the
// permanent shop at 60%, every common and every item found.
// Selling a swapped-out item too. The potions are in supplies.ts. Everything
// here is pure; composables/useShop.ts runs it against the stores.

import { foundOf, spendGems } from './account';
import type { Account } from './account';
import { CATALOG_ALL, ITEM_PRICES, PIN_CAP, RESTOCK_CAP, RESTOCK_GEMS, RESTOCK_GOLD, WEEKLY_STOCK, catalogPrice, dealPrice, sellPrice } from './constants/economy';
import type { StockBand, StockRules } from './constants/economy';
import { characterGold } from './gold';
import { ITEM_CATALOG, availableRelics, recordRelicEarned } from './items';
import type { ItemDef, ItemRarity } from './items';
import type { Rng } from './rng';
import { daysBetweenDayKeys, weekStartOf } from './time';
import type { Character, WeeklyStock, WeeklyWare } from './types';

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
 * before, by the same order. Never more than one relic. `pinned` items are
 * already in the stock: each takes a slot of its rarity (else a `rest` one),
 * and only the slots left are drawn, never the pinned ones again. The run sim
 * draws with this too, so keep its rng calls as they are.
 */
export function drawStock(character: Character, rng: Rng, stock: StockRules = WEEKLY_STOCK, forceRelic = false, found: ReadonlySet<string> = new Set(), pinned: readonly string[] = []): { itemIds: string[]; deals: string[] } {
  const band = stockBand(character.level, stock);
  const slots: ItemRarity[] = [];
  if (band.relicChance > 0 && (forceRelic || rng() < band.relicChance)) slots.push('relic');
  for (const rarity of RARITIES) {
    const want = band.counts[rarity as keyof StockBand['counts']];
    const n = want === undefined ? 0 : typeof want === 'number' ? want : want[0] + Math.floor(rng() * (want[1] - want[0] + 1));
    for (let i = 0; i < n; i++) slots.push(rarity);
  }
  while (slots.length < stock.size) slots.push(band.rest);
  for (const id of pinned) {
    const rarity = byId.get(id)!.rarity;
    const at = slots.includes(rarity) ? slots.indexOf(rarity) : Math.max(slots.lastIndexOf(band.rest), 0);
    slots.splice(at, 1);
  }
  const rarities: ItemRarity[] = [band.rest, ...RARITIES.filter((r) => r !== band.rest && r !== 'relic' && band.counts[r as keyof StockBand['counts']] !== undefined), ...(band.relicChance > 0 ? ['relic' as const] : [])];
  const ids: string[] = [...pinned];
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
  let open = slots.slice(0, stock.size - pinned.length).filter((rarity) => !take(rarity, false));
  open = open.filter((rarity) => !rarities.some((r) => r !== rarity && take(r, false)));
  open = open.filter((rarity) => !take(rarity, true));
  open.forEach((rarity) => rarities.some((r) => r !== rarity && take(r, true)));
  return { itemIds: ids.slice(pinned.length), deals };
}

/** Whether the hero still stands: a fallen hero buys nothing, even with the death screen waiting behind a popup. */
export function standing(character: Character): boolean {
  return Math.round(character.currentHealth) > 0;
}

const RANK: Record<ItemRarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, relic: 4 };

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

/** The wares of `week` that stay through a redraw: the pinned ones the hero hasn't bought or come to hold, as they were (price and all). */
function keptWares(week: WeeklyStock | undefined, character: Character): WeeklyWare[] {
  return (week?.wares ?? []).filter((ware) => ware.pinned && !ware.sold && !character.ownedItemIds.includes(ware.itemId));
}

/** The week's four for `character`'s level: the `kept` wares first, the rest drawn; how many relic-less stocks in a row that makes. */
function drawWeek(account: Account, character: Character, rng: Rng, forceRelic: boolean, dryStocks: number, kept: WeeklyWare[] = []): { wares: WeeklyWare[]; dryStocks: number } {
  const band = stockBand(character.level);
  const { itemIds, deals } = drawStock(character, rng, WEEKLY_STOCK, forceRelic, new Set(foundOf(account)), kept.map((ware) => ware.itemId));
  const drawn = itemIds.map((itemId): WeeklyWare => (deals.includes(itemId) ? { itemId, deal: true } : { itemId }));
  const wares = [...kept, ...drawn];
  const relic = wares.some((ware) => byId.get(ware.itemId)!.rarity === 'relic');
  return { wares, dryStocks: band.relicChance === 0 || relic ? 0 : dryStocks + 1 };
}

/**
 * This week's stock: the same account when it already holds the week of
 * `dayKey`, else four drawn by the hero's level now, from items the account
 * never found (deals where none fit), the last week's pinned wares among
 * them. After WEEKLY_STOCK.relicAfterDry
 * relic-less stocks in a band that can stock relics, this one has one.
 */
export function stockWeek(account: Account, character: Character, dayKey: string, rng: Rng): Account {
  const weekKey = weekStartOf(dayKey);
  if (account.weeklyStock?.weekKey === weekKey) return account;
  const dry = account.weeklyStock?.dryStocks ?? 0;
  const forceRelic = stockBand(character.level).relicChance > 0 && dry >= WEEKLY_STOCK.relicAfterDry;
  return { ...account, weeklyStock: { weekKey, ...drawWeek(account, character, rng, forceRelic, dry, keptWares(account.weeklyStock, character)) } };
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
  const wares = week.wares.map((w): WeeklyWare => (w.itemId === itemId ? { ...w, sold: true, pinned: undefined } : w));
  return { account: { ...account, weeklyStock: { ...week, wares } }, character: recordRelicEarned(bought, itemId), item, price };
}

/** Whether another of this week's wares can be pinned: fewer than PIN_CAP are. */
export function canPinMore(account: Account): boolean {
  return (account.weeklyStock?.wares.filter((ware) => ware.pinned).length ?? 0) < PIN_CAP;
}

/**
 * Pins (or unpins) one of this week's wares. A pinned ware stays in the four
 * through restocks and new weeks until it's unpinned or bought. Null if it
 * isn't one of the four, is sold or held (nothing to keep), or PIN_CAP are
 * pinned already; unpinning always works.
 */
export function pinWare(account: Account, character: Character, itemId: string, pinned: boolean): Account | null {
  const week = account.weeklyStock;
  const ware = week?.wares.find((w) => w.itemId === itemId);
  if (!week || !ware) return null;
  if (!!ware.pinned === pinned) return account;
  const state = weeklyState(account, character, ware);
  if (pinned && (state === 'sold' || state === 'owned' || !canPinMore(account))) return null;
  const wares = week.wares.map((w): WeeklyWare => (w.itemId === itemId ? { ...w, pinned: pinned || undefined } : w));
  return { ...account, weeklyStock: { ...week, wares } };
}

type RestockStatus = 'buy' | 'short' | 'used' | 'pinned';

/**
 * The restock key on `dayKey`: the week's first restock costs RESTOCK_GOLD
 * once a week, every other RESTOCK_GEMS, RESTOCK_CAP times a day. The gold
 * key shows while it's unused, unless the hero is short of its gold and the
 * gem key can be bought. With every one of the four pinned there's nothing
 * to redraw, so the key reads `pinned`.
 */
export function restockState(account: Account, character: Character, dayKey: string): { currency: 'gold' | 'gems'; price: number; status: RestockStatus } {
  const key = restockKey(account, character, dayKey);
  return keptWares(account.weeklyStock, character).length >= WEEKLY_STOCK.size ? { ...key, status: 'pinned' } : key;
}

function restockKey(account: Account, character: Character, dayKey: string): { currency: 'gold' | 'gems'; price: number; status: RestockStatus } {
  const week = account.weeklyStock;
  const used = week?.restockDayKey === dayKey ? (week.restocks ?? 0) : 0;
  const gems: RestockStatus = used >= RESTOCK_CAP ? 'used' : account.gems < RESTOCK_GEMS ? 'short' : 'buy';
  const gold: RestockStatus = week?.goldRestocked ? 'used' : characterGold(character) < RESTOCK_GOLD ? 'short' : 'buy';
  if (gold === 'buy' || (gold === 'short' && gems !== 'buy')) return { currency: 'gold', price: RESTOCK_GOLD, status: gold };
  return { currency: 'gems', price: RESTOCK_GEMS, status: gems };
}

/** Pays the restock key's price and redraws this week's four (no forced relic, the dry count kept). Null unless the key reads `buy`, without this week's stock, or for a fallen hero. */
export function restockWeek(account: Account, character: Character, dayKey: string, rng: Rng): { account: Account; character: Character; currency: 'gold' | 'gems'; price: number } | null {
  const week = account.weeklyStock;
  const key = restockState(account, character, dayKey);
  if (!week || week.weekKey !== weekStartOf(dayKey) || !standing(character) || key.status !== 'buy') return null;
  const byGold = key.currency === 'gold';
  const paid = byGold ? account : spendGems(account, RESTOCK_GEMS)!;
  const wares = drawWeek(paid, character, rng, false, week.dryStocks, keptWares(week, character)).wares;
  const stock: WeeklyStock = byGold
    ? { ...week, wares, goldRestocked: true }
    : { ...week, wares, restockDayKey: dayKey, restocks: (week.restockDayKey === dayKey ? (week.restocks ?? 0) : 0) + 1 };
  const hero = byGold ? { ...character, gold: characterGold(character) - RESTOCK_GOLD } : character;
  return { account: { ...paid, weeklyStock: stock }, character: hero, currency: key.currency, price: key.price };
}

/** Whether the permanent shop sells `item`: every common, and every item the account found. */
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
