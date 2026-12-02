import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import type { Ledger } from './ledger';
import type { Hit, MilestoneId } from './milestones';
import { PRICES } from './prices';
import { incomeTable, listPriceTable, listTable, medianHit, purchaseGap, speedUp, targetTable } from './report';
import { SHOPPING_LIST } from './shoppingList';

const at = (day: number): Hit => ({ day, climb: 1, climbDay: day });

function run(hits: Partial<Record<MilestoneId, Hit>>, fill?: (l: Ledger) => void, climbStarts = [1, 31]): RunResult {
  const ledger = createLedger();
  fill?.(ledger);
  return { economy: { hits, ledger: toJSON(ledger), climbStarts, catalogSizes: [5, 9] } } as RunResult;
}

describe('medianHit', () => {
  it('needs half the runs to get there', () => {
    expect(medianHit([at(5), undefined, undefined])).toBeUndefined();
    expect(medianHit([at(5), at(7), undefined])?.day).toBe(7);
  });
});

describe('targetTable', () => {
  it('marks a milestone no run reached, and one on time', () => {
    const runs = [run({ 'first-skin': at(60) })];
    const rows = targetTable({ free: runs, light: runs, heavy: runs });
    const skin = rows.find((r) => r[0] === 'First hero skin')!;
    expect(skin).toContain('d60 (I·60)');
    expect(skin[4]).toBe('hit');
    const dungeon = rows.find((r) => r[0] === 'First gem dungeon')!;
    expect(dungeon[3]).toBe('—');
    expect(dungeon[4]).toBe('missed');
  });
});

describe('climb labels', () => {
  it('reads the climb after rank V as V+', () => {
    const runs = [run({ 'tree-full': { day: 283, climb: 6, climbDay: 36 } })];
    const row = targetTable({ free: runs, light: runs, heavy: runs }).find((r) => r[0] === 'Tree full')!;
    expect(row[3]).toBe('d283 (V+·36)');
  });
});

describe('speedUp', () => {
  it('reads days saved per 100 gems', () => {
    const free = [run({ 'first-epic': at(10) })];
    const payer = [run({ 'first-epic': at(5) }, (l) => log(l, 3, 1, 'gems', 'spend', 'pouch', 50))];
    const epic = speedUp(free, payer).find((r) => r[0] === 'First epic')!;
    expect(epic.slice(1)).toEqual(['d10', 'd5', '5', '10.0']);
  });
});

describe('incomeTable', () => {
  it('reads each finished climb\'s length, gold, gold a day and gems', () => {
    const runs = [run({}, (l) => {
      for (let day = 1; day <= 30; day++) log(l, day, 1, 'gold', 'earn', 'kills', 100);
      log(l, 1, 1, 'gems', 'earn', 'start', 30);
    })];
    expect(incomeTable(runs)[0]).toEqual(['I', '30', '3000', '100', '30']);
  });
});

describe('the shopping list', () => {
  // Task 4's round-trip sheet: at 150 gold a day, every afford day lands on its list day.
  const saved = structuredClone(PRICES);
  beforeEach(() => {
    Object.assign(PRICES, {
      shopShare: 0.5,
      talentShare: { balanced: 1 / 3, light: 0.1 },
      items: { ...PRICES.items, uncommon: 400, rare: 400, epic: 1800, relic: 6000 },
      slots: [200, 400, 600, 2500],
    });
  });
  afterEach(() => {
    Object.assign(PRICES, structuredClone(saved));
  });

  /** Kill gold every day 1–74: climb I through day 30, climb II after. */
  const fill = (perDay: number) => (l: Ledger) => {
    for (let day = 1; day <= 74; day++) log(l, day, day <= 30 ? 1 : 2, 'gold', 'earn', 'kills', perDay);
  };
  const STARTS = [1, 31, 75];

  it('sets time to purchase beside time to afford', () => {
    const free = [run({ 'first-rare': at(9), 'first-epic': { day: 40, climb: 2, climbDay: 10 } }, fill(150), STARTS)];
    const heavy = [run({ 'slot-8': at(20) }, fill(300), STARTS)];
    const rows = listTable({ free, light: free, heavy });
    const rare = rows.find((r) => r[0] === 'First rare')!;
    expect(rare.slice(1, 7)).toEqual(['I·6', '200', 'I·6', 'd9 (I·9)', '3', '1.5']);
    expect(rare[9]).toBe('I·3');
    expect(rare[10]).toBe('hit');
    expect(rows.find((r) => r[0] === 'First epic')!.slice(5, 7)).toEqual(['climb later', '—']);
    expect(rows.find((r) => r[0] === '7th slot')!.slice(4, 7)).toEqual(['—', '—', '—']);
  });

  it('reads a climb II buy made in climb I as a climb sooner', () => {
    expect(purchaseGap(SHOPPING_LIST.find((e) => e.id === 'slot-8' && !e.replay)!, 25, at(20))).toEqual({ late: 'climb sooner', ratio: '—' });
  });

  it('shows a buy made before its afford day as negative days late', () => {
    expect(purchaseGap(SHOPPING_LIST.find((e) => e.id === 'first-epic')!, 15, at(12))).toEqual({ late: '-3', ratio: '0.8' });
  });

  it('prints the prices from the list and the --set line', () => {
    const { rows, sets } = listPriceTable([run({}, fill(150), STARTS)]);
    expect(rows.find((r) => r[0] === 'First epic')!.slice(1, 4)).toEqual(['I·15', '1500', '900']);
    expect(sets).toContain('PRICES.items.epic=1800');
  });
});
