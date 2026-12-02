// The economy report (npm run sim -- --economy): income per climb and its
// curve, the shopping list (time to afford against time to purchase, and the
// prices it gives), the target table for the rest, unspent gold and pouch
// share, days saved per gem, the ledger, kills and buys per climb, and how the
// talent styles move the milestones and climb lengths. Medians only when half
// the runs got there, as the rest of the sim reads them.

import { TRIAL_SETS } from '../../../src/game-engine/constants/trials';
import type { RunResult } from '../runner';
import { firstDay, fromJSON, sum } from './ledger';
import type { Ledger } from './ledger';
import { LABELS, TARGETS, checkBetween, checkTarget } from './milestones';
import type { Hit, MilestoneId } from './milestones';
import type { PayerKind } from './prices';
import type { TalentStyle } from './shopper';
import { SHOPPING_LIST, affordDays, incomeCurve, listPrice, listSets, priceFromList } from './shoppingList';
import type { ListEntry } from './shoppingList';

const MILESTONES = Object.keys(LABELS) as MilestoneId[];
/** Climb names: the climb after rank V (no more prestige) is V+. */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'V+'];

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const eco = (r: RunResult) => r.economy!;
const ledgers = new WeakMap<RunResult, Ledger>();
const ledgerOf = (r: RunResult) => {
  if (!ledgers.has(r)) ledgers.set(r, fromJSON(eco(r).ledger));
  return ledgers.get(r)!;
};

/** The median hit by day, or undefined when under half the runs got there. */
export function medianHit(hits: (Hit | undefined)[]): Hit | undefined {
  const got = hits.filter((h): h is Hit => h !== undefined).sort((a, b) => a.day - b.day);
  return got.length * 2 >= hits.length && got.length ? got[Math.floor(got.length / 2)] : undefined;
}

const hitOf = (results: RunResult[], id: MilestoneId) => medianHit(results.map((r) => eco(r).hits[id]));

/** The median length of climb `climb` among runs that finished it (30 when none did). */
function climbLength(results: RunResult[], climb: number): number {
  const lengths = results.map((r) => eco(r).climbStarts).filter((s) => s[climb] !== undefined).map((s) => s[climb] - s[climb - 1]);
  return lengths.length ? median(lengths) : 30;
}

const cell = (hit: Hit | undefined) => (hit ? `d${hit.day} (${ROMAN[hit.climb - 1] ?? hit.climb}·${hit.climbDay})` : '—');
const dayCell = (hit: Hit | undefined) => (hit ? `d${hit.day}` : '—');

export const TARGET_HEAD = ['Milestone', 'Free target', 'Payer target', 'Free', '', 'Light', '', 'Heavy', ''];

/** Per milestone: the targets, then the free, light and heavy medians, each with its check. */
export function targetTable(byPayer: Record<PayerKind, RunResult[]>): string[][] {
  return (Object.keys(TARGETS) as MilestoneId[]).map((id) => {
    const t = TARGETS[id]!;
    const [free, light, heavy] = (['free', 'light', 'heavy'] as const).map((p) => hitOf(byPayer[p], id));
    const len = (p: PayerKind, hit: Hit | undefined) => (hit ? climbLength(byPayer[p], hit.climb) : 30);
    return [
      LABELS[id], t.text[0], t.text[1],
      cell(free), checkTarget(t.free, free, len('free', free)),
      cell(light), checkBetween(light?.day, free?.day, heavy?.day),
      cell(heavy), checkTarget(t.payer, heavy, len('heavy', heavy), free?.day),
    ];
  });
}

export const LIST_HEAD = ['Buy', 'List', 'Price', 'Afford', 'Purchase', 'Days late', '×', 'Light', '', 'Heavy', ''];

const LIST = SHOPPING_LIST.filter((e) => !e.replay);
const climbDay = (climb: number, day: number | undefined) => (day === undefined ? '—' : `${ROMAN[climb - 1]}·${day}`);
const curvesOf = (results: RunResult[]) => [incomeCurve(results, 1), incomeCurve(results, 2)];

/** How a purchase sits against its afford day: days late and the ratio, in the entry's climb; no verdict. */
export function purchaseGap(entry: ListEntry, afford: number | undefined, hit: Hit | undefined): { late: string; ratio: string } {
  if (!hit || afford === undefined) return { late: '—', ratio: '—' };
  if (hit.climb !== entry.climb) return { late: hit.climb < entry.climb ? 'climb sooner' : 'climb later', ratio: '—' };
  return { late: String(hit.climbDay - afford), ratio: (hit.climbDay / afford).toFixed(1) };
}

/** Per list buy: its list day and sheet price, the free player's afford and purchase days and the gap, then the light and heavy afford days with their checks. */
export function listTable(byPayer: Record<PayerKind, RunResult[]>): string[][] {
  const [free, light, heavy] = (['free', 'light', 'heavy'] as const).map((p) => affordDays(curvesOf(byPayer[p])));
  return LIST.map((entry) => {
    const hit = hitOf(byPayer.free, entry.id);
    const { late, ratio } = purchaseGap(entry, free[entry.id], hit);
    const h = heavy[entry.id];
    return [
      LABELS[entry.id], climbDay(entry.climb, entry.day), String(listPrice(entry.buy)),
      climbDay(entry.climb, free[entry.id]), cell(hit), late, ratio,
      climbDay(entry.climb, light[entry.id]), checkBetween(light[entry.id], free[entry.id], h),
      climbDay(entry.climb, h),
      free[entry.id] === undefined && h !== undefined ? '—' : checkTarget({ ofFree: 0.5 }, h === undefined ? undefined : { day: h, climb: entry.climb, climbDay: h }, 30, free[entry.id]),
    ];
  });
}

export const LIST_PRICE_HEAD = ['Buy', 'List', 'Spendable', 'From list', 'Sheet'];

/** Per list buy: the gold a free balanced player can spend on its day, the price the list gives, and the sheet's; with the `--set` lines that apply them. */
export function listPriceTable(free: RunResult[]): { rows: string[][]; sets: string[] } {
  const prices = priceFromList(curvesOf(free));
  const rows = prices.map(({ entry, spendable, raw, price }) => [
    LABELS[entry.id], climbDay(entry.climb, entry.day),
    spendable === undefined ? '—' : String(spendable),
    price !== undefined ? String(price) : raw !== undefined ? '≤0' : '—',
    String(listPrice(entry.buy)),
  ]);
  return { rows, sets: listSets(prices) };
}

export const SPEED_HEAD = ['Milestone', 'Free', 'Payer', 'Days saved', 'Per 100 gems'];

/** Per milestone: the free and payer medians, days saved, and days saved per 100 gems the payer had spent by then. */
export function speedUp(free: RunResult[], payer: RunResult[]): string[][] {
  return MILESTONES.map((id) => {
    const f = hitOf(free, id);
    const p = hitOf(payer, id);
    if (!f || !p) return [LABELS[id], dayCell(f), dayCell(p), '—', '—'];
    const saved = f.day - p.day;
    const gems = median(payer.map((r) => sum(ledgerOf(r), { currency: 'gems', flow: 'spend', toDay: p.day })));
    return [LABELS[id], dayCell(f), dayCell(p), String(saved), gems > 0 ? ((saved / gems) * 100).toFixed(1) : '—'];
  });
}

/** The median of each source and sink in climb `climb`, gold first; lost gold on its own rows. */
export function ledgerTable(results: RunResult[], climb: number): string[][] {
  const rows = new Set<string>();
  for (const r of results) for (const [row] of eco(r).ledger) {
    const [, c, currency, flow, key] = row.split('|');
    if (Number(c) === climb && currency !== 'count') rows.add(`${currency}|${flow}|${key}`);
  }
  const order = ['gold|earn', 'gold|spend', 'gold|lose', 'gems|earn', 'gems|spend'];
  return [...rows]
    .sort((a, b) => order.indexOf(a.split('|').slice(0, 2).join('|')) - order.indexOf(b.split('|').slice(0, 2).join('|')) || a.localeCompare(b))
    .map((row) => {
      const [currency, flow, key] = row.split('|') as ['gold' | 'gems', 'earn' | 'spend' | 'lose', string];
      return [currency, flow, key, String(Math.round(median(results.map((r) => sum(ledgerOf(r), { currency, flow, key, climb })))))];
    });
}

export const INCOME_HEAD = ['Climb', 'Days', 'Gold earned', 'Gold a day', 'Free gems'];

/** Per finished climb (I–V): its median length, gold earned (all sources), gold a day, and free gems earned (bought gems left out). */
export function incomeTable(results: RunResult[]): string[][] {
  const rows: string[][] = [];
  for (let climb = 1; climb <= 5; climb++) {
    const done = results.filter((r) => eco(r).climbStarts[climb] !== undefined);
    if (!done.length) break;
    const length = (r: RunResult) => eco(r).climbStarts[climb] - eco(r).climbStarts[climb - 1];
    const goldOf = (r: RunResult) => sum(ledgerOf(r), { currency: 'gold', flow: 'earn', climb });
    rows.push([
      ROMAN[climb - 1],
      String(median(done.map(length))),
      String(Math.round(median(done.map(goldOf)))),
      String(Math.round(median(done.map((r) => goldOf(r) / length(r))))),
      String(Math.round(median(done.map((r) => sum(ledgerOf(r), { currency: 'gems', flow: 'earn', climb, notKeys: ['bought'] }))))),
    ]);
  }
  return rows;
}

export const CURVE_DAYS = [3, 7, 10, 14, 21, 28];

/** Per climb begun (I–V): the income curve (gold earned less death losses, pouches in) on each of CURVE_DAYS, '—' past its end. */
export function curveTable(results: RunResult[]): string[][] {
  const rows: string[][] = [];
  for (let climb = 1; climb <= 5 && results.some((r) => eco(r).climbStarts[climb - 1] !== undefined); climb++) {
    const curve = incomeCurve(results, climb);
    rows.push([ROMAN[climb - 1], ...CURVE_DAYS.map((d) => (curve[d] === undefined ? '—' : String(Math.round(curve[d]!))))]);
  }
  return rows;
}

/** Each finished climb (I–V, stopping at the first none finished): the runs that finished it and each one's length. */
function finishedClimbs(results: RunResult[]): { climb: number; done: RunResult[]; start: (r: RunResult) => number; length: (r: RunResult) => number }[] {
  const climbs = [];
  for (let climb = 1; climb <= 5; climb++) {
    const done = results.filter((r) => eco(r).climbStarts[climb] !== undefined);
    if (!done.length) break;
    const start = (r: RunResult) => eco(r).climbStarts[climb - 1];
    climbs.push({ climb, done, start, length: (r: RunResult) => eco(r).climbStarts[climb] - start(r) });
  }
  return climbs;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export const UNSPENT_HEAD = ['Climb', 'Held at ⅔', 'Lost at prestige', 'Share of gold'];

/** Per finished climb: gold held on the climb day at ⅔ of its length, gold lost at prestige, and that loss as a share of the climb's gold earned. */
export function unspentTable(results: RunResult[]): string[][] {
  return finishedClimbs(results).map(({ climb, done, start, length }) => {
    const held = (r: RunResult) => {
      const toDay = start(r) + Math.round((2 / 3) * length(r)) - 1;
      const l = ledgerOf(r);
      return sum(l, { currency: 'gold', flow: 'earn', climb, toDay }) - sum(l, { currency: 'gold', flow: 'spend', climb, toDay }) - sum(l, { currency: 'gold', flow: 'lose', climb, toDay });
    };
    const lost = (r: RunResult) => sum(ledgerOf(r), { currency: 'gold', key: 'prestige', climb });
    const earned = (r: RunResult) => sum(ledgerOf(r), { currency: 'gold', flow: 'earn', climb });
    return [ROMAN[climb - 1], String(Math.round(median(done.map(held)))), String(Math.round(median(done.map(lost)))), pct(median(done.map((r) => lost(r) / (earned(r) || 1))))];
  });
}

/** The Gold Pouch's most a heavy payer's climb gold should come from (§10). */
export const POUCH_CAP = 0.4;
export const POUCH_HEAD = ['Climb', 'Light', 'Heavy', 'Check'];

/** Per finished climb: the share of the climb's gold from pouches, light and heavy, and whether heavy is over POUCH_CAP. */
export function pouchTable(light: RunResult[], heavy: RunResult[]): string[][] {
  const shareOf = (results: RunResult[], climb: number) => {
    const done = results.filter((r) => eco(r).climbStarts[climb] !== undefined);
    return done.length ? median(done.map((r) => sum(ledgerOf(r), { currency: 'gold', key: 'pouch', climb }) / (sum(ledgerOf(r), { currency: 'gold', flow: 'earn', climb }) || 1))) : undefined;
  };
  return finishedClimbs([...light, ...heavy]).map(({ climb }) => {
    const [l, h] = [shareOf(light, climb), shareOf(heavy, climb)];
    return [ROMAN[climb - 1], l === undefined ? '—' : pct(l), h === undefined ? '—' : pct(h), h === undefined ? '—' : h > POUCH_CAP ? 'over' : 'ok'];
  });
}

export const CLIMB_HEAD = ['Climb', 'Days', 'Kills a day', 'Gold a kill', 'Kills d1–3', '5th slot', 'Buys a week', 'Shop share'];

/** Per finished climb: its length, kills a day, gold a kill, kills on days 1–3, the climb day of its first slot buy, buys a week, and the shop's share of item buys. */
export function climbTable(results: RunResult[]): string[][] {
  return finishedClimbs(results).map(({ climb, done, start, length }) => {
    const count = (r: RunResult, key: string, toDay?: number) => sum(ledgerOf(r), { currency: 'count', key, climb, toDay });
    const kills = (r: RunResult) => count(r, 'kills');
    const slotDays = done.map((r) => firstDay(ledgerOf(r), { currency: 'count', key: 'slots', climb })).map((d, i) => (d === undefined ? undefined : d - start(done[i]) + 1));
    const slotGot = slotDays.filter((d): d is number => d !== undefined);
    const buys = (r: RunResult) => ['shop', 'catalog', 'slots', 'upgrades'].reduce((a, k) => a + count(r, k), 0);
    const withItems = done.filter((r) => count(r, 'shop') + count(r, 'catalog') > 0);
    return [
      ROMAN[climb - 1],
      String(median(done.map(length))),
      median(done.map((r) => kills(r) / length(r))).toFixed(1),
      String(Math.round(median(done.map((r) => sum(ledgerOf(r), { currency: 'gold', key: 'kills', climb }) / (kills(r) || 1))))),
      String(median(done.map((r) => count(r, 'kills', start(r) + 2)))),
      slotGot.length * 2 >= done.length && slotGot.length ? String(median(slotGot)) : '—',
      median(done.map((r) => buys(r) / (length(r) / 7))).toFixed(1),
      withItems.length ? pct(median(withItems.map((r) => count(r, 'shop') / (count(r, 'shop') + count(r, 'catalog'))))) : '—',
    ];
  });
}

/** Per talent style played: the median length of climbs I–V and the day rank V lands, '—' when under half the runs got there. */
export function styleLengths(byStyle: Record<TalentStyle, RunResult[]>): string[][] {
  return (Object.entries(byStyle) as [TalentStyle, RunResult[]][]).filter(([, results]) => results.length).map(([style, results]) => {
    const starts = results.map((r) => eco(r).climbStarts);
    const at = (i: number) => {
      const got = starts.filter((s) => s[i] !== undefined);
      return got.length * 2 >= starts.length ? got : undefined;
    };
    const lengths = [1, 2, 3, 4, 5].map((c) => {
      const got = at(c);
      return got ? String(median(got.map((s) => s[c] - s[c - 1]))) : '—';
    });
    const rankV = at(5);
    return [style, ...lengths, rankV ? `d${median(rankV.map((s) => s[5]))}` : '—'];
  });
}

/** Per milestone: the median day for each talent style. */
export function talentTable(byStyle: Record<TalentStyle, RunResult[]>): string[][] {
  return MILESTONES.map((id) => [LABELS[id], ...(['eager', 'balanced', 'light'] as const).map((s) => dayCell(hitOf(byStyle[s], id)))]);
}

export function printRows(title: string, head: string[], rows: string[][]): void {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)));
  const line = (r: string[]) => r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i]))).join('  ');
  console.log(`\n${title}`);
  console.log(line(head));
  for (const r of rows) console.log(line(r));
}

/** The runs for one player, payer and talent style; undefined when that set wasn't played. */
export type Runs = (player: string, payer: PayerKind, style: TalentStyle) => RunResult[] | undefined;

const NOT_SIMMED_TRIALS = ['crits', 'enchants', 'ranks', 'feats'] as const;

/** Prints the economy report for `decent` (balanced talents), with a line each for the other players and the talent-style table. */
export function printEconomy(runs: Runs, players: string[]): void {
  const main = players.includes('decent') ? 'decent' : players[0];
  const pick = (player: string, payer: PayerKind, style: TalentStyle = 'balanced') => runs(player, payer, style) ?? [];
  const byPayer = { free: pick(main, 'free'), light: pick(main, 'light'), heavy: pick(main, 'heavy') };
  if (byPayer.free.length) printRows(`== Income per climb (${main}, free)`, INCOME_HEAD, incomeTable(byPayer.free));
  if (byPayer.free.length) printRows(`== Income curve (${main}, free; gold by climb day, death losses off)`, ['Climb', ...CURVE_DAYS.map((d) => `d${d}`)], curveTable(byPayer.free));
  if (byPayer.free.length) {
    printRows('== Shopping list (time to afford vs time to purchase)', LIST_HEAD, listTable(byPayer));
    const { rows, sets } = listPriceTable(byPayer.free);
    printRows('== Prices from the shopping list (free)', LIST_PRICE_HEAD, rows);
    console.log(`To apply: ${sets.map((s) => `--set '${s}'`).join(' ')}`);
  }
  printRows(`== Targets (${main}, balanced talents)`, TARGET_HEAD, targetTable(byPayer));
  if (byPayer.free.length) printRows(`== Unspent gold (${main}, free)`, UNSPENT_HEAD, unspentTable(byPayer.free));
  if (byPayer.light.length || byPayer.heavy.length) printRows(`== Gold Pouch share of the climb's gold (cap ${pct(POUCH_CAP)} heavy)`, POUCH_HEAD, pouchTable(byPayer.light, byPayer.heavy));
  for (const payer of ['light', 'heavy'] as const) {
    if (byPayer.free.length && byPayer[payer].length) printRows(`== Days saved, ${payer} payer vs free`, SPEED_HEAD, speedUp(byPayer.free, byPayer[payer]));
  }
  for (const payer of ['free', 'heavy'] as const) {
    if (byPayer[payer].length) printRows(`== Climbs (${main}, ${payer})`, CLIMB_HEAD, climbTable(byPayer[payer]));
  }
  for (const climb of [1, 2]) {
    for (const payer of ['free', 'heavy'] as const) {
      if (byPayer[payer].length) printRows(`== Ledger, climb ${ROMAN[climb - 1]}, ${payer} (median per run)`, ['Currency', 'Flow', 'Key', 'Amount'], ledgerTable(byPayer[payer], climb));
    }
  }
  for (const player of players.filter((p) => p !== main)) {
    const free = pick(player, 'free');
    if (!free.length) continue;
    const off = targetTable({ free, light: free, heavy: free }).filter((r) => r[4] !== 'hit').map((r) => `${r[0]} ${r[4]} ${r[3]}`);
    console.log(`\n${player}, free: ${off.length ? off.join('; ') : 'every target hit'}`);
  }
  for (const payer of ['free', 'heavy'] as const) {
    const byStyle = { eager: pick(main, payer, 'eager'), balanced: pick(main, payer, 'balanced'), light: pick(main, payer, 'light') };
    if (Object.values(byStyle).every((r) => r.length)) printRows(`== Talent styles, ${main}, ${payer}`, ['Milestone', 'Eager', 'Balanced', 'Light'], talentTable(byStyle));
    if (payer === 'free' && Object.values(byStyle).some((r) => r.length)) printRows(`== Climb length by talent style, ${main}, free`, ['Style', 'I', 'II', 'III', 'IV', 'V', 'Rank V'], styleLengths(byStyle));
  }
  const trialGems = NOT_SIMMED_TRIALS.map((id) => `${id} ${TRIAL_SETS.find((s) => s.id === id)!.rungs.reduce((a, r) => a + r.gems, 0)}`).join(', ');
  console.log(`\nNot simmed: trials (${trialGems} gems), what enchants, Overdrive and rerolls do (priced only), dungeons themselves, the shop's lean toward unfound items, class change mid-run.`);
}
