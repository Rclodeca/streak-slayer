import { describe, expect, it } from 'vitest';
import { createLedger, firstDay, fromJSON, log, sum, toJSON } from './ledger';

describe('ledger', () => {
  it('finds the first day a row matches', () => {
    const l = createLedger();
    log(l, 7, 2, 'count', 'spend', 'slots', 1);
    log(l, 4, 2, 'count', 'spend', 'slots', 1);
    expect(firstDay(l, { currency: 'count', key: 'slots', climb: 2 })).toBe(4);
    expect(firstDay(l, { currency: 'count', key: 'slots', climb: 1 })).toBeUndefined();
  });

  it('adds up entries on the same row', () => {
    const l = createLedger();
    log(l, 1, 1, 'gold', 'earn', 'kills', 50);
    log(l, 1, 1, 'gold', 'earn', 'kills', 60);
    expect(sum(l, { currency: 'gold', flow: 'earn', key: 'kills' })).toBe(110);
    expect(l.rows.size).toBe(1);
  });

  it('filters by currency, flow, key, climb and day', () => {
    const l = createLedger();
    log(l, 1, 1, 'gold', 'earn', 'kills', 50);
    log(l, 2, 1, 'gold', 'earn', 'purse', 10);
    log(l, 3, 1, 'gold', 'spend', 'slots', 300);
    log(l, 40, 2, 'gold', 'earn', 'kills', 70);
    log(l, 2, 1, 'gems', 'earn', 'start', 30);
    expect(sum(l, { currency: 'gold' })).toBe(430);
    expect(sum(l, { currency: 'gold', flow: 'earn' })).toBe(130);
    expect(sum(l, { currency: 'gold', flow: 'earn', climb: 1 })).toBe(60);
    expect(sum(l, { currency: 'gold', flow: 'earn', toDay: 2 })).toBe(60);
    expect(sum(l, { currency: 'gems' })).toBe(30);
  });

  it('leaves out the keys asked', () => {
    const l = createLedger();
    log(l, 1, 1, 'gold', 'spend', 'slots', 300);
    log(l, 1, 1, 'gold', 'spend', 'shop', 360);
    expect(sum(l, { currency: 'gold', flow: 'spend', notKeys: ['shop'] })).toBe(300);
  });

  it('adds no row for nothing', () => {
    const l = createLedger();
    log(l, 1, 1, 'gold', 'earn', 'kills', 0);
    log(l, 1, 1, 'gold', 'earn', 'kills', -5);
    expect(l.rows.size).toBe(0);
  });

  it('goes through JSON whole', () => {
    const l = createLedger();
    log(l, 1, 1, 'gold', 'earn', 'kills', 50);
    log(l, 9, 2, 'gems', 'spend', 'revive', 15);
    const back = fromJSON(JSON.parse(JSON.stringify(toJSON(l))));
    expect(sum(back, { currency: 'gold' })).toBe(50);
    expect(sum(back, { currency: 'gems', climb: 2 })).toBe(15);
  });
});
