import { describe, expect, it } from 'vitest';
import { LEVEL_GEM_MILESTONES } from '../../../src/game-engine/constants/economy';
import { runOnce } from '../runner';
import type { RunOptions } from '../runner';
import { fromJSON, sum } from './ledger';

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

  it('never spends gold or gems it doesn\'t have', () => {
    const eco = runOnce({ ...base, days: 120 }).economy!;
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

  it('keeps the catalog through prestige', () => {
    const eco = runOnce({ ...base, days: 120 }).economy!;
    expect(eco.climbStarts.length).toBeGreaterThanOrEqual(2);
    expect(eco.catalogSizes[eco.catalogSizes.length - 1]).toBeGreaterThanOrEqual(eco.catalogSizes[0]);
  });
});
