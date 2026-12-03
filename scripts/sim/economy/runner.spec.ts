import { afterEach, describe, expect, it } from 'vitest';
import { LEVEL_GEM_MILESTONES } from '../../../src/game-engine/constants/economy';
import { TUNING } from '../../../src/game-engine/constants/tuning';
import { runOnce } from '../runner';
import type { RunOptions } from '../runner';
import { fromJSON, sum } from './ledger';
import { PRICES, prestigePrice } from './prices';

const base: RunOptions = {
  player: 'decent',
  habits: 5,
  badHabits: 2,
  tasksPerWeek: 3,
  days: 40,
  heroClass: 'warrior',
  seed: 5000,
  talentShare: 0.6,
  slotBosses: [8, 20],
  snapshotDays: [],
  prestige: true,
  economy: { payer: 'free' },
};

describe('the economy run', () => {
  it('logs gold and gems coming in, and spends gold', () => {
    const eco = runOnce(base).economy!;
    const ledger = fromJSON(eco.ledger);
    expect(sum(ledger, { currency: 'gold', key: 'kills' })).toBeGreaterThan(0);
    expect(sum(ledger, { currency: 'gold', key: 'purse' })).toBeGreaterThan(0);
    expect(sum(ledger, { currency: 'gems', flow: 'earn', key: 'start' })).toBe(30);
    expect(sum(ledger, { currency: 'gold', flow: 'spend' })).toBeGreaterThan(0);
    expect(Object.keys(eco.hits).length).toBeGreaterThan(0);
  });

  it('counts every kill', () => {
    const r = runOnce(base);
    expect(sum(fromJSON(r.economy!.ledger), { currency: 'count', key: 'kills' })).toBe(r.killDays.length);
  });

  it('plays the same run twice', () => {
    expect(runOnce(base)).toEqual(runOnce(base));
  });

  it.each(['free', 'speed', 'heavy'] as const)('never spends gold or gems it doesn\'t have (%s)', (payer) => {
    const eco = runOnce({ ...base, days: 120, economy: { payer } }).economy!;
    const ledger = fromJSON(eco.ledger);
    const climbOf = (day: number) => eco.climbStarts.filter((start) => start <= day).length;
    let gems = 0;
    for (let day = 1; day <= 120; day++) {
      const climb = climbOf(day);
      const gold = sum(ledger, { currency: 'gold', flow: 'earn', climb, toDay: day })
        - sum(ledger, { currency: 'gold', flow: 'spend', climb, toDay: day })
        - sum(ledger, { currency: 'gold', flow: 'lose', climb, toDay: day });
      expect(gold).toBeGreaterThanOrEqual(0);
      gems = sum(ledger, { currency: 'gems', flow: 'earn', toDay: day }) - sum(ledger, { currency: 'gems', flow: 'spend', toDay: day });
      expect(gems).toBeGreaterThanOrEqual(0);
    }
  });

  it('pays the login bonus every 7 days logged in, and no perfect week', () => {
    const ledger = fromJSON(runOnce(base).economy!.ledger); // 40 days
    expect(sum(ledger, { currency: 'gems', key: 'login' })).toBe(5 * PRICES.gems.login.gems);
    expect(sum(ledger, { currency: 'gems', key: 'perfect-week' })).toBe(0);
  });

  it('counts deaths and revives, and the gold a revive kept', () => {
    const r = runOnce({ ...base, player: 'sloppy', days: 120, seed: 5003 });
    const ledger = fromJSON(r.economy!.ledger);
    expect(sum(ledger, { currency: 'count', key: 'deaths' })).toBe(r.deathDays.length);
    const revives = sum(ledger, { currency: 'count', key: 'revives' });
    expect(revives).toBe(sum(ledger, { currency: 'gems', key: 'revive' }) / PRICES.gems.revive);
    if (revives) expect(sum(ledger, { currency: 'count', key: 'revive-gold' })).toBeGreaterThanOrEqual(0);
  });

  describe('an EXP boost', () => {
    const tuned = { ...TUNING };
    afterEach(() => Object.assign(TUNING, tuned));

    it('plays from the day it is bought, so even a one-day boost lifts the run', () => {
      // Bought after the day's play, a one-day boost would end before any EXP came in, and the runs would match.
      Object.assign(TUNING, { EXP_BOOST_DAYS: 1, DOUBLE_EXP_DAYS: 1 });
      const speed: RunOptions = { ...base, days: 80, economy: { payer: 'speed' } };
      const boosted = runOnce(speed);
      expect(sum(fromJSON(boosted.economy!.ledger), { currency: 'gems', key: 'exp' }) + sum(fromJSON(boosted.economy!.ledger), { currency: 'gems', key: 'double-exp' })).toBeGreaterThan(0);
      Object.assign(TUNING, { EXP_BOOST_BONUS: 0, DOUBLE_EXP_BONUS: 0 });
      expect(boosted).not.toEqual(runOnce(speed));
    });
  });

  it('pays every level\'s gems, kill level-ups before a prestige included', () => {
    for (const seed of [5000, 5001, 5002, 5003]) {
      const result = runOnce({ ...base, seed, days: 300 });
      const best = Math.max(...Object.keys(result.levelDay).map(Number));
      const owed = LEVEL_GEM_MILESTONES.filter((m) => m.level <= best).reduce((a, m) => a + m.gems, 0);
      expect(sum(fromJSON(result.economy!.ledger), { currency: 'gems', key: 'levels' })).toBe(owed);
    }
  });

  it('pays a talent point for every level a climb gains', () => {
    for (const seed of [5000, 5001, 5002, 5003]) {
      const eco = runOnce({ ...base, seed, days: 300 }).economy!;
      expect(eco.pointsEarned).toBe(eco.climbPeaks.reduce((a, peak) => a + peak - 1, 0));
    }
  });

  it('counts drops by rarity, and how many were worn', () => {
    const r = runOnce({ ...base, days: 60 });
    const ledger = fromJSON(r.economy!.ledger);
    const drops = ['common', 'uncommon', 'rare', 'epic'].reduce((a, rarity) => a + sum(ledger, { currency: 'count', key: `drops-${rarity}` }), 0);
    expect(drops).toBeGreaterThanOrEqual(r.killDays.length);
    expect(sum(ledger, { currency: 'count', key: 'drops-worn' })).toBeGreaterThan(0);
    expect(sum(ledger, { currency: 'count', key: 'drops-worn' })).toBeLessThanOrEqual(drops);
  });

  it('records the gear each climb ends with, and where it came from', () => {
    const eco = runOnce({ ...base, days: 120 }).economy!;
    expect(eco.climbGear).toHaveLength(eco.climbStarts.length);
    expect(eco.climbGear[0].length).toBeGreaterThan(0);
    for (const worn of eco.climbGear.flat()) expect(worn).toMatch(/^(common|uncommon|rare|epic|relic)\|(drop|shop|catalog|other)$/);
  });

  it('pays the prestige price at each prestige and wipes the rest', () => {
    const eco = runOnce({ ...base, days: 120 }).economy!;
    const ledger = fromJSON(eco.ledger);
    const prestiges = eco.climbStarts.length - 1;
    expect(prestiges).toBeGreaterThanOrEqual(1);
    expect(eco.prestigeWaits).toHaveLength(prestiges);
    const owed = Array.from({ length: prestiges }, (_, rank) => prestigePrice(rank)).reduce((a, b) => a + b, 0);
    expect(sum(ledger, { currency: 'gold', flow: 'spend', key: 'prestige' })).toBe(owed);
  });

  it('takes prestige the day it opens when it costs nothing', () => {
    const saved = PRICES.prestige;
    PRICES.prestige = [0];
    try {
      const eco = runOnce({ ...base, days: 120 }).economy!;
      expect(eco.prestigeWaits.every((w) => w === 0)).toBe(true);
    } finally {
      PRICES.prestige = saved;
    }
  });

  it('keeps the catalog through prestige', () => {
    const eco = runOnce({ ...base, days: 120 }).economy!;
    expect(eco.climbStarts.length).toBeGreaterThanOrEqual(2);
    expect(eco.catalogSizes[eco.catalogSizes.length - 1]).toBeGreaterThanOrEqual(eco.catalogSizes[0]);
  });
});
