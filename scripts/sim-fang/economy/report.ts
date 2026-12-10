// The economy report (npm run sim -- --economy): income per climb and its
// curve; prices from days of income and every price in days by climb; the
// shopping list (time to afford, in list order and alone, against time to
// purchase) and its budget; the user's goals; gear worn at each climb's end,
// first worn against first bought, and drops; the target table for the rest;
// unspent gold; payer gold against the free player's, and the speed spender's
// warnings; days saved per gem; kills and buys per climb; deaths and revives;
// gold and gems by climb (gems carried from climb to climb); and how the
// talent styles and the profiles move the milestones and climb lengths. Milestones are medians, only when half the runs got there, as
// the rest of the sim reads them; gold tables and counts are means per run, so
// their rows add up.

import { DEATH_SETBACK } from '../../../src/game-engine/constants/economy';
import { ITEM_CATALOG } from '../../../src/game-engine/constants/itemCatalog';
import { TRIAL_SETS } from '../../../src/game-engine/constants/trials';
import type { RunResult } from '../runner';
import { daysSets, perDayFromRuns, priceFromDays, sheetPrices } from './effort';
import type { At } from './effort';
import { firstDay, fromJSON, sum } from './ledger';
import type { Currency, Flow, Ledger } from './ledger';
import { LABELS, TARGETS, checkBetween, checkTarget } from './milestones';
import type { GearSource, Hit, MilestoneId } from './milestones';
import { PRICES, prestigePrice, shopPrice, treeGold } from './prices';
import type { PayerKind } from './prices';
import type { TalentStyle } from './shopper';
import { SHOPPING_LIST, affordDays, incomeCurve, listBudget, listDay, listPrice } from './shoppingList';

/** The runs of the free player and the two payers, the tables that set them side by side. */
type Payers = Record<'free' | 'light' | 'heavy', RunResult[]>;
const MILESTONES = Object.keys(LABELS) as MilestoneId[];
/** Climb names: the climb after rank V (no more prestige) is V+. */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'V+'];

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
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
/** A hit as climb·day only, for tables read within a climb. */
const climbCell = (hit: Hit | undefined) => (hit ? `${ROMAN[hit.climb - 1] ?? hit.climb}·${hit.climbDay}` : '—');
const dayCell = (hit: Hit | undefined) => (hit ? `d${hit.day}` : '—');

export const TARGET_HEAD = ['Milestone', 'Free target', 'Payer target', 'Free', '', 'Light', '', 'Heavy', ''];

/** Per milestone: the targets, then the free, light and heavy medians, each with its check. */
export function targetTable(byPayer: Payers): string[][] {
  return (Object.keys(TARGETS) as MilestoneId[]).map((id) => {
    const t = TARGETS[id]!;
    const [free, light, heavy] = (['free', 'light', 'heavy'] as const).map((p) => hitOf(byPayer[p], id));
    const len = (p: keyof Payers, hit: Hit | undefined) => (hit ? climbLength(byPayer[p], hit.climb) : 30);
    return [
      LABELS[id], t.text[0], t.text[1],
      cell(free), t.free ? checkTarget(t.free, free, len('free', free)) : '—',
      cell(light), checkBetween(light?.day, free?.day, heavy?.day),
      cell(heavy), checkTarget(t.payer, heavy, len('heavy', heavy), free?.day),
    ];
  });
}

export const LIST_HEAD = ['Buy', 'List', 'Price', 'In order', 'Alone', 'Bought', 'Light', '', 'Heavy', ''];

const climbDay = (climb: number, day: number | undefined) => (day === undefined ? '—' : `${ROMAN[climb - 1]}·${day}`);

/**
 * Per list buy (replays left out): its list day and sheet price; the free
 * player's afford days, in list order and alone, and the day the sim's player
 * bought it (buys with a milestone only; '' for the rest); then the light and
 * heavy afford days in order, with their checks.
 */
export function listTable(byPayer: Payers): string[][] {
  const curves = [1, 2].map((climb) => incomeCurve(byPayer.free, climb));
  const [free, light, heavy] = (['free', 'light', 'heavy'] as const).map((p) => affordDays(byPayer[p]));
  return SHOPPING_LIST.flatMap((entry, i) => {
    if (entry.replay) return [];
    const [f, l, h] = [free[i].inOrder, light[i].inOrder, heavy[i].inOrder];
    return [[
      entry.label, climbDay(entry.climb, listDay(entry, curves[entry.climb - 1])), String(listPrice(entry)),
      climbDay(entry.climb, f), climbDay(entry.climb, free[i].alone),
      entry.id ? climbCell(hitOf(byPayer.free, entry.id)) : '',
      climbDay(entry.climb, l), checkBetween(l, f, h),
      climbDay(entry.climb, h),
      f === undefined && h !== undefined ? '—' : checkTarget({ ofFree: 0.5 }, h === undefined ? undefined : { day: h, climb: entry.climb, climbDay: h }, 30, f),
    ]];
  });
}

export const BUDGET_HEAD = ['Climb', 'List total', 'Spendable by the end', 'Left over'];

/** Per list climb: the list's total at the sheet's prices against the gold a balanced free player has left after talents by the climb's last day. */
export function budgetTable(free: RunResult[]): string[][] {
  return listBudget(free).map(({ climb, total, spendable }) => [
    ROMAN[climb - 1], String(total), spendable === undefined ? '—' : String(Math.round(spendable)), spendable === undefined ? '—' : String(Math.round(spendable - total)),
  ]);
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
/** Days of income, to a tenth under 10. */
const daysText = (days: number | undefined) => (days === undefined || !Number.isFinite(days) ? '—' : days < 10 ? days.toFixed(1) : String(Math.round(days)));
const pointText = (at: Pick<At, 'climb' | 'day'>) => `${ROMAN[at.climb - 1]}·${at.day}`;

export const DAYS_HEAD = ['Price', 'Meant for', 'Days', 'Gold a day', 'From days', 'Sheet', 'Sheet in days'];

/** Per price target (a ladder's first and last step on rows of their own): its point, days and the gold a day there (per run, starting gold left out), the price those give, and the sheet's, in days; with the `--set` lines that apply them. */
export function priceDaysTable(free: RunResult[]): { rows: string[][]; sets: string[] } {
  const prices = priceFromDays(perDayFromRuns(free));
  const rows: string[][] = [];
  for (const { target, perDay, lastPerDay, price, ladder } of prices) {
    const sheet = sheetPrices(target.priced);
    const point = pointText;
    const ladderOf = target.priced.kind === 'ladder' ? target.priced : undefined;
    rows.push([
      ladderOf ? `${target.label} 1st` : target.label, point(target.at), String(target.at.days),
      perDay === undefined ? '—' : String(Math.round(perDay)), price === undefined ? '—' : String(price),
      String(sheet[0]), daysText(perDay && sheet[0] / perDay),
    ]);
    if (ladderOf && target.last) {
      const n = ladderOf.steps;
      rows.push([
        `${target.label} ${ORDINALS[n - 1]}`, point(target.last), String(target.last.days),
        lastPerDay === undefined ? '—' : String(Math.round(lastPerDay)), ladder ? String(ladder[n - 1]) : '—',
        String(sheet[n - 1]), daysText(lastPerDay && sheet[n - 1] / lastPerDay),
      ]);
    }
  }
  return { rows, sets: daysSets(prices) };
}

/** Per finished climb (I–V): the median gold a day, without the starting gold. */
export function climbGoldPerDay(results: RunResult[]): number[] {
  return finishedClimbs(results).map(({ climb, done, length }) => median(done.map((r) => (sum(ledgerOf(r), { currency: 'gold', flow: 'earn', climb }) - sum(ledgerOf(r), { currency: 'gold', key: 'start', climb })) / length(r))));
}

/** Every price on the sheet, as a name and its gold in climb `climb` (the prestige price is the one that climb pays). */
function sheetRows(): [string, (climb: number) => number][] {
  const u = PRICES.upgrades;
  return [
    ...(['uncommon', 'rare', 'epic', 'relic'] as const).map((r): [string, (c: number) => number] => [`${r[0].toUpperCase()}${r.slice(1)} (shop)`, () => shopPrice(r)]),
    ...PRICES.slots.map((p, i): [string, (c: number) => number] => [`${i + 5}th slot`, () => p]),
    ...(['overdrive', 'reroll', 'enchant'] as const).flatMap((kind) => u[kind].map((p, i): [string, (c: number) => number] => [`${ORDINALS[i]} ${kind === 'overdrive' ? 'Overdrive' : kind}`, () => p])),
    [`All ${u.enchant.length} enchants`, () => u.enchant.reduce((a, b) => a + b, 0)],
    ['Health Potion', () => PRICES.supplies.health],
    ['Prestige (that climb\'s)', (c) => prestigePrice(c - 1)],
  ];
}

/** Per sheet price: its gold, and that as days of the free player's gold a day in each finished climb. */
export function ladderDaysTable(free: RunResult[]): { head: string[]; rows: string[][] } {
  const perDay = climbGoldPerDay(free);
  const head = ['Price', 'Gold', ...perDay.map((g, i) => `${ROMAN[i]} (${Math.round(g)}/d)`)];
  const rows = sheetRows().map(([name, price]) => [name, name.startsWith('Prestige') ? PRICES.prestige.join('/') : String(price(1)), ...perDay.map((g, i) => daysText(price(i + 1) / g))]);
  return { head, rows };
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

/** How many climbs any run began (I–V, V+). */
const climbsBegun = (results: RunResult[]) => Math.min(ROMAN.length, Math.max(0, ...results.map((r) => eco(r).climbStarts.length)));
const runsIn = (results: RunResult[], climb: number) => results.filter((r) => eco(r).climbStarts[climb - 1] !== undefined);

/** Each currency's keys by flow, in report order; keys not listed follow, by name. */
const KEY_ORDER: Record<'gold' | 'gems', Record<Flow, string[]>> = {
  gold: { earn: ['kills', 'purse', 'sell', 'trials', 'start', 'pouch'], spend: ['talents', 'slots', 'shop', 'deal', 'catalog', 'upgrades', 'supplies', 'prestige'], lose: ['death', 'prestige'] },
  gems: { earn: ['start', 'levels', 'trials', 'prestige', 'login', 'bought'], spend: ['revive', 'freeze', 'skin', 'dungeon', 'pouch', 'exp', 'double-exp', 'restock'], lose: [] },
};

/**
 * Gold or gems by climb (I–V, V+ to the run's end): the mean per run of each
 * source and sink, over the runs that began the climb, with each flow's total
 * and what's left (gold: earned less spent and lost, 0 for a finished climb;
 * gems: the climb's net). Means add up, so the rows sum to their totals (give
 * or take rounding).
 */
export function byClimbTable(results: RunResult[], currency: 'gold' | 'gems'): { head: string[]; rows: string[][] } {
  const climbs = Array.from({ length: climbsBegun(results) }, (_, i) => i + 1);
  const at = (f: { flow: Flow; key?: string }, climb: number) => mean(runsIn(results, climb).map((r) => sum(ledgerOf(r), { currency, ...f, climb })));
  const rows: string[][] = [];
  const totals: Partial<Record<Flow, number[]>> = {};
  for (const flow of ['earn', 'spend', 'lose'] as const) {
    const seen = new Set<string>();
    for (const r of results) for (const [row] of eco(r).ledger) {
      const [, , c, f, key] = row.split('|');
      if (c === currency && f === flow) seen.add(key);
    }
    const order = KEY_ORDER[currency][flow];
    const keys = [...order.filter((k) => seen.has(k)), ...[...seen].filter((k) => !order.includes(k)).sort()];
    if (!keys.length) continue;
    for (const key of keys) rows.push([flow, key, ...climbs.map((c) => String(Math.round(at({ flow, key }, c))))]);
    totals[flow] = climbs.map((c) => at({ flow }, c));
    rows.push([flow, 'total', ...totals[flow]!.map((x) => String(Math.round(x)))]);
  }
  const left = climbs.map((_, i) => (totals.earn?.[i] ?? 0) - (totals.spend?.[i] ?? 0) - (totals.lose?.[i] ?? 0));
  rows.push(['', currency === 'gold' ? 'left' : 'net', ...left.map((x) => String(Math.round(x)))]);
  if (currency === 'gems') {
    // Gems held at the climb's start (over the runs that began it), and at its end (over the runs that finished it,
    // so it matches the next climb's start; the last climb's reads the gems held at the run's end).
    const held = (r: RunResult, before: number) => {
      let total = 0;
      for (let c = 1; c < before; c++) total += sum(ledgerOf(r), { currency, flow: 'earn', climb: c }) - sum(ledgerOf(r), { currency, flow: 'spend', climb: c });
      return total;
    };
    const carriedIn = climbs.map((c) => mean(runsIn(results, c).map((r) => held(r, c))));
    const carriedOut = climbs.map((c) => {
      const done = results.filter((r) => eco(r).climbStarts[c] !== undefined);
      return mean((done.length ? done : runsIn(results, c)).map((r) => held(r, c + 1)));
    });
    rows.push(['', 'carried in', ...carriedIn.map((x) => String(Math.round(x)))]);
    rows.push(['', 'carried out', ...carriedOut.map((x) => String(Math.round(x)))]);
  }
  return { head: ['Flow', 'Key', ...climbs.map((c) => ROMAN[c - 1])], rows };
}

const count = (r: RunResult, key: string, climb: number, flow?: Flow) => sum(ledgerOf(r), { currency: 'count' as Currency, key, climb, ...(flow ? { flow } : {}) });
const DROP_RARITIES = ['common', 'uncommon', 'rare', 'epic'] as const;

export const DROP_HEAD = ['Climb', 'Kills', 'Common', 'Uncommon', 'Rare', 'Epic', 'Worn at once'];

/** Per climb begun: the mean kills and drops by rarity per run, and the share of drops worn the moment they dropped. */
export function dropTable(results: RunResult[]): string[][] {
  return Array.from({ length: climbsBegun(results) }, (_, i) => i + 1).map((climb) => {
    const runs = runsIn(results, climb);
    const drops = DROP_RARITIES.map((rarity) => mean(runs.map((r) => count(r, `drops-${rarity}`, climb))));
    const all = drops.reduce((a, b) => a + b, 0);
    const worn = mean(runs.map((r) => count(r, 'drops-worn', climb)));
    return [ROMAN[climb - 1], mean(runs.map((r) => count(r, 'kills', climb))).toFixed(1), ...drops.map((d) => d.toFixed(1)), all ? pct(worn / all) : '—'];
  });
}

export const GEAR_HEAD = ['Climb', 'Worn', 'Uncommon', 'Rare', 'Epic', 'Relic', '2+ epics', '3–5 rares', 'From drops', 'Bought'];

/** Per climb: the gear worn at its end (the last climb at the run's end), mean per run; the share of runs with 2+ epics and with 3–5 rares; and the share of worn items that dropped and that were bought. */
export function gearTable(results: RunResult[]): string[][] {
  const climbs = Math.max(0, ...results.map((r) => eco(r).climbGear.length));
  return Array.from({ length: climbs }, (_, i) => i).map((i) => {
    const gears = results.map((r) => eco(r).climbGear[i]).filter((g): g is string[] => g !== undefined).map((g) => g.map((w) => w.split('|') as [string, GearSource]));
    const of = (gear: [string, GearSource][], rarity: string) => gear.filter(([r]) => r === rarity).length;
    const items = gears.flat();
    const share = (from: GearSource[]) => (items.length ? pct(items.filter(([, f]) => from.includes(f)).length / items.length) : '—');
    return [
      ROMAN[i], mean(gears.map((g) => g.length)).toFixed(1),
      ...['uncommon', 'rare', 'epic', 'relic'].map((rarity) => mean(gears.map((g) => of(g, rarity))).toFixed(1)),
      pct(mean(gears.map((g) => (of(g, 'epic') >= 2 ? 1 : 0)))), pct(mean(gears.map((g) => (of(g, 'rare') >= 3 && of(g, 'rare') <= 5 ? 1 : 0)))),
      share(['drop']), share(['shop', 'deal', 'catalog']),
    ];
  });
}

export const SOURCE_HEAD = ['Climb', ...['Free', 'Light', 'Heavy'].flatMap((payer) => [`${payer}: drops`, 'shop', 'deals', 'catalog'])];

/** Per climb and payer: the share of the gear worn at the climb's end (the last climb at the run's end) that dropped, came from the weekly stock at full price, came from it as a deal and came from the catalog; the rest is starting gear. */
export function sourceTable(byPayer: Payers): string[][] {
  const climbs = Math.max(0, ...Object.values(byPayer).flat().map((r) => eco(r).climbGear.length));
  return Array.from({ length: climbs }, (_, i) => [ROMAN[i], ...(['free', 'light', 'heavy'] as const).flatMap((payer) => {
    const items = byPayer[payer].flatMap((r) => eco(r).climbGear[i] ?? []).map((worn) => worn.split('|')[1]);
    return (['drop', 'shop', 'deal', 'catalog'] as const).map((from) => (items.length ? pct(items.filter((f) => f === from).length / items.length) : '—'));
  })]);
}

export const WORN_HEAD = ['Rarity', 'First worn', 'From drop', 'Shop', 'Deal', 'Catalog', 'First bought'];

/** Per rarity (rare, epic, relic, each "or better"): the median first worn day, where that item came from (share of the runs that wore one), and the median first bought day. */
export function firstWornTable(results: RunResult[]): string[][] {
  const pairs: [string, MilestoneId, MilestoneId][] = [['Rare+', 'worn-rare', 'first-rare'], ['Epic+', 'worn-epic', 'first-epic'], ['Relic', 'worn-relic', 'first-relic']];
  return pairs.map(([name, worn, bought]) => {
    const hits = results.map((r) => eco(r).hits[worn]).filter((h): h is Hit => h !== undefined);
    const from = (source: GearSource) => (hits.length ? pct(hits.filter((h) => h.from === source).length / hits.length) : '—');
    return [name, cell(hitOf(results, worn)), from('drop'), from('shop'), from('deal'), from('catalog'), cell(hitOf(results, bought))];
  });
}

export const CATALOG_HEAD = ['Payer', 'Found, end of I', 'II', 'III', 'IV', 'V', `All ${ITEM_CATALOG.filter((item) => item.rarity !== 'relic').length} non-relics`, `All ${ITEM_CATALOG.length}`, 'Relics by the end'];

/** Per payer: the items found (the catalog's size) by each climb's end, mean over the runs that finished it; when a run first held every non-relic and every item (median, with the share of runs that got there); and the relics found by the run's end (mean). */
export function catalogTable(byPayer: Payers): string[][] {
  return (['free', 'light', 'heavy'] as const).filter((payer) => byPayer[payer].length).map((payer) => {
    const runs = byPayer[payer];
    const sizes = [1, 2, 3, 4, 5].map((climb) => {
      const done = runs.filter((r) => eco(r).climbStarts[climb] !== undefined);
      return done.length ? mean(done.map((r) => eco(r).catalogSizes[climb - 1])).toFixed(0) : '—';
    });
    const all = (id: MilestoneId) => `${cell(hitOf(runs, id))} (${pct(mean(runs.map((r) => (eco(r).hits[id] ? 1 : 0))))})`;
    return [payer, ...sizes, all('catalog-gear'), all('catalog-full'), mean(runs.map((r) => eco(r).relicsFound ?? 0)).toFixed(1)];
  });
}

export const GOALS_HEAD = ['Goal', 'Aim', 'I', 'II', 'III', 'IV', 'V'];

/**
 * The user's goals (2026-12-02), per finished climb, means per run: slots
 * bought (with the share of runs that bought all 4), epics and rares worn at
 * the end (with the share of runs on the goal), the tree's share bought by the
 * climb's end against the pace that fills it by rank V (the share of the gold
 * through rank V earned by then), potions drunk and missed for want of gold,
 * upgrades bought, and the days spent saving for the prestige price.
 */
export function goalsTable(results: RunResult[]): string[][] {
  const climbs = finishedClimbs(results);
  const full = treeGold();
  const rankV = results.filter((r) => eco(r).climbStarts[5] !== undefined);
  const earnedTo = (r: RunResult, climb: number) => sum(ledgerOf(r), { currency: 'gold', flow: 'earn', toDay: eco(r).climbStarts[climb] - 1 });
  const row = (goal: string, aim: string, value: (c: (typeof climbs)[number]) => string) => [goal, aim, ...climbs.map(value)];
  const gearOf = (r: RunResult, climb: number, rarity: string) => (eco(r).climbGear[climb - 1] ?? []).filter((w) => w.startsWith(`${rarity}|`)).length;
  const meanAnd = (xs: number[], ok: (x: number) => boolean) => `${mean(xs).toFixed(1)} (${pct(mean(xs.map((x) => (ok(x) ? 1 : 0))))})`;
  return [
    row('Slots bought', '4 by end of II', ({ climb, done }) => meanAnd(done.map((r) => count(r, 'slots', climb)), (x) => x >= 4)),
    row('Epics worn at the end', '2 by end of I', ({ climb, done }) => meanAnd(done.map((r) => gearOf(r, climb, 'epic')), (x) => x >= 2)),
    row('Rares worn at the end', '3–5 by end of I', ({ climb, done }) => meanAnd(done.map((r) => gearOf(r, climb, 'rare')), (x) => x >= 3 && x <= 5)),
    row('Tree bought (pace)', 'full by end of V', ({ climb, done }) => {
      const tree = mean(done.map((r) => sum(ledgerOf(r), { currency: 'gold', key: 'talents', toDay: eco(r).climbStarts[climb] - 1 }))) / full;
      const pace = rankV.length ? mean(rankV.map((r) => earnedTo(r, climb) / earnedTo(r, 5))) : undefined;
      return `${pct(tree)} (${pace === undefined ? '—' : pct(pace)})`;
    }),
    row('Potions drunk / missed', 'a few, none missed', ({ climb, done }) => `${mean(done.map((r) => count(r, 'potions', climb))).toFixed(1)} / ${mean(done.map((r) => count(r, 'potions-missed', climb))).toFixed(1)}`),
    row('Overdrive bought', '1–2', ({ climb, done }) => mean(done.map((r) => count(r, 'overdrive', climb))).toFixed(1)),
    row('Rerolls bought', '1–3', ({ climb, done }) => mean(done.map((r) => count(r, 'reroll', climb))).toFixed(1)),
    row('Enchants bought (most)', 'few; all 8 very late', ({ climb, done }) => {
      const n = done.map((r) => count(r, 'enchant', climb));
      return `${mean(n).toFixed(1)} (${Math.max(...n)})`;
    }),
    row('Days saving to prestige', 'a little longer', ({ climb, done }) => String(median(done.map((r) => eco(r).prestigeWaits[climb - 1] ?? 0)))),
  ];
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

export const UNSPENT_HEAD = ['Climb', 'Held at ⅔', 'Prestige price', 'Wiped at prestige', 'Wiped share'];

/** Per finished climb: gold held on the climb day at ⅔ of its length, the prestige price paid, gold wiped at prestige, and that as a share of the climb's gold earned. */
export function unspentTable(results: RunResult[]): string[][] {
  return finishedClimbs(results).map(({ climb, done, start, length }) => {
    const held = (r: RunResult) => {
      const toDay = start(r) + Math.round((2 / 3) * length(r)) - 1;
      const l = ledgerOf(r);
      return sum(l, { currency: 'gold', flow: 'earn', climb, toDay }) - sum(l, { currency: 'gold', flow: 'spend', climb, toDay }) - sum(l, { currency: 'gold', flow: 'lose', climb, toDay });
    };
    const lost = (r: RunResult) => sum(ledgerOf(r), { currency: 'gold', flow: 'lose', key: 'prestige', climb });
    const paid = (r: RunResult) => sum(ledgerOf(r), { currency: 'gold', flow: 'spend', key: 'prestige', climb });
    const earned = (r: RunResult) => sum(ledgerOf(r), { currency: 'gold', flow: 'earn', climb });
    return [ROMAN[climb - 1], String(Math.round(median(done.map(held)))), String(Math.round(median(done.map(paid)))), String(Math.round(median(done.map(lost)))), pct(median(done.map((r) => lost(r) / (earned(r) || 1))))];
  });
}

/** A heavy payer's climb gold against the free player's (§10): about `target` times, and a warning over `warn` (40% of it from pouches). */
export const PAYER_GOLD = { target: 1.5, warn: 1.67 };
export const GOLD_HEAD = ['Climb', 'Free gold', 'Light play', 'pouch', '×', 'Heavy play', 'pouch', '×', 'Check'];

/** The median climb gold earned of the runs that finished climb `climb`: all of it, or from play (every source but pouches) or pouches only; undefined when none finished it. */
function climbGold(results: RunResult[], climb: number, part?: 'play' | 'pouch'): number | undefined {
  const done = results.filter((r) => eco(r).climbStarts[climb] !== undefined);
  const f = part === 'pouch' ? { key: 'pouch' } : part === 'play' ? { notKeys: ['pouch'] } : {};
  return done.length ? median(done.map((r) => sum(ledgerOf(r), { currency: 'gold', flow: 'earn', climb, ...f }))) : undefined;
}

const num = (x: number | undefined, digits = 0) => (x === undefined ? '—' : x.toFixed(digits));

/** Per finished climb: the free player's climb gold, each payer's from play and from pouches, and the payer's all over the free player's; Check reads the heavy payer against PAYER_GOLD ('on' from 90% of the target). */
export function goldRatioTable(free: RunResult[], light: RunResult[], heavy: RunResult[]): string[][] {
  return finishedClimbs([...free, ...light, ...heavy]).map(({ climb }) => {
    const base = climbGold(free, climb);
    const ratio = (results: RunResult[]) => {
      const all = climbGold(results, climb);
      return base && all !== undefined ? all / base : undefined;
    };
    const payer = (results: RunResult[]) => [num(climbGold(results, climb, 'play')), num(climbGold(results, climb, 'pouch')), num(ratio(results), 2)];
    const h = ratio(heavy);
    const check = h === undefined ? '—' : h > PAYER_GOLD.warn ? 'warn' : h >= 0.9 * PAYER_GOLD.target ? 'on' : 'under';
    return [ROMAN[climb - 1], num(base), ...payer(light), ...payer(heavy), check];
  });
}

/** The speed spender's warnings (§9): climb I's gold over `climbIGold` times the free player's, or a climb under `shorter` times as long. */
export const SPEED_WARN = { climbIGold: 1.15, shorter: 0.9 };
export const SPEED_SPENDER_HEAD = ['Climb', 'Free gold', 'Speed gold', '×', 'Free days', 'Speed days', 'Check'];

/** The median length of climb `climb` among the runs that finished it; undefined when none did. */
function finishedLength(results: RunResult[], climb: number): number | undefined {
  const done = results.filter((r) => eco(r).climbStarts[climb] !== undefined);
  return done.length ? median(done.map((r) => eco(r).climbStarts[climb] - eco(r).climbStarts[climb - 1])) : undefined;
}

/** Per finished climb: the free player's and the speed spender's climb gold, the ratio, and each one's climb length; Check warns per SPEED_WARN. */
export function speedTable(free: RunResult[], speed: RunResult[]): string[][] {
  return finishedClimbs([...free, ...speed]).map(({ climb }) => {
    const [base, fast] = [climbGold(free, climb), climbGold(speed, climb)];
    const ratio = base && fast !== undefined ? fast / base : undefined;
    const [days, fastDays] = [finishedLength(free, climb), finishedLength(speed, climb)];
    const warn = (climb === 1 && ratio !== undefined && ratio > SPEED_WARN.climbIGold) || (days !== undefined && fastDays !== undefined && fastDays < SPEED_WARN.shorter * days);
    return [ROMAN[climb - 1], num(base), num(fast), num(ratio, 2), num(days), num(fastDays), ratio === undefined || fastDays === undefined ? '—' : warn ? 'warn' : 'ok'];
  });
}

export const DEATH_HEAD = ['Climb', 'Deaths', 'Revives', 'Levels kept', 'Gold kept'];

/** Per climb begun, means per run over the runs that began it: deaths, revives, and what the revives kept (levels and gold a death would have taken). */
export function deathTable(results: RunResult[]): string[][] {
  return Array.from({ length: climbsBegun(results) }, (_, i) => i + 1).map((climb) => {
    const runs = runsIn(results, climb);
    const of = (key: string) => mean(runs.map((r) => count(r, key, climb)));
    return [ROMAN[climb - 1], of('deaths').toFixed(1), of('revives').toFixed(1), (of('revives') * DEATH_SETBACK.levels).toFixed(1), String(Math.round(of('revive-gold')))];
  });
}

export const CLIMB_HEAD = ['Climb', 'Days', 'Kills a day', 'Gold a kill', 'Kills d1–3', '5th slot', 'Buys a week', 'Shop share'];

/** Per finished climb: its length, kills a day, gold a kill, kills on days 1–3, the climb day of its first slot buy, buys a week, and the weekly stock's share of item buys (deals in). */
export function climbTable(results: RunResult[]): string[][] {
  return finishedClimbs(results).map(({ climb, done, start, length }) => {
    const count = (r: RunResult, key: string, toDay?: number) => sum(ledgerOf(r), { currency: 'count', key, climb, toDay });
    const kills = (r: RunResult) => count(r, 'kills');
    const slotDays = done.map((r) => firstDay(ledgerOf(r), { currency: 'count', key: 'slots', climb })).map((d, i) => (d === undefined ? undefined : d - start(done[i]) + 1));
    const slotGot = slotDays.filter((d): d is number => d !== undefined);
    const buys = (r: RunResult) => ['shop', 'deal', 'catalog', 'slots', 'upgrades'].reduce((a, k) => a + count(r, k), 0);
    const weekly = (r: RunResult) => count(r, 'shop') + count(r, 'deal');
    const withItems = done.filter((r) => weekly(r) + count(r, 'catalog') > 0);
    return [
      ROMAN[climb - 1],
      String(median(done.map(length))),
      median(done.map((r) => kills(r) / length(r))).toFixed(1),
      String(Math.round(median(done.map((r) => sum(ledgerOf(r), { currency: 'gold', key: 'kills', climb }) / (kills(r) || 1))))),
      String(median(done.map((r) => count(r, 'kills', start(r) + 2)))),
      slotGot.length * 2 >= done.length && slotGot.length ? String(median(slotGot)) : '—',
      median(done.map((r) => buys(r) / (length(r) / 7))).toFixed(1),
      withItems.length ? pct(median(withItems.map((r) => weekly(r) / (weekly(r) + count(r, 'catalog'))))) : '—',
    ];
  });
}

/** Per talent style or profile played: the median length of climbs I–V and the day rank V lands, '—' when under half the runs got there. */
export function styleLengths(byStyle: Record<string, RunResult[]>): string[][] {
  return Object.entries(byStyle).filter(([, results]) => results.length).map(([style, results]) => {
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
  const byPayer = { free: pick(main, 'free'), speed: pick(main, 'speed'), light: pick(main, 'light'), heavy: pick(main, 'heavy') };
  const free = byPayer.free;
  if (free.length) {
    printRows(`== Income per climb (${main}, free)`, INCOME_HEAD, incomeTable(free));
    printRows(`== Income curve (${main}, free; gold by climb day, death losses off)`, ['Climb', ...CURVE_DAYS.map((d) => `d${d}`)], curveTable(free));
    const { rows, sets } = priceDaysTable(free);
    printRows('== Prices from days of income (free; gold a day = the week around the day, starting gold left out)', DAYS_HEAD, rows);
    console.log(`To apply: ${sets.map((s) => `--set '${s}'`).join(' ')}`);
    const ladder = ladderDaysTable(free);
    printRows('== Every price in days of income, by climb (free, the climb\'s gold a day)', ladder.head, ladder.rows);
    printRows('== Shopping list (time to afford, in list order and alone, vs bought; spendable = earned less deaths and talents)', LIST_HEAD, listTable(byPayer));
    printRows('== Shopping list budget (free)', BUDGET_HEAD, budgetTable(free));
    printRows(`== Goals (${main}, free, balanced; means per run, share of runs on the goal in brackets)`, GOALS_HEAD, goalsTable(free));
    printRows(`== Gear worn at each climb's end (${main}, free)`, GEAR_HEAD, gearTable(free));
    printRows(`== First worn (any source) vs first bought (${main}, free)`, WORN_HEAD, firstWornTable(free));
    printRows(`== Drops per climb (${main}, free, mean per run)`, DROP_HEAD, dropTable(free));
  }
  printRows(`== Targets (${main}, balanced talents)`, TARGET_HEAD, targetTable(byPayer));
  printRows(`== Catalog (${main}, balanced talents; items found)`, CATALOG_HEAD, catalogTable(byPayer));
  printRows(`== Where the gear worn at each climb's end came from (${main}, balanced talents)`, SOURCE_HEAD, sourceTable(byPayer));
  if (free.length) printRows(`== Unspent gold (${main}, free)`, UNSPENT_HEAD, unspentTable(free));
  if (free.length && (byPayer.light.length || byPayer.heavy.length)) printRows(`== Payer gold vs free (target ${PAYER_GOLD.target}×, warning ${PAYER_GOLD.warn}×)`, GOLD_HEAD, goldRatioTable(free, byPayer.light, byPayer.heavy));
  if (free.length && byPayer.speed.length) printRows(`== Speed spender vs free (warnings: climb I gold over ${SPEED_WARN.climbIGold}×, a climb under ${SPEED_WARN.shorter}× as long)`, SPEED_SPENDER_HEAD, speedTable(free, byPayer.speed));
  for (const payer of ['free', 'heavy'] as const) {
    if (byPayer[payer].length) printRows(`== Deaths and revives (${main}, ${payer}, mean per run)`, DEATH_HEAD, deathTable(byPayer[payer]));
  }
  for (const payer of ['light', 'heavy'] as const) {
    if (free.length && byPayer[payer].length) printRows(`== Days saved, ${payer} payer vs free`, SPEED_HEAD, speedUp(free, byPayer[payer]));
  }
  for (const payer of ['free', 'heavy'] as const) {
    if (byPayer[payer].length) printRows(`== Climbs (${main}, ${payer})`, CLIMB_HEAD, climbTable(byPayer[payer]));
  }
  for (const payer of ['free', 'speed', 'heavy'] as const) {
    for (const currency of ['gold', 'gems'] as const) {
      if (!byPayer[payer].length || (payer === 'speed' && currency === 'gold')) continue;
      const { head, rows } = byClimbTable(byPayer[payer], currency);
      printRows(`== ${currency === 'gold' ? 'Gold' : 'Gems'} by climb (${main}, ${payer}, mean per run)`, head, rows);
    }
  }
  for (const player of players.filter((p) => p !== main)) {
    const free = pick(player, 'free');
    if (!free.length) continue;
    const off = targetTable({ free, light: free, heavy: free }).filter((r) => r[4] !== 'hit' && r[4] !== '—').map((r) => `${r[0]} ${r[4]} ${r[3]}`);
    console.log(`\n${player}, free: ${off.length ? off.join('; ') : 'every target hit'}`);
  }
  for (const payer of ['free', 'heavy'] as const) {
    const byStyle = { eager: pick(main, payer, 'eager'), balanced: pick(main, payer, 'balanced'), light: pick(main, payer, 'light') };
    if (Object.values(byStyle).every((r) => r.length)) printRows(`== Talent styles, ${main}, ${payer}`, ['Milestone', 'Eager', 'Balanced', 'Light'], talentTable(byStyle));
    if (payer === 'free' && Object.values(byStyle).some((r) => r.length)) printRows(`== Climb length by talent style, ${main}, free`, ['Style', 'I', 'II', 'III', 'IV', 'V', 'Rank V'], styleLengths(byStyle));
  }
  printRows(`== Climb lengths and rank V by profile (${main}, balanced talents)`, ['Profile', 'I', 'II', 'III', 'IV', 'V', 'Rank V'], styleLengths(byPayer));
  const trialGems = NOT_SIMMED_TRIALS.map((id) => `${id} ${TRIAL_SETS.find((s) => s.id === id)!.rungs.reduce((a, r) => a + r.gems, 0)}`).join(', ');
  console.log(`\nNot simmed: trials (${trialGems} gems), what enchants, Overdrive and rerolls do (priced only), dungeons themselves (and a dungeon's free arena skin), the shop's lean toward unfound items, class change mid-run, a missed login day (the sim's player opens the app daily).`);
}
