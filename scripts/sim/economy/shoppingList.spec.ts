import { describe, expect, it } from 'vitest';
import type { RunResult } from '../runner';
import { createLedger, log, toJSON } from './ledger';
import type { Ledger } from './ledger';
import { PRICES } from './prices';
import { affordDays, incomeCurve, listSets, priceFromList } from './shoppingList';
import type { Curve } from './shoppingList';

// Spendable is exactly ⅔ of the curve, and the shop exactly half the catalog.
const SHEET = { ...PRICES, shopShare: 0.5, talentShare: { balanced: 1 / 3, light: 0.1 } };

const line = (perDay: number, days: number): Curve => [undefined, ...Array.from({ length: days }, (_, i) => perDay * (i + 1))];

function run(climbStarts: number[], fill: (l: Ledger) => void): RunResult {
  const ledger = createLedger();
  fill(ledger);
  return { economy: { hits: {}, ledger: toJSON(ledger), climbStarts, catalogSizes: [] } } as unknown as RunResult;
}

const kills = (l: Ledger, days: number) => {
  for (let day = 1; day <= days; day++) log(l, day, 1, 'gold', 'earn', 'kills', 100);
};

describe('priceFromList', () => {
  it('prices each buy from the gold spendable on its day, after the buys before it', () => {
    const prices = priceFromList([line(150, 30), line(300, 44)], SHEET);
    expect(prices.map((p) => [p.entry.id, p.price])).toEqual([
      ['first-uncommon', 200], ['slot-5', 200], ['first-rare', 200], ['first-epic', 900], ['slot-6', 400], ['slot-7', 600],
      ['slot-8', 2500], ['first-relic', 3000],
    ]);
  });

  it('keeps tier order: a tier priced under the one below swaps prices with it', () => {
    const early = line(150, 30).map((g, d) => [g, 150, 600, 750, 900, 975, 1050][d] ?? g); // spendable 400 by day 2, 700 by day 6
    const prices = priceFromList([early, line(300, 44)], SHEET);
    const price = (id: string) => prices.find((p) => p.entry.id === id)!.price;
    expect([price('first-uncommon'), price('slot-5'), price('first-rare'), price('first-epic')]).toEqual([100, 200, 400, 800]);
  });

  it('leaves out a price at or under 0, and one past the curve', () => {
    const flat = line(150, 30).map((g, d) => (d >= 15 && d <= 19 ? 2250 : g)); // no income days 16–19
    const prices = priceFromList([flat, line(300, 30)], SHEET);
    const slot6 = prices.find((p) => p.entry.id === 'slot-6')!;
    expect(slot6.raw).toBeLessThanOrEqual(0);
    expect(slot6.price).toBeUndefined();
    expect(prices.find((p) => p.entry.id === 'first-relic')!.spendable).toBeUndefined();
    const sets = listSets(prices, SHEET);
    expect(sets).toContain('PRICES.items.rare=400');
    // The 6th slot's ≤0 adds nothing to the total, so the 7th is 2500 − 1500.
    expect(sets.find((s) => s.startsWith('PRICES.slots='))).toBe(`PRICES.slots=[200,${SHEET.slots[1]},1000,2500]`);
    expect(sets.some((s) => s.startsWith('PRICES.items.relic'))).toBe(false);
  });
});

describe('affordDays', () => {
  it('lands every afford day on the list day when the sheet holds the list prices', () => {
    const sheet = { ...SHEET, items: { ...SHEET.items, uncommon: 400, rare: 400, epic: 1800, relic: 6000 }, slots: [200, 400, 600, 2500] };
    expect(affordDays([line(150, 30), line(300, 44)], sheet)).toEqual({
      'first-uncommon': 2, 'slot-5': 4, 'first-rare': 6, 'first-epic': 15, 'slot-6': 19, 'slot-7': 25, 'slot-8': 25, 'first-relic': 40,
    });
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
});
