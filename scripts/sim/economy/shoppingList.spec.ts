import { describe, expect, it } from 'vitest';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import type { Ledger } from './ledger';
import { PRICES } from './prices';
import { SHOPPING_LIST, affordDays, affordOn, incomeCurve, listBudget, listDay, listPrice, runCurve, spendableCurves } from './shoppingList';
import type { Curve } from './shoppingList';

const line = (perDay: number, days: number): Curve => [undefined, ...Array.from({ length: days }, (_, i) => perDay * (i + 1))];

function run(climbStarts: number[], fill: (l: Ledger) => void): RunResult {
  const ledger = createLedger();
  fill(ledger);
  return { economy: { hits: {}, ledger: toJSON(ledger), climbStarts, catalogSizes: [] } } as unknown as RunResult;
}

const kills = (l: Ledger, days: number) => {
  for (let day = 1; day <= days; day++) log(l, day, 1, 'gold', 'earn', 'kills', 100);
};

const index = (label: string, climb = 1) => SHOPPING_LIST.findIndex((e) => e.label === label && e.climb === climb);

describe('the shopping list', () => {
  it('re-buys climb I\'s buys in climb II and ends each climb with the prestige', () => {
    const one = SHOPPING_LIST.filter((e) => e.climb === 1 && e.buy.kind !== 'prestige');
    const replays = SHOPPING_LIST.filter((e) => e.replay);
    expect(replays.map((e) => e.label)).toEqual(one.map((e) => e.label));
    for (const climb of [1, 2]) expect(SHOPPING_LIST.filter((e) => e.climb === climb).at(-1)!.buy.kind).toBe('prestige');
  });

  it('prices each kind of buy from the sheet', () => {
    const sheet = { ...PRICES, shopShare: 0.5, items: { ...PRICES.items, rare: 800 }, slots: [100, 200, 300, 400], supplies: { health: 50 }, prestige: [1000, 1500], upgrades: { ...PRICES.upgrades, reroll: [100, 200] } };
    expect(listPrice({ climb: 1, buy: { kind: 'item', rarity: 'rare' } }, sheet)).toBe(400);
    expect(listPrice({ climb: 1, buy: { kind: 'slot', slot: 7 } }, sheet)).toBe(300);
    expect(listPrice({ climb: 1, buy: { kind: 'upgrade', upgrade: 'reroll', step: 3 } }, sheet)).toBe(200);
    expect(listPrice({ climb: 1, buy: { kind: 'potions', count: 3 } }, sheet)).toBe(150);
    expect(listPrice({ climb: 2, buy: { kind: 'prestige' } }, sheet)).toBe(1500);
    expect(listPrice({ climb: 3, buy: { kind: 'prestige' } }, sheet)).toBe(1500);
  });

  it('reads an end-of-climb day as the curve\'s last day', () => {
    expect(listDay({ day: 'end' }, line(100, 29))).toBe(29);
    expect(listDay({ day: 6 }, line(100, 29))).toBe(6);
    expect(listDay({ day: 'end' }, undefined)).toBeUndefined();
  });
});

describe('affordOn', () => {
  it('reads each buy in list order and on its own', () => {
    const days = affordOn([line(100, 30), line(100, 44)]);
    const epic = days[index('Epic (shop)')];
    const need = SHOPPING_LIST.slice(0, index('Epic (shop)') + 1).reduce((a, e) => a + listPrice(e), 0);
    expect(epic.inOrder).toBe(Math.ceil(need / 100));
    expect(epic.alone).toBe(Math.ceil(listPrice(SHOPPING_LIST[index('Epic (shop)')]) / 100));
  });

  it('starts climb II\'s running total afresh', () => {
    const days = affordOn([line(100, 30), line(100, 44)]);
    expect(days[index('6th slot', 2)].inOrder).toBe(days[index('6th slot')].inOrder);
  });

  it('leaves a buy the climb never covers without a day', () => {
    const days = affordOn([line(10, 30), line(10, 44)]);
    expect(days[index('Epic (shop)')].inOrder).toBeUndefined();
  });
});

/** Kill gold `perDay` every day of two climbs, the first `first` days long, less 1/3 to talents. */
const runOf = (perDay: number, first: number, days = 80) => run([1, first + 1], (l) => {
  for (let day = 1; day <= days; day++) {
    const climb = day <= first ? 1 : 2;
    log(l, day, climb, 'gold', 'earn', 'kills', perDay);
    log(l, day, climb, 'gold', 'spend', 'talents', perDay / 3);
  }
});

describe('affordDays', () => {
  it('takes the median of each run\'s own afford day', () => {
    const runs = [runOf(150, 30), runOf(300, 30), runOf(600, 30)];
    const mid = affordOn(spendableCurves(runs[1]));
    expect(affordDays(runs)[index('Epic (shop)')]).toEqual(mid[index('Epic (shop)')]);
  });

  it('leaves out a day under half the runs reach', () => {
    const runs = [runOf(15, 30), runOf(15, 30), runOf(6000, 30)];
    expect(affordDays(runs)[index('Epic (shop)')].inOrder).toBeUndefined();
  });
});

describe('listBudget', () => {
  it('totals each climb\'s list against the median gold spendable by each run\'s climb end', () => {
    const runs = [runOf(150, 30, 80), runOf(300, 30, 80)].map((r) => ({ ...r, economy: { ...r.economy!, climbStarts: [1, 31, 81] } }));
    const budget = listBudget(runs);
    expect(budget.map((b) => [b.climb, b.spendable])).toEqual([[1, 6000], [2, 10000]]);
    expect(budget[0].total).toBe(SHOPPING_LIST.filter((e) => e.climb === 1).reduce((a, e) => a + listPrice(e), 0));
  });
});

describe('incomeCurve', () => {
  it('reads the income curve from runs still in the climb, while half are', () => {
    const runs = [run([1, 31], (l) => kills(l, 30)), run([1, 21], (l) => kills(l, 20))];
    const curve = incomeCurve(runs, 1);
    expect(curve[10]).toBe(1000);
    expect(curve[25]).toBe(2500);
    expect(curve[31]).toBeUndefined();
  });

  it('takes gold lost to deaths off the curve', () => {
    const curve = incomeCurve([run([1], (l) => {
      kills(l, 10);
      log(l, 5, 1, 'gold', 'lose', 'death', 50);
    })], 1);
    expect(curve[4]).toBe(400);
    expect(curve[5]).toBe(450);
  });

  it('leaves out earn keys, and takes talents off for the spendable curve', () => {
    const runs = [run([1], (l) => {
      kills(l, 10);
      log(l, 1, 1, 'gold', 'earn', 'start', 200);
      log(l, 3, 1, 'gold', 'spend', 'talents', 50);
      log(l, 3, 1, 'gold', 'spend', 'slots', 70);
    })];
    expect(incomeCurve(runs, 1, { skip: ['start'] })[2]).toBe(200);
    expect(incomeCurve(runs, 1)[2]).toBe(400);
    expect(spendableCurves(runs[0])[0]![3]).toBe(450);
    expect(runCurve(runs[0], 2)).toBeUndefined();
  });
});
