// The economy report (npm run sim -- --economy): the target table, the prices
// that would land on target, days saved per gem, the ledger per climb, and how
// the talent styles move the milestones. Medians only when half the runs got
// there, as the rest of the sim reads them.

import { TRIAL_SETS } from '../../../src/game-engine/constants/trials';
import type { RunResult } from '../runner';
import { fromJSON, sum } from './ledger';
import type { Ledger } from './ledger';
import { TARGETS, checkBetween, checkTarget } from './milestones';
import type { Hit, MilestoneId } from './milestones';
import { PRICES, shopPrice } from './prices';
import type { PayerKind } from './prices';
import type { TalentStyle } from './shopper';

const MILESTONES = Object.keys(TARGETS) as MilestoneId[];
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
  return MILESTONES.map((id) => {
    const t = TARGETS[id];
    const [free, light, heavy] = (['free', 'light', 'heavy'] as const).map((p) => hitOf(byPayer[p], id));
    const len = (p: PayerKind, hit: Hit | undefined) => (hit ? climbLength(byPayer[p], hit.climb) : 30);
    return [
      t.label, t.text[0], t.text[1],
      cell(free), checkTarget(t.free, free, len('free', free)),
      cell(light), checkBetween(light?.day, free?.day, heavy?.day),
      cell(heavy), checkTarget(t.payer, heavy, len('heavy', heavy), free?.day),
    ];
  });
}

/** The gold milestones with a day target, the ledger key their buys go under, and the sheet price they compare with. */
const GOLD_TARGETS: { id: MilestoneId; key: string; sheet: () => number; note: string }[] = [
  { id: 'first-rare', key: 'shop', sheet: () => shopPrice('rare'), note: 'all shop buys by then' },
  { id: 'first-epic', key: 'shop', sheet: () => shopPrice('epic'), note: 'all shop buys by then' },
  { id: 'slot-6', key: 'slots', sheet: () => PRICES.slots[0] + PRICES.slots[1], note: 'slots 5–6 together' },
  { id: 'slot-8', key: 'slots', sheet: () => PRICES.slots.reduce((a, b) => a + b, 0), note: 'slots 5–8 together' },
];

export const FIT_HEAD = ['Milestone', 'Target day', 'Fits', 'Sheet', 'Compares'];

/** Per gold milestone: the median gold earned by the target's middle day, less what went to other sinks and what was lost. The price that would land on target. */
export function fitPrices(free: RunResult[]): string[][] {
  return GOLD_TARGETS.map(({ id, key, sheet, note }) => {
    const target = TARGETS[id].free as { days: [number, number] };
    const day = Math.round((target.days[0] + target.days[1]) / 2);
    const fits = median(free.map((r) => {
      const l = ledgerOf(r);
      return sum(l, { currency: 'gold', flow: 'earn', toDay: day })
        - sum(l, { currency: 'gold', flow: 'spend', toDay: day, notKeys: [key] })
        - sum(l, { currency: 'gold', flow: 'lose', toDay: day });
    }));
    return [TARGETS[id].label, `d${day}`, String(Math.round(fits)), String(sheet()), note];
  });
}

export const SPEED_HEAD = ['Milestone', 'Free', 'Payer', 'Days saved', 'Per 100 gems'];

/** Per milestone: the free and payer medians, days saved, and days saved per 100 gems the payer had spent by then. */
export function speedUp(free: RunResult[], payer: RunResult[]): string[][] {
  return MILESTONES.map((id) => {
    const f = hitOf(free, id);
    const p = hitOf(payer, id);
    if (!f || !p) return [TARGETS[id].label, dayCell(f), dayCell(p), '—', '—'];
    const saved = f.day - p.day;
    const gems = median(payer.map((r) => sum(ledgerOf(r), { currency: 'gems', flow: 'spend', toDay: p.day })));
    return [TARGETS[id].label, dayCell(f), dayCell(p), String(saved), gems > 0 ? ((saved / gems) * 100).toFixed(1) : '—'];
  });
}

/** The median of each source and sink in climb `climb`, gold first; lost gold on its own rows. */
export function ledgerTable(results: RunResult[], climb: number): string[][] {
  const rows = new Set<string>();
  for (const r of results) for (const [row] of eco(r).ledger) {
    const [, c, currency, flow, key] = row.split('|');
    if (Number(c) === climb) rows.add(`${currency}|${flow}|${key}`);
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

/** Per milestone: the median day for each talent style. */
export function talentTable(byStyle: Record<TalentStyle, RunResult[]>): string[][] {
  return MILESTONES.map((id) => [TARGETS[id].label, ...(['eager', 'balanced', 'light'] as const).map((s) => dayCell(hitOf(byStyle[s], id)))]);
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
  printRows(`== Targets (${main}, balanced talents)`, TARGET_HEAD, targetTable(byPayer));
  if (byPayer.free.length) printRows('== Prices that would land on target (free player)', FIT_HEAD, fitPrices(byPayer.free));
  for (const payer of ['light', 'heavy'] as const) {
    if (byPayer.free.length && byPayer[payer].length) printRows(`== Days saved, ${payer} payer vs free`, SPEED_HEAD, speedUp(byPayer.free, byPayer[payer]));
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
  }
  const trialGems = NOT_SIMMED_TRIALS.map((id) => `${id} ${TRIAL_SETS.find((s) => s.id === id)!.rungs.reduce((a, r) => a + r.gems, 0)}`).join(', ');
  console.log(`\nNot simmed: trials (${trialGems} gems), what enchants, Overdrive and rerolls do (priced only), dungeons themselves, the shop's lean toward unfound items.`);
}
