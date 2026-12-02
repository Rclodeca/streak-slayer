// The shopping list (the economy rework design, §9): what a regular player
// buys and when, used as a pricing yardstick, not as how the sim plays (the
// sim still buys in random order). Each buy is priced so the `decent` free
// player, giving the sheet's balanced share of their gold to talents, can
// afford it on its list day after the buys before it. Two picks of ours: the
// rare is priced to day 6 (the late end of 5–6), and in climb II the player
// re-buys climb I's six on the same climb days (prestige wipes slots and
// items), then the 8th slot on day 25 and the relic on day 40.

import { roundPrice } from '../../../src/game-engine/constants/economy';
import type { RunResult } from '../runner';
import type { MilestoneId } from './milestones';
import { PRICES, shopPrice } from './prices';
import type { PriceSheet } from './prices';

export type ListBuy = { kind: 'item'; rarity: 'uncommon' | 'rare' | 'epic' | 'relic' } | { kind: 'slot'; slot: 5 | 6 | 7 | 8 };

/** A buy on the list: its milestone, climb and day in the climb. A replay re-buys climb I's buy of the same milestone. */
export interface ListEntry {
  id: MilestoneId;
  climb: number;
  day: number;
  buy: ListBuy;
  replay?: boolean;
}

const CLIMB_ONE: Omit<ListEntry, 'climb'>[] = [
  { id: 'first-uncommon', day: 2, buy: { kind: 'item', rarity: 'uncommon' } },
  { id: 'slot-5', day: 4, buy: { kind: 'slot', slot: 5 } },
  { id: 'first-rare', day: 6, buy: { kind: 'item', rarity: 'rare' } },
  { id: 'first-epic', day: 15, buy: { kind: 'item', rarity: 'epic' } },
  { id: 'slot-6', day: 19, buy: { kind: 'slot', slot: 6 } },
  { id: 'slot-7', day: 25, buy: { kind: 'slot', slot: 7 } },
];

export const SHOPPING_LIST: ListEntry[] = [
  ...CLIMB_ONE.map((e) => ({ ...e, climb: 1 })),
  ...CLIMB_ONE.map((e) => ({ ...e, climb: 2, replay: true })),
  { id: 'slot-8', climb: 2, day: 25, buy: { kind: 'slot', slot: 8 } },
  { id: 'first-relic', climb: 2, day: 40, buy: { kind: 'item', rarity: 'relic' } },
];

/** Gold by climb day (index 1 = the climb's first day); undefined where too few runs are still in the climb. */
export type Curve = (number | undefined)[];

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/**
 * The median gold earned in climb `climb` through each of its days, less gold
 * lost to deaths (pouch gold counts), over the runs still in the climb that
 * day. It stops on the first day fewer than half the runs that began the climb
 * are still in it. A climb a run never finished ends on its last ledger day.
 */
export function incomeCurve(results: RunResult[], climb: number): Curve {
  const runs = results.map((r) => r.economy!).filter((e) => e.climbStarts[climb - 1] !== undefined).map((e) => {
    const start = e.climbStarts[climb - 1];
    const byDay: number[] = [];
    let last = 0;
    for (const [row, amount] of e.ledger) {
      const [day, c, currency, flow, key] = row.split('|');
      last = Math.max(last, Number(day));
      if (Number(c) !== climb || currency !== 'gold') continue;
      const gold = flow === 'earn' ? amount : flow === 'lose' && key === 'death' ? -amount : 0;
      const d = Number(day) - start + 1;
      byDay[d] = (byDay[d] ?? 0) + gold;
    }
    const length = (e.climbStarts[climb] ?? last + 1) - start;
    let total = 0;
    const cumulative = Array.from({ length: length + 1 }, (_, d) => (total += byDay[d] ?? 0));
    return { length, cumulative };
  });
  const curve: Curve = [undefined];
  for (let d = 1; ; d++) {
    const still = runs.filter((r) => r.length >= d);
    if (!still.length || still.length * 2 < runs.length) return curve;
    curve[d] = median(still.map((r) => r.cumulative[d]));
  }
}

/** A list buy's price on the sheet: the shop price for an item, the slot's price for a slot. */
export function listPrice(buy: ListBuy, sheet: PriceSheet = PRICES): number {
  return buy.kind === 'item' ? shopPrice(buy.rarity, sheet) : sheet.slots[buy.slot - 5];
}

/** A list buy's derived price: the gold spendable on its day, what was left after the buys before it, and that rounded (undefined at or under 0, or past the curve). */
export interface ListPrice {
  entry: ListEntry;
  spendable?: number;
  raw?: number;
  price?: number;
}

/** The gold a balanced player has for list buys on climb day `day`. */
function spendable(curve: Curve | undefined, day: number, sheet: PriceSheet): number | undefined {
  const gold = curve?.[day];
  return gold === undefined ? undefined : Math.round((1 - sheet.talentShare.balanced) * gold);
}

/** Each list buy's price (`curves[climb - 1]`), walking the list with a running total per climb; replays add their climb I price and aren't listed. */
export function priceFromList(curves: Curve[], sheet: PriceSheet = PRICES): ListPrice[] {
  const total: number[] = [];
  const byId = new Map<MilestoneId, number | undefined>();
  const prices: ListPrice[] = [];
  for (const entry of SHOPPING_LIST) {
    const before = total[entry.climb] ?? 0;
    if (entry.replay) {
      total[entry.climb] = before + (byId.get(entry.id) ?? 0);
      continue;
    }
    const gold = spendable(curves[entry.climb - 1], entry.day, sheet);
    const raw = gold === undefined ? undefined : gold - before;
    const price = raw !== undefined && raw > 0 ? roundPrice(raw) : undefined;
    total[entry.climb] = before + (price ?? 0);
    byId.set(entry.id, price);
    prices.push({ entry, spendable: gold, raw, price });
  }
  return keepTierOrder(prices);
}

const TIERS = ['uncommon', 'rare', 'epic', 'relic'];

/** Hands the priced items' prices out cheapest to the lowest tier, so no tier costs less than the one below; the list's tiers come in order, so each running total stays the same or drops. */
function keepTierOrder(prices: ListPrice[]): ListPrice[] {
  const items = prices.filter((p) => p.entry.buy.kind === 'item' && p.price !== undefined);
  const sorted = items.map((p) => p.price!).sort((a, b) => a - b);
  const byTier = [...items].sort((a, b) => TIERS.indexOf((a.entry.buy as { rarity: string }).rarity) - TIERS.indexOf((b.entry.buy as { rarity: string }).rarity));
  byTier.forEach((p, i) => (p.price = sorted[i]));
  return prices;
}

/** Per list buy (not replays): the first climb day a balanced player could afford it and every list buy before it in the climb, at the sheet's prices. */
export function affordDays(curves: Curve[], sheet: PriceSheet = PRICES): Partial<Record<MilestoneId, number>> {
  const total: number[] = [];
  const days: Partial<Record<MilestoneId, number>> = {};
  for (const entry of SHOPPING_LIST) {
    const need = (total[entry.climb] ?? 0) + listPrice(entry.buy, sheet);
    total[entry.climb] = need;
    if (entry.replay) continue;
    const curve = curves[entry.climb - 1] ?? [];
    for (let d = 1; d < curve.length; d++) {
      if ((spendable(curve, d, sheet) ?? -1) >= need) {
        days[entry.id] = d;
        break;
      }
    }
  }
  return days;
}

/** The `--set` lines that write the derived prices into the sheet: a catalog price per item (shop price ÷ shop share), then the slots with the sheet's for any left unpriced. */
export function listSets(prices: ListPrice[], sheet: PriceSheet = PRICES): string[] {
  const sets: string[] = [];
  const slots = [...sheet.slots];
  let slotPriced = false;
  for (const { entry, price } of prices) {
    if (price === undefined) continue;
    if (entry.buy.kind === 'item') sets.push(`PRICES.items.${entry.buy.rarity}=${roundPrice(price / sheet.shopShare)}`);
    else {
      slots[entry.buy.slot - 5] = price;
      slotPriced = true;
    }
  }
  if (slotPriced) sets.push(`PRICES.slots=[${slots.join(',')}]`);
  return sets;
}
