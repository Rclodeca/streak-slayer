// The shopping list (the economy rework design, §9, rewritten to the user's
// goals of 2026-12-02): what a regular player buys and when in climbs I and
// II, as the check that the prices fit together. It no longer sets prices
// (effort.ts does, from days of income); it reads the day a balanced free
// player could afford each buy in list order, and on its own, with what their
// talents actually took left out. Each run is read on its own and the median
// day taken (a median curve runs low late in a climb, where only the slower
// runs are left). Climb II re-buys climb I's buys on the same climb days
// (prestige wipes slots, items and upgrades), then adds its own; each climb
// ends with the prestige price.

import type { RunResult } from '../runner';
import type { MilestoneId } from './milestones';
import { PRICES, ladderPrice, prestigePrice, shopPrice } from './prices';
import type { PriceSheet } from './prices';

export type ListItem = 'uncommon' | 'rare' | 'epic' | 'relic';
export type ListUpgrade = 'enchant' | 'overdrive' | 'reroll';

export type ListBuy =
  | { kind: 'item'; rarity: ListItem }
  | { kind: 'slot'; slot: 5 | 6 | 7 | 8 }
  /** The `step`th buy of an upgrade this climb (1 = the first). */
  | { kind: 'upgrade'; upgrade: ListUpgrade; step: number }
  | { kind: 'potions'; count: number }
  | { kind: 'prestige' };

/**
 * A buy on the list: its name, climb and day in the climb ('end' = the
 * climb's last day), and the milestone the sim notes it by, when it has one. A
 * replay re-buys a climb I buy in climb II.
 */
export interface ListEntry {
  label: string;
  climb: number;
  day: number | 'end';
  buy: ListBuy;
  id?: MilestoneId;
  replay?: boolean;
}

/**
 * Climb I's buys, also re-bought in climb II (the prestige aside: each climb
 * pays its own). Drops gear the hero (the sim, 2026-12-02: rares worn from
 * about day 3 and an epic from about day 17, nearly all dropped), so the list
 * buys no uncommon or rare: one shop epic makes the user's 2 epics by the end
 * of climb I. The 7th slot waits for climb II, which only has to end with all
 * four. The relic is a climb III save (milestones.ts): in climb II the
 * slots, upgrades and prestige take the gold.
 */
const CLIMB_ONE: Omit<ListEntry, 'climb'>[] = [
  { label: '5th slot', id: 'slot-5', day: 4, buy: { kind: 'slot', slot: 5 } },
  { label: '1st reroll', day: 8, buy: { kind: 'upgrade', upgrade: 'reroll', step: 1 } },
  { label: '1st Overdrive', day: 10, buy: { kind: 'upgrade', upgrade: 'overdrive', step: 1 } },
  { label: '6th slot', id: 'slot-6', day: 12, buy: { kind: 'slot', slot: 6 } },
  { label: 'Epic (shop)', id: 'first-epic', day: 15, buy: { kind: 'item', rarity: 'epic' } },
  { label: '3 Health Potions', day: 18, buy: { kind: 'potions', count: 3 } },
];

const PRESTIGE: Omit<ListEntry, 'climb'> = { label: 'Prestige', day: 'end', buy: { kind: 'prestige' } };

export const SHOPPING_LIST: ListEntry[] = [
  ...CLIMB_ONE.map((e) => ({ ...e, climb: 1 })),
  { ...PRESTIGE, climb: 1 },
  ...CLIMB_ONE.map((e) => ({ ...e, climb: 2, replay: true })),
  { label: '7th slot', id: 'slot-7', climb: 2, day: 8, buy: { kind: 'slot', slot: 7 } },
  { label: '2nd Overdrive', climb: 2, day: 20, buy: { kind: 'upgrade', upgrade: 'overdrive', step: 2 } },
  { label: '8th slot', id: 'slot-8', climb: 2, day: 25, buy: { kind: 'slot', slot: 8 } },
  { label: '2nd reroll', climb: 2, day: 25, buy: { kind: 'upgrade', upgrade: 'reroll', step: 2 } },
  { ...PRESTIGE, climb: 2 },
];

/** Gold by climb day (index 1 = the climb's first day); undefined where too few runs are still in the climb. */
export type Curve = (number | undefined)[];

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/** What a curve counts beyond gold earned less deaths: earn keys to leave out, and spend keys to take off. */
export interface CurveOpts {
  skip?: string[];
  less?: string[];
}

/** One run's gold through each day of climb `climb` (index 1 = its first day) to the climb's end, less deaths, per `opts`; undefined when it never began the climb. A climb the run never finished ends on its last ledger day. */
export function runCurve(result: RunResult, climb: number, opts: CurveOpts = {}): Curve | undefined {
  const e = result.economy!;
  if (e.climbStarts[climb - 1] === undefined) return undefined;
  const start = e.climbStarts[climb - 1];
  const byDay: number[] = [];
  let last = 0;
  for (const [row, amount] of e.ledger) {
    const [day, c, currency, flow, key] = row.split('|');
    last = Math.max(last, Number(day));
    if (Number(c) !== climb || currency !== 'gold') continue;
    const gold = flow === 'earn' ? (opts.skip?.includes(key) ? 0 : amount)
      : flow === 'lose' && key === 'death' ? -amount
      : flow === 'spend' && opts.less?.includes(key) ? -amount : 0;
    const d = Number(day) - start + 1;
    byDay[d] = (byDay[d] ?? 0) + gold;
  }
  const length = (e.climbStarts[climb] ?? last + 1) - start;
  let total = 0;
  return [undefined, ...Array.from({ length }, (_, i) => (total += byDay[i + 1] ?? 0))];
}

/**
 * The median gold earned in climb `climb` through each of its days, less gold
 * lost to deaths (pouch gold counts), over the runs still in the climb that
 * day; `opts` leaves out earn keys and takes off spend keys. It stops on the
 * first day fewer than half the runs that began the climb are still in it.
 */
export function incomeCurve(results: RunResult[], climb: number, opts: CurveOpts = {}): Curve {
  const runs = results.map((r) => runCurve(r, climb, opts)).filter((c): c is Curve => c !== undefined);
  const curve: Curve = [undefined];
  for (let d = 1; ; d++) {
    const still = runs.filter((r) => r.length > d);
    if (!still.length || still.length * 2 < runs.length) return curve;
    curve[d] = median(still.map((r) => r[d]!));
  }
}

/** One run's gold for list buys through each day of climbs I and II: earned, less deaths and what its talents took. */
export function spendableCurves(result: RunResult): (Curve | undefined)[] {
  return [1, 2].map((climb) => runCurve(result, climb, { less: ['talents'] }));
}

/** A list buy's price on the sheet: the shop price for an item, the slot's or the ladder step's price, the potions', or the climb's prestige price. */
export function listPrice(entry: Pick<ListEntry, 'buy' | 'climb'>, sheet: PriceSheet = PRICES): number {
  const { buy } = entry;
  switch (buy.kind) {
    case 'item': return shopPrice(buy.rarity, sheet);
    case 'slot': return sheet.slots[buy.slot - 5];
    case 'upgrade': return ladderPrice(sheet.upgrades[buy.upgrade], buy.step - 1);
    case 'potions': return buy.count * sheet.supplies.health;
    case 'prestige': return prestigePrice(entry.climb - 1, sheet);
  }
}

/** A list day as a climb day: 'end' is the curve's last day. */
export function listDay(entry: Pick<ListEntry, 'day'>, curve: Curve | undefined): number | undefined {
  if (entry.day !== 'end') return entry.day;
  return curve && curve.length > 1 ? curve.length - 1 : undefined;
}

/** When a list buy is affordable: in list order (after every list buy before it in the climb), and on its own. */
export interface Afford {
  inOrder?: number;
  alone?: number;
}

/** The first climb day the curve covers `need`. */
function firstDay(curve: Curve, need: number): number | undefined {
  for (let d = 1; d < curve.length; d++) if ((curve[d] ?? -1) >= need) return d;
  return undefined;
}

/** Per list entry (in SHOPPING_LIST order, replays included): one run's afford days on its spendable curves (`curves[climb - 1]`), at the sheet's prices. */
export function affordOn(curves: (Curve | undefined)[], sheet: PriceSheet = PRICES): Afford[] {
  const total: number[] = [];
  return SHOPPING_LIST.map((entry) => {
    const price = listPrice(entry, sheet);
    const need = (total[entry.climb] ?? 0) + price;
    total[entry.climb] = need;
    const curve = curves[entry.climb - 1] ?? [];
    return { inOrder: firstDay(curve, need), alone: firstDay(curve, price) };
  });
}

/** The median day among the runs that have one, as the milestones read it; undefined when under half do. */
function medianDay(days: (number | undefined)[]): number | undefined {
  const got = days.filter((d): d is number => d !== undefined).sort((a, b) => a - b);
  return got.length && got.length * 2 >= days.length ? got[Math.floor(got.length / 2)] : undefined;
}

/** Per list entry: the median afford days over the runs that began its climb (undefined when under half could afford it in the climb). */
export function affordDays(results: RunResult[], sheet: PriceSheet = PRICES): Afford[] {
  const perRun = results.map((r) => ({ began: r.economy!.climbStarts.length, afford: affordOn(spendableCurves(r), sheet) }));
  return SHOPPING_LIST.map((entry, i) => {
    const runs = perRun.filter((p) => p.began >= entry.climb);
    return { inOrder: medianDay(runs.map((p) => p.afford[i].inOrder)), alone: medianDay(runs.map((p) => p.afford[i].alone)) };
  });
}

/** Per list climb: the list's total at the sheet's prices, and the median gold spendable by each run's climb end (over the runs that finished it). */
export function listBudget(results: RunResult[], sheet: PriceSheet = PRICES): { climb: number; total: number; spendable?: number }[] {
  const climbs = [...new Set(SHOPPING_LIST.map((e) => e.climb))];
  return climbs.map((climb) => {
    const ends = results.filter((r) => r.economy!.climbStarts[climb] !== undefined).map((r) => spendableCurves(r)[climb - 1]!).map((c) => c[c.length - 1] ?? 0);
    return { climb, total: SHOPPING_LIST.filter((e) => e.climb === climb).reduce((a, e) => a + listPrice(e, sheet), 0), spendable: ends.length ? median(ends) : undefined };
  });
}
