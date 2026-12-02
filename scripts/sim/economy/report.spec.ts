import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import type { Ledger } from './ledger';
import type { Hit, MilestoneId } from './milestones';
import { PRICES } from './prices';
import { climbTable, curveTable, incomeTable, listPriceTable, listTable, medianHit, pouchTable, purchaseGap, speedUp, styleLengths, targetTable, unspentTable } from './report';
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

  it('leaves the heavy check blank when the free player can\'t afford the buy', () => {
    const free = [run({}, fill(150), STARTS)];
    const heavy = [run({}, fill(300), STARTS)];
    const relic = listTable({ free, light: free, heavy }).find((r) => r[0] === 'First relic')!;
    expect(relic[3]).toBe('—');
    expect(relic[9]).toBe('II·40');
    expect(relic[10]).toBe('—');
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

describe('climb tables', () => {
  const daily = (l: Ledger, key: 'kills' | 'pouch', amount: number, days = 30) => {
    for (let day = 1; day <= days; day++) log(l, day, 1, 'gold', 'earn', key, amount);
  };

  it('reads the income curve on its days', () => {
    expect(curveTable([run({}, (l) => daily(l, 'kills', 100))])[0]).toEqual(['I', '300', '700', '1000', '1400', '2100', '2800']);
  });

  it('reads kills, buys and the shop share per climb', () => {
    const runs = [run({}, (l) => {
      for (let day = 1; day <= 30; day++) {
        const kills = day <= 3 ? 2 : 1;
        log(l, day, 1, 'count', 'earn', 'kills', kills);
        log(l, day, 1, 'gold', 'earn', 'kills', 100 * kills);
      }
      log(l, 4, 1, 'count', 'spend', 'slots', 1);
      log(l, 5, 1, 'count', 'spend', 'shop', 4);
      log(l, 6, 1, 'count', 'spend', 'catalog', 1);
    })];
    expect(climbTable(runs)[0]).toEqual(['I', '30', '1.1', '100', '6', '4', '1.4', '80%']);
  });

  it('reads gold held at two-thirds of the climb and lost at prestige', () => {
    const runs = [run({}, (l) => {
      daily(l, 'kills', 100);
      for (let day = 1; day <= 30; day++) log(l, day, 1, 'gold', 'spend', 'upgrades', 50);
      log(l, 30, 1, 'gold', 'lose', 'prestige', 1500);
    })];
    expect(unspentTable(runs)[0]).toEqual(['I', '1000', '1500', '50%']);
  });

  it('flags a heavy payer over the pouch cap', () => {
    const light = [run({}, (l) => {
      daily(l, 'kills', 30);
      log(l, 1, 1, 'gold', 'earn', 'pouch', 100);
    })];
    const heavy = [run({}, (l) => {
      daily(l, 'kills', 20);
      daily(l, 'pouch', 20);
    })];
    expect(pouchTable(light, heavy)[0]).toEqual(['I', '10%', '50%', 'over']);
  });

  it('reads each talent style\'s climb lengths and the day rank V lands', () => {
    const eager = [run({}, undefined, [1, 21, 51, 91, 141, 201])];
    expect(styleLengths({ eager, balanced: [], light: [] })[0]).toEqual(['eager', '20', '30', '40', '50', '60', 'd201']);
  });
});
