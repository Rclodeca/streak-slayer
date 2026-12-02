// Prices from days of income (the 2026-12-02 review; MEKAI's "effort to
// afford"). Each price on the sheet is meant for a point in a climb and costs
// a number of days of the free player's gold income there. A ladder (enchant,
// Overdrive, reroll, the prestige price) names its first and last step and
// rises by the same factor each step between. Each price reads only its own
// point, so changing one never moves another (the shopping list's old gap
// pricing did, and bounced). The shopping list (shoppingList.ts) is the check
// that the buys fit together; the targets are the user's goals of 2026-12-02
// turned into days (the days are our proposal).

import { roundPrice } from '../../../src/game-engine/constants/economy';
import type { RunResult } from '../runner';
import { PRICES, ladderPrice, prestigePrice, shopPrice } from './prices';
import type { PriceSheet } from './prices';
import { runCurve } from './shoppingList';
import type { Curve, ListItem, ListUpgrade } from './shoppingList';

/** A point in a climb ('end' = its last day) and the days of income a price there should cost. */
export interface At {
  climb: number;
  day: number | 'end';
  days: number;
}

export type Priced =
  | { kind: 'item'; rarity: ListItem }
  | { kind: 'slot'; slot: 5 | 6 | 7 | 8 }
  | { kind: 'ladder'; ladder: ListUpgrade | 'prestige'; steps: number }
  | { kind: 'potion' };

/** A price's target: what it prices, its point, and for a ladder its last step's point. Items are priced at the shop's price (the catalog's follows from the shop share). */
export interface PriceTarget {
  label: string;
  priced: Priced;
  at: At;
  last?: At;
}

/**
 * The targets, from the user's goals (2026-12-02): slots all bought by the end
 * of climb II; a shop epic in climb I (a drop brings the second); 1–2
 * Overdrives and 1–3 rerolls a climb; a few Health Potions; enchants dear,
 * from climb II, and all 8 only long after rank V (the 8th alone is 70 days of
 * climb V's gold); prestige a short save every climb, from about 4½ days of
 * climb I's gold to 7 of climb V's. The uncommon and rare keep the user's
 * first notes (days 2 and 5–6). The relic is meant for climb III: in climb II
 * the slots, upgrades and prestige take the gold.
 */
export const PRICE_TARGETS: PriceTarget[] = [
  { label: 'Uncommon (shop)', priced: { kind: 'item', rarity: 'uncommon' }, at: { climb: 1, day: 2, days: 1.3 } },
  { label: 'Rare (shop)', priced: { kind: 'item', rarity: 'rare' }, at: { climb: 1, day: 6, days: 1.8 } },
  { label: 'Epic (shop)', priced: { kind: 'item', rarity: 'epic' }, at: { climb: 1, day: 15, days: 6.25 } },
  { label: 'Relic (shop)', priced: { kind: 'item', rarity: 'relic' }, at: { climb: 3, day: 20, days: 8 } },
  { label: '5th slot', priced: { kind: 'slot', slot: 5 }, at: { climb: 1, day: 4, days: 1.4 } },
  { label: '6th slot', priced: { kind: 'slot', slot: 6 }, at: { climb: 1, day: 12, days: 2.75 } },
  { label: '7th slot', priced: { kind: 'slot', slot: 7 }, at: { climb: 2, day: 8, days: 3 } },
  { label: '8th slot', priced: { kind: 'slot', slot: 8 }, at: { climb: 2, day: 25, days: 4.6 } },
  { label: 'Reroll', priced: { kind: 'ladder', ladder: 'reroll', steps: 3 }, at: { climb: 1, day: 8, days: 0.75 }, last: { climb: 3, day: 25, days: 2.4 } },
  { label: 'Overdrive', priced: { kind: 'ladder', ladder: 'overdrive', steps: 3 }, at: { climb: 1, day: 10, days: 2 }, last: { climb: 3, day: 30, days: 6 } },
  { label: 'Enchant', priced: { kind: 'ladder', ladder: 'enchant', steps: 8 }, at: { climb: 2, day: 30, days: 6 }, last: { climb: 5, day: 'end', days: 70 } },
  { label: 'Health Potion', priced: { kind: 'potion' }, at: { climb: 1, day: 15, days: 0.3 } },
  { label: 'Prestige', priced: { kind: 'ladder', ladder: 'prestige', steps: 5 }, at: { climb: 1, day: 'end', days: 4.65 }, last: { climb: 5, day: 'end', days: 7 } },
];

/** Half the window gold a day is read over: the week around the day, or a climb's last 4 days for its end. */
const HALF_WEEK = 3;

/** A point's climb day: 'end' is the curve's last day. */
export function pointDay(at: Pick<At, 'day'>, curve: Curve): number | undefined {
  if (at.day !== 'end') return at.day < curve.length ? at.day : undefined;
  return curve.length > 1 ? curve.length - 1 : undefined;
}

/** Gold a day around climb day `day`: what the week around it earned (clipped to the climb), per day; undefined past the curve. */
export function goldPerDay(curve: Curve, day: number | undefined): number | undefined {
  if (day === undefined || day < 1 || day >= curve.length) return undefined;
  const lo = Math.max(1, day - HALF_WEEK);
  const hi = Math.min(curve.length - 1, day + HALF_WEEK);
  return ((curve[hi] ?? 0) - (lo > 1 ? curve[lo - 1] ?? 0 : 0)) / (hi - lo + 1);
}

/** Gold a day at a point in a climb. */
export type PerDay = (at: Pick<At, 'climb' | 'day'>) => number | undefined;

/** Gold a day read off one curve per climb (`curves[climb - 1]`). */
export function perDayFromCurves(curves: Curve[]): PerDay {
  return (at) => {
    const curve = curves[at.climb - 1] ?? [];
    return goldPerDay(curve, pointDay(at, curve));
  };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

/**
 * Gold a day from the runs, starting gold left out (it isn't income): each
 * run's own week around the day (a climb's end: each run's own end), the
 * median over the runs still in the climb then; undefined when under half
 * the runs that began it are. Read per run, as a median curve's slope runs
 * low late in a climb, where only the slower runs are left.
 */
export function perDayFromRuns(results: RunResult[]): PerDay {
  const curves = new Map<number, Curve[]>();
  const of = (climb: number) => {
    if (!curves.has(climb)) curves.set(climb, results.map((r) => runCurve(r, climb, { skip: ['start'] })).filter((c): c is Curve => c !== undefined));
    return curves.get(climb)!;
  };
  return (at) => {
    const runs = of(at.climb);
    const days = runs.map((c) => goldPerDay(c, pointDay(at, c))).filter((g): g is number => g !== undefined);
    return days.length && days.length * 2 >= runs.length ? median(days) : undefined;
  };
}

/** A target's result: gold a day at its point(s), and the price (or ladder) its days give; undefined past the runs. */
export interface TargetPrice {
  target: PriceTarget;
  perDay?: number;
  lastPerDay?: number;
  price?: number;
  ladder?: number[];
}

/** Each target's price from gold a day at its point. A ladder's steps rise by one factor from its first to its last. */
export function priceFromDays(perDayAt: PerDay, targets: PriceTarget[] = PRICE_TARGETS): TargetPrice[] {
  return targets.map((target) => {
    const perDay = perDayAt(target.at);
    if (perDay === undefined) return { target };
    const first = target.at.days * perDay;
    if (target.priced.kind !== 'ladder') return { target, perDay, price: roundPrice(first) };
    const lastPerDay = target.last ? perDayAt(target.last) : perDay;
    if (lastPerDay === undefined) return { target, perDay };
    const steps = target.priced.steps;
    const last = (target.last ?? target.at).days * lastPerDay;
    const factor = steps > 1 ? (last / first) ** (1 / (steps - 1)) : 1;
    const ladder = Array.from({ length: steps }, (_, i) => roundPrice(first * factor ** i));
    return { target, perDay, lastPerDay, price: ladder[0], ladder };
  });
}

/** A target's price on the sheet: the shop price, the slot's, the potion's, or a ladder's steps (the prestige ladder as many steps as the target has). */
export function sheetPrices(priced: Priced, sheet: PriceSheet = PRICES): number[] {
  switch (priced.kind) {
    case 'item': return [shopPrice(priced.rarity, sheet)];
    case 'slot': return [sheet.slots[priced.slot - 5]];
    case 'potion': return [sheet.supplies.health];
    case 'ladder': {
      const kind = priced.ladder;
      if (kind === 'prestige') return Array.from({ length: priced.steps }, (_, i) => prestigePrice(i, sheet));
      return Array.from({ length: Math.max(priced.steps, sheet.upgrades[kind].length) }, (_, i) => ladderPrice(sheet.upgrades[kind], i));
    }
  }
}

/** The `--set` lines that write the derived prices into the sheet: catalog prices (shop price ÷ shop share), slots (the sheet's for any left unpriced), ladders, the potion. */
export function daysSets(prices: TargetPrice[], sheet: PriceSheet = PRICES): string[] {
  const sets: string[] = [];
  const slots = [...sheet.slots];
  let slotPriced = false;
  for (const { target, price, ladder } of prices) {
    const { priced } = target;
    if (price === undefined) continue;
    if (priced.kind === 'item') sets.push(`PRICES.items.${priced.rarity}=${roundPrice(price / sheet.shopShare)}`);
    else if (priced.kind === 'slot') {
      slots[priced.slot - 5] = price;
      slotPriced = true;
    } else if (priced.kind === 'potion') sets.push(`PRICES.supplies.health=${price}`);
    else if (ladder) sets.push(priced.ladder === 'prestige' ? `PRICES.prestige=[${ladder.join(',')}]` : `PRICES.upgrades.${priced.ladder}=[${ladder.join(',')}]`);
  }
  if (slotPriced) sets.push(`PRICES.slots=[${slots.join(',')}]`);
  return sets;
}
