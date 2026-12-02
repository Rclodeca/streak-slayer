import { describe, expect, it } from 'vitest';
import { daysSets, goldPerDay, perDayFromCurves, perDayFromRuns, pointDay, priceFromDays, sheetPrices } from './effort';
import type { PriceTarget } from './effort';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import { PRICES } from './prices';
import type { Curve } from './shoppingList';

const line = (perDay: number, days: number): Curve => [undefined, ...Array.from({ length: days }, (_, i) => perDay * (i + 1))];
const SHEET = { ...PRICES, shopShare: 0.5 };

describe('goldPerDay', () => {
  it('reads the rise over the week around the day', () => {
    expect(goldPerDay(line(100, 30), 15)).toBe(100);
    const rising: Curve = [undefined, ...Array.from({ length: 30 }, (_, i) => 10 * (i + 1) * (i + 2) / 2)]; // day d earns 10·d
    expect(goldPerDay(rising, 15)).toBe(150);
  });

  it('clips the week to the climb, counting from nothing before day 1', () => {
    expect(goldPerDay(line(100, 30), 1)).toBe(100);
    expect(goldPerDay(line(100, 30), 30)).toBe(100);
    expect(goldPerDay(line(100, 30), 31)).toBeUndefined();
    expect(goldPerDay(line(100, 30), undefined)).toBeUndefined();
  });

  it('reads an end point as the curve\'s last day', () => {
    expect(pointDay({ day: 'end' }, line(100, 29))).toBe(29);
    expect(pointDay({ day: 40 }, line(100, 29))).toBeUndefined();
  });
});

describe('priceFromDays', () => {
  const curves = [line(200, 30), line(300, 44), line(400, 50), line(400, 60), line(500, 70)];

  it('prices a buy at its days of income there', () => {
    const [epic] = priceFromDays(perDayFromCurves(curves), [{ label: 'Epic', priced: { kind: 'item', rarity: 'epic' }, at: { climb: 1, day: 15, days: 6 } }]);
    expect(epic.perDay).toBe(200);
    expect(epic.price).toBe(1200);
  });

  it('rises a ladder by one factor from its first step to its last', () => {
    const target: PriceTarget = { label: 'Enchant', priced: { kind: 'ladder', ladder: 'enchant', steps: 3 }, at: { climb: 1, day: 10, days: 5 }, last: { climb: 5, day: 'end', days: 18 } };
    const [enchant] = priceFromDays(perDayFromCurves(curves), [target]);
    // 1,000 at the first step, 9,000 at the last: ×3 a step.
    expect(enchant.ladder).toEqual([1000, 3000, 9000]);
    expect(enchant.lastPerDay).toBe(500);
  });

  it('leaves a price out when its point is past the curve', () => {
    const [relic] = priceFromDays(perDayFromCurves([line(200, 30)]), [{ label: 'Relic', priced: { kind: 'item', rarity: 'relic' }, at: { climb: 2, day: 40, days: 8 } }]);
    expect(relic.price).toBeUndefined();
  });

  it('writes catalog prices, slots, ladders and the potion as --set lines', () => {
    const targets: PriceTarget[] = [
      { label: 'Rare', priced: { kind: 'item', rarity: 'rare' }, at: { climb: 1, day: 6, days: 2 } },
      { label: '6th slot', priced: { kind: 'slot', slot: 6 }, at: { climb: 1, day: 12, days: 3 } },
      { label: 'Potion', priced: { kind: 'potion' }, at: { climb: 1, day: 15, days: 0.25 } },
      { label: 'Prestige', priced: { kind: 'ladder', ladder: 'prestige', steps: 2 }, at: { climb: 1, day: 'end', days: 4 }, last: { climb: 2, day: 'end', days: 4 } },
    ];
    const sets = daysSets(priceFromDays(perDayFromCurves(curves), targets), SHEET);
    expect(sets).toEqual([
      'PRICES.items.rare=800',
      'PRICES.supplies.health=50',
      'PRICES.prestige=[800,1200]',
      `PRICES.slots=[${SHEET.slots[0]},600,${SHEET.slots[2]},${SHEET.slots[3]}]`,
    ]);
  });
});

describe('perDayFromRuns', () => {
  const run = (climbStarts: number[], perDay: number[]): RunResult => {
    const ledger = createLedger();
    log(ledger, 1, 1, 'gold', 'earn', 'start', 500);
    perDay.forEach((gold, i) => log(ledger, i + 1, 1, 'gold', 'earn', 'kills', gold));
    return { economy: { hits: {}, ledger: toJSON(ledger), climbStarts, catalogSizes: [] } } as unknown as RunResult;
  };

  it('reads each run\'s own end, and leaves the starting gold out', () => {
    // A short fast run and two long slow ones: each run's own last days, not the slow ones' alone.
    const runs = [run([1, 11], Array(10).fill(300)), run([1, 21], Array(20).fill(100)), run([1, 21], Array(20).fill(100))];
    const perDay = perDayFromRuns(runs);
    expect(perDay({ climb: 1, day: 'end' })).toBe(100);
    expect(perDayFromRuns([runs[0]])({ climb: 1, day: 'end' })).toBe(300);
    expect(perDayFromRuns([runs[0]])({ climb: 1, day: 1 })).toBe(300);
  });

  it('needs half the runs still in the climb', () => {
    const runs = [run([1, 11], Array(10).fill(300)), run([1, 11], Array(10).fill(300)), run([1, 21], Array(20).fill(100))];
    expect(perDayFromRuns(runs)({ climb: 1, day: 15 })).toBeUndefined();
    expect(perDayFromRuns(runs)({ climb: 2, day: 1 })).toBeUndefined();
  });
});

describe('sheetPrices', () => {
  it('reads the shop price, a ladder\'s steps and the prestige steps from the sheet', () => {
    const sheet = { ...SHEET, upgrades: { ...SHEET.upgrades, overdrive: [400, 800] }, prestige: [1000] };
    expect(sheetPrices({ kind: 'item', rarity: 'epic' }, sheet)).toEqual([Math.round(sheet.items.epic * 0.5 / 5) * 5]);
    expect(sheetPrices({ kind: 'ladder', ladder: 'overdrive', steps: 3 }, sheet)).toEqual([400, 800, 800]);
    expect(sheetPrices({ kind: 'ladder', ladder: 'prestige', steps: 2 }, sheet)).toEqual([1000, 1000]);
  });
});
