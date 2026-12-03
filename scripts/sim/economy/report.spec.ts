import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import type { Ledger } from './ledger';
import type { Hit, MilestoneId } from './milestones';
import { PRICES, prestigePrice, treeGold } from './prices';
import { budgetTable, byClimbTable, climbTable, curveTable, deathTable, dropTable, firstWornTable, gearTable, goalsTable, goldRatioTable, incomeTable, ladderDaysTable, listTable, medianHit, priceDaysTable, sourceTable, speedTable, speedUp, styleLengths, targetTable, unspentTable } from './report';
import { SHOPPING_LIST, listPrice } from './shoppingList';

const at = (day: number): Hit => ({ day, climb: 1, climbDay: day });

function run(hits: Partial<Record<MilestoneId, Hit>>, fill?: (l: Ledger) => void, climbStarts = [1, 31], extra: { climbGear?: string[][]; prestigeWaits?: number[] } = {}): RunResult {
  const ledger = createLedger();
  fill?.(ledger);
  return { economy: { hits, ledger: toJSON(ledger), climbStarts, catalogSizes: [5, 9], climbGear: extra.climbGear ?? [], prestigeWaits: extra.prestigeWaits ?? [] } } as unknown as RunResult;
}

describe('medianHit', () => {
  it('needs half the runs to get there', () => {
    expect(medianHit([at(5), undefined, undefined])).toBeUndefined();
    expect(medianHit([at(5), at(7), undefined])?.day).toBe(7);
  });
});

describe('targetTable', () => {
  it('marks a milestone no run reached, and one on time', () => {
    const runs = [run({ 'second-dungeon': { day: 139, climb: 4, climbDay: 2 } })];
    const rows = targetTable({ free: runs, light: runs, heavy: runs });
    const second = rows.find((r) => r[0] === 'Second gem dungeon')!;
    expect(second).toContain('d139 (IV·2)');
    expect(second[4]).toBe('hit');
    const dungeon = rows.find((r) => r[0] === 'First gem dungeon')!;
    expect(dungeon[3]).toBe('—');
    expect(dungeon[4]).toBe('missed');
  });

  it('checks no free target for a milestone only payers aim for', () => {
    const runs = [run({ 'first-skin': at(1) })];
    const skin = targetTable({ free: runs, light: runs, heavy: runs }).find((r) => r[0] === 'First bought skin')!;
    expect([skin[1], skin[4], skin[8]]).toEqual(['—', '—', 'hit']);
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
    const epic = speedUp(free, payer).find((r) => r[0] === 'Epic+ bought')!;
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
  const saved = structuredClone(PRICES);
  beforeEach(() => {
    Object.assign(PRICES, { items: { ...PRICES.items, uncommon: 100, rare: 200, epic: 900, relic: 3000 }, slots: [200, 400, 600, 2500] });
  });
  afterEach(() => {
    Object.assign(PRICES, structuredClone(saved));
  });

  /** Kill gold every day 1–74: climb I through day 30, climb II after. */
  const fill = (perDay: number) => (l: Ledger) => {
    for (let day = 1; day <= 74; day++) log(l, day, day <= 30 ? 1 : 2, 'gold', 'earn', 'kills', perDay);
  };
  const STARTS = [1, 31, 75];
  const before = (label: string) => SHOPPING_LIST.slice(0, SHOPPING_LIST.findIndex((e) => e.label === label) + 1).reduce((a, e) => a + listPrice(e), 0);

  it('sets time to purchase beside time to afford, in list order and alone', () => {
    const free = [run({ 'first-epic': at(9) }, fill(150), STARTS)];
    const heavy = [run({}, fill(300), STARTS)];
    const rows = listTable({ free, light: free, heavy });
    const epic = rows.find((r) => r[0] === 'Epic (shop)')!;
    const price = listPrice(SHOPPING_LIST.find((e) => e.label === 'Epic (shop)')!);
    expect(epic.slice(1, 6)).toEqual(['I·15', String(price), `I·${Math.ceil(before('Epic (shop)') / 150)}`, `I·${Math.ceil(price / 150)}`, 'I·9']);
    expect(epic[8]).toBe(`I·${Math.ceil(before('Epic (shop)') / 300)}`);
    expect(rows.find((r) => r[0] === '1st reroll')![5]).toBe('');
    expect(rows.find((r) => r[0] === '5th slot')![5]).toBe('—');
  });

  it('leaves out climb II\'s re-buys and reads the prestige on the climb\'s last day', () => {
    const free = [run({}, fill(150), STARTS)];
    const rows = listTable({ free, light: free, heavy: free });
    expect(rows.filter((r) => r[0] === '5th slot')).toHaveLength(1);
    expect(rows.filter((r) => r[0] === 'Prestige').map((r) => r[1])).toEqual(['I·30', 'II·44']);
  });

  it('totals each climb\'s list against the gold left after talents', () => {
    const free = [run({}, (l) => {
      fill(150)(l);
      for (let day = 1; day <= 30; day++) log(l, day, 1, 'gold', 'spend', 'talents', 50);
    }, STARTS)];
    const total = SHOPPING_LIST.filter((e) => e.climb === 1).reduce((a, e) => a + listPrice(e), 0);
    expect(budgetTable(free)[0]).toEqual(['I', String(total), '3000', String(3000 - total)]);
  });
});

describe('days of income', () => {
  const STARTS = [1, 31, 75, 125, 185, 255];
  const LENGTHS = [30, 44, 50, 60, 70];
  /** 100 kill gold a day in climb I, rising 100 a climb; 200 starting gold each climb. */
  const climbs = (l: Ledger) => LENGTHS.forEach((length, i) => {
    log(l, STARTS[i], i + 1, 'gold', 'earn', 'start', 200);
    for (let d = 0; d < length; d++) log(l, STARTS[i] + d, i + 1, 'gold', 'earn', 'kills', 100 * (i + 1));
  });

  it('prices from days of income, leaving the starting gold out', () => {
    const { rows, sets } = priceDaysTable([run({}, climbs, STARTS)]);
    const epic = rows.find((r) => r[0] === 'Epic (shop)')!;
    expect(epic.slice(1, 5)).toEqual(['I·15', '6.25', '100', '625']);
    expect(rows.find((r) => r[0] === 'Enchant 8th')![3]).toBe('500');
    expect(sets.find((s) => s.startsWith('PRICES.items.epic'))).toBe('PRICES.items.epic=625');
  });

  it('reads every price in days of each climb\'s gold a day', () => {
    const { head, rows } = ladderDaysTable([run({}, climbs, STARTS)]);
    expect(head.slice(2)).toEqual(['I (100/d)', 'II (200/d)', 'III (300/d)', 'IV (400/d)', 'V (500/d)']);
    const potion = rows.find((r) => r[0] === 'Health Potion')!;
    expect(potion[2]).toBe((PRICES.supplies.health / 100).toFixed(1));
    expect(rows.find((r) => r[0].startsWith('Prestige'))![3]).toBe((prestigePrice(1) / 200).toFixed(1));
  });
});

describe('gear and drops', () => {
  it('reads the gear each climb ends with, and where it came from', () => {
    const runs = [
      run({}, undefined, [1, 31], { climbGear: [['epic|drop', 'epic|shop', 'rare|drop', 'rare|drop', 'rare|catalog', 'uncommon|drop']] }),
      run({}, undefined, [1, 31], { climbGear: [['epic|drop', 'rare|shop', 'uncommon|drop', 'uncommon|other']] }),
    ];
    expect(gearTable(runs)[0]).toEqual(['I', '5.0', '1.5', '2.0', '1.5', '0.0', '50%', '50%', '60%', '30%']);
  });

  it('splits each payer\'s worn gear into drops, the weekly stock, its deals and the catalog, climb by climb', () => {
    const free = [run({}, undefined, [1, 31], { climbGear: [['epic|drop', 'rare|drop', 'rare|shop', 'uncommon|other'], ['epic|catalog', 'epic|drop']] })];
    const heavy = [run({}, undefined, [1, 31], { climbGear: [['epic|shop', 'rare|drop']] })];
    expect(sourceTable({ free, light: [], heavy })).toEqual([
      ['I', '50%', '25%', '0%', '0%', '—', '—', '—', '—', '50%', '50%', '0%', '0%'],
      ['II', '50%', '0%', '0%', '50%', '—', '—', '—', '—', '—', '—', '—', '—'],
    ]);
  });

  it('reads the first worn rarity, where it came from, beside the first bought', () => {
    const runs = [
      run({ 'worn-epic': { ...at(12), from: 'drop' }, 'first-epic': at(30) }),
      run({ 'worn-epic': { ...at(20), from: 'shop' }, 'first-epic': at(20) }),
    ];
    const epic = firstWornTable(runs).find((r) => r[0] === 'Epic+')!;
    expect(epic).toEqual(['Epic+', 'd20 (I·20)', '50%', '50%', '0%', '0%', 'd30 (I·30)']);
  });

  it('reads drops per climb and the share worn at once', () => {
    const runs = [run({}, (l) => {
      log(l, 1, 1, 'count', 'earn', 'kills', 10);
      log(l, 1, 1, 'count', 'earn', 'drops-common', 8);
      log(l, 1, 1, 'count', 'earn', 'drops-rare', 2);
      log(l, 1, 1, 'count', 'earn', 'drops-worn', 5);
    })];
    expect(dropTable(runs)[0]).toEqual(['I', '10.0', '8.0', '0.0', '2.0', '0.0', '50%']);
  });
});

describe('goalsTable', () => {
  it('reads slots, gear, potions, upgrades and the prestige wait per finished climb', () => {
    const runs = [run({}, (l) => {
      log(l, 3, 1, 'count', 'spend', 'slots', 4);
      log(l, 5, 1, 'count', 'spend', 'potions', 3);
      log(l, 6, 1, 'count', 'lose', 'potions-missed', 1);
      log(l, 7, 1, 'count', 'spend', 'overdrive', 2);
      log(l, 8, 1, 'count', 'spend', 'reroll', 1);
      log(l, 9, 1, 'count', 'spend', 'enchant', 1);
    }, [1, 31], { climbGear: [['epic|drop', 'epic|shop', 'rare|drop']], prestigeWaits: [3] })];
    const rows = goalsTable(runs);
    const row = (goal: string) => rows.find((r) => r[0] === goal)!.slice(2);
    expect(row('Slots bought')).toEqual(['4.0 (100%)']);
    expect(row('Epics worn at the end')).toEqual(['2.0 (100%)']);
    expect(row('Rares worn at the end')).toEqual(['1.0 (0%)']);
    expect(row('Potions drunk / missed')).toEqual(['3.0 / 1.0']);
    expect(row('Overdrive bought')).toEqual(['2.0']);
    expect(row('Rerolls bought')).toEqual(['1.0']);
    expect(row('Enchants bought (most)')).toEqual(['1.0 (1)']);
    expect(row('Days saving to prestige')).toEqual(['3']);
  });

  it('reads the tree bought by each climb\'s end against the pace that fills it by rank V', () => {
    const starts = [1, 11, 21, 31, 41, 51];
    const runs = [run({}, (l) => {
      for (let climb = 1; climb <= 5; climb++) log(l, starts[climb - 1], climb, 'gold', 'earn', 'kills', 1000);
      log(l, 2, 1, 'gold', 'spend', 'talents', treeGold() / 10);
    }, starts)];
    expect(goalsTable(runs).find((r) => r[0] === 'Tree bought (pace)')!.slice(2)).toEqual(['10% (20%)', '10% (40%)', '10% (60%)', '10% (80%)', '10% (100%)']);
  });
});

describe('byClimbTable', () => {
  it('reads each key\'s mean per run, each flow\'s total, and what\'s left', () => {
    const runs = [
      run({}, (l) => {
        log(l, 1, 1, 'gold', 'earn', 'kills', 1000);
        log(l, 2, 1, 'gold', 'spend', 'slots', 300);
        log(l, 30, 1, 'gold', 'spend', 'prestige', 500);
        log(l, 30, 1, 'gold', 'lose', 'prestige', 200);
      }),
      run({}, (l) => {
        log(l, 1, 1, 'gold', 'earn', 'kills', 600);
        log(l, 1, 1, 'gold', 'earn', 'purse', 200);
        log(l, 30, 1, 'gold', 'spend', 'prestige', 500);
        log(l, 30, 1, 'gold', 'lose', 'prestige', 300);
      }),
    ];
    const { head, rows } = byClimbTable(runs, 'gold');
    expect(head).toEqual(['Flow', 'Key', 'I', 'II']);
    const at = (flow: string, key: string) => rows.find((r) => r[0] === flow && r[1] === key)![2];
    expect([at('earn', 'kills'), at('earn', 'purse'), at('earn', 'total')]).toEqual(['800', '100', '900']);
    expect([at('spend', 'slots'), at('spend', 'prestige'), at('spend', 'total')]).toEqual(['150', '500', '650']);
    expect([at('lose', 'prestige'), at('lose', 'total'), at('', 'left')]).toEqual(['250', '250', '0']);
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
      log(l, 7, 1, 'count', 'spend', 'deal', 1);
    })];
    expect(climbTable(runs)[0]).toEqual(['I', '30', '1.1', '100', '6', '4', '1.6', '83%']);
  });

  it('reads gold held at two-thirds of the climb, the prestige price and the gold wiped', () => {
    const runs = [run({}, (l) => {
      daily(l, 'kills', 100);
      for (let day = 1; day <= 30; day++) log(l, day, 1, 'gold', 'spend', 'upgrades', 50);
      log(l, 30, 1, 'gold', 'spend', 'prestige', 1000);
      log(l, 30, 1, 'gold', 'lose', 'prestige', 500);
    })];
    expect(unspentTable(runs)[0]).toEqual(['I', '1000', '1000', '500', '17%']);
  });

  it('reads payer gold against the free player\'s, play and pouches apart', () => {
    const free = [run({}, (l) => daily(l, 'kills', 100))];
    const light = [run({}, (l) => { daily(l, 'kills', 100); daily(l, 'pouch', 20); })];
    const heavy = [run({}, (l) => { daily(l, 'kills', 100); daily(l, 'pouch', 80); })];
    expect(goldRatioTable(free, light, heavy)[0]).toEqual(['I', '3000', '3000', '600', '1.20', '3000', '2400', '1.80', 'warn']);
  });

  it('reads the speed spender\'s climb gold and length against the free player\'s', () => {
    const free = [run({}, (l) => daily(l, 'kills', 100), [1, 31])];
    const speed = [run({}, (l) => daily(l, 'kills', 120, 26), [1, 27])];
    expect(speedTable(free, speed)[0]).toEqual(['I', '3000', '3120', '1.04', '30', '26', 'warn']);
  });

  it('reads only finished climbs in the ratio and speed tables', () => {
    const half = [run({}, (l) => daily(l, 'kills', 100, 10), [1])];
    expect(goldRatioTable(half, half, half)).toEqual([]);
    expect(speedTable(half, half)).toEqual([]);
  });

  it('reads deaths, revives and what the revives kept', () => {
    const runs = [run({}, (l) => {
      log(l, 5, 1, 'count', 'earn', 'deaths', 2);
      log(l, 9, 1, 'count', 'earn', 'revives', 1);
      log(l, 9, 1, 'count', 'earn', 'revive-gold', 40);
    })];
    expect(deathTable(runs)[0]).toEqual(['I', '2.0', '1.0', '1.0', '40']);
  });

  it('carries out of a climb what the runs that finished it carry into the next', () => {
    const done = run({}, (l) => log(l, 1, 1, 'gems', 'earn', 'start', 100), [1, 31]);
    const cut = run({}, (l) => log(l, 1, 1, 'gems', 'earn', 'start', 20), [1]);
    const rows = byClimbTable([done, cut], 'gems').rows;
    expect(rows.find((r) => r[1] === 'carried out')![2]).toBe(rows.find((r) => r[1] === 'carried in')![3]);
  });

  it('carries each climb\'s gems into the next', () => {
    const runs = [run({}, (l) => {
      log(l, 1, 1, 'gems', 'earn', 'start', 30);
      log(l, 20, 1, 'gems', 'spend', 'revive', 30);
      log(l, 30, 1, 'gems', 'earn', 'trials', 50);
      log(l, 31, 2, 'gems', 'earn', 'prestige', 80);
    })];
    const rows = byClimbTable(runs, 'gems').rows;
    expect(rows.find((r) => r[1] === 'carried in')).toEqual(['', 'carried in', '0', '50']);
    expect(rows.find((r) => r[1] === 'carried out')).toEqual(['', 'carried out', '50', '130']);
  });

  it('reads each talent style\'s climb lengths and the day rank V lands', () => {
    const eager = [run({}, undefined, [1, 21, 51, 91, 141, 201])];
    expect(styleLengths({ eager, balanced: [], light: [] })[0]).toEqual(['eager', '20', '30', '40', '50', '60', 'd201']);
  });
});
