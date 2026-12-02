import { describe, expect, it } from 'vitest';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import type { Ledger } from './ledger';
import type { Hit, MilestoneId } from './milestones';
import { fitPrices, incomeTable, medianHit, speedUp, targetTable } from './report';

const at = (day: number): Hit => ({ day, climb: 1, climbDay: day });

function run(hits: Partial<Record<MilestoneId, Hit>>, fill?: (l: Ledger) => void): RunResult {
  const ledger = createLedger();
  fill?.(ledger);
  return { economy: { hits, ledger: toJSON(ledger), climbStarts: [1, 31], catalogSizes: [5, 9] } } as RunResult;
}

describe('medianHit', () => {
  it('needs half the runs to get there', () => {
    expect(medianHit([at(5), undefined, undefined])).toBeUndefined();
    expect(medianHit([at(5), at(7), undefined])?.day).toBe(7);
  });
});

describe('targetTable', () => {
  it('marks a milestone no run reached, and one on time', () => {
    const runs = [run({ 'first-epic': at(10) })];
    const rows = targetTable({ free: runs, light: runs, heavy: runs });
    const epic = rows.find((r) => r[0] === 'First epic from the shop')!;
    expect(epic).toContain('d10 (I·10)');
    expect(epic[4]).toBe('hit');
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

describe('fitPrices', () => {
  it('reads the gold in hand on the target day, less what went elsewhere', () => {
    const runs = [run({}, (l) => {
      for (let day = 1; day <= 30; day++) log(l, day, 1, 'gold', 'earn', 'kills', 100);
      log(l, 4, 1, 'gold', 'spend', 'slots', 200);
    })];
    const epic = fitPrices(runs).find((r) => r[0] === 'First epic from the shop')!;
    expect(epic[1]).toBe('d10');
    expect(epic[2]).toBe('800');
  });
});

describe('speedUp', () => {
  it('reads days saved per 100 gems', () => {
    const free = [run({ 'first-epic': at(10) })];
    const payer = [run({ 'first-epic': at(5) }, (l) => log(l, 3, 1, 'gems', 'spend', 'pouch', 50))];
    const epic = speedUp(free, payer).find((r) => r[0] === 'First epic from the shop')!;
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
