import { describe, expect, it } from 'vitest';
import {
  completeHabitStreak,
  migrateHabitRank,
  nextRankMilestone,
  rankForProgress,
  rankLine,
  rankMultiplier,
  rankProgressOf,
  resetHabitStreak,
} from './streaks';
import type { Habit } from './types';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'habit-id',
    name: 'Test Habit',
    period: 'daily',
    difficulty: 'easy',
    damageType: 'physical',
    isBad: false,
    streakCount: 0,
    lastCompletedPeriodKey: null,
    lastCheckedPeriodKey: null,
    ...overrides,
  };
}

describe('completeHabitStreak', () => {
  it('increments streakCount by 1', () => {
    const habit = makeHabit({ streakCount: 3 });
    const result = completeHabitStreak(habit);
    expect(result.habit.streakCount).toBe(4);
  });

  it('returns a new habit object, not a mutation', () => {
    const habit = makeHabit({ streakCount: 0 });
    const result = completeHabitStreak(habit);
    expect(result.habit).not.toBe(habit);
    expect(habit.streakCount).toBe(0);
  });

  it.each([1, 4, 6, 11])(
    'returns milestoneExp = 0 when the new streak count is %s (non-milestone)',
    (previousCount) => {
      const habit = makeHabit({ streakCount: previousCount - 1 });
      const result = completeHabitStreak(habit);
      expect(result.habit.streakCount).toBe(previousCount);
      expect(result.milestoneExp).toBe(0);
    },
  );

  it.each([
    [5, 5],
    [10, 12],
    [20, 30],
    [30, 55],
    [50, 112],
    [100, 300],
  ])('returns milestoneExp = %s at streak count %s', (streakCount, expectedExp) => {
    const habit = makeHabit({ streakCount: streakCount - 1 });
    const result = completeHabitStreak(habit);
    expect(result.habit.streakCount).toBe(streakCount);
    expect(result.milestoneExp).toBe(expectedExp);
  });

  it('re-fires milestone EXP every time a streak crosses a milestone again (no already-awarded tracking)', () => {
    let habit = makeHabit({ streakCount: 4 });

    // Cross the 5-milestone the first time.
    let result = completeHabitStreak(habit);
    expect(result.habit.streakCount).toBe(5);
    expect(result.milestoneExp).toBe(5);

    // Reset and rebuild the streak back up past 5.
    habit = resetHabitStreak(result.habit);
    expect(habit.streakCount).toBe(0);

    for (let i = 0; i < 4; i++) {
      result = completeHabitStreak(habit);
      habit = result.habit;
      expect(result.milestoneExp).toBe(0);
    }
    expect(habit.streakCount).toBe(4);

    // Cross the 5-milestone the second time — should fire again.
    result = completeHabitStreak(habit);
    expect(result.habit.streakCount).toBe(5);
    expect(result.milestoneExp).toBe(5);
  });
});

describe('resetHabitStreak', () => {
  it('sets streakCount to 0', () => {
    const habit = makeHabit({ streakCount: 42 });
    const result = resetHabitStreak(habit);
    expect(result.streakCount).toBe(0);
  });

  it('does not touch lastCompletedPeriodKey or lastCheckedPeriodKey', () => {
    const habit = makeHabit({
      streakCount: 42,
      lastCompletedPeriodKey: '2026-09-15',
      lastCheckedPeriodKey: '2026-09-16',
    });
    const result = resetHabitStreak(habit);
    expect(result.lastCompletedPeriodKey).toBe('2026-09-15');
    expect(result.lastCheckedPeriodKey).toBe('2026-09-16');
  });

  it('returns a new object, not a mutation', () => {
    const habit = makeHabit({ streakCount: 5 });
    const result = resetHabitStreak(habit);
    expect(result).not.toBe(habit);
    expect(habit.streakCount).toBe(5);
  });
});

describe('skill ranks', () => {
  it('counts reached rank lines per period', () => {
    expect([2, 3, 9, 10, 299, 300, 9999].map((p) => rankForProgress(p, 'daily'))).toEqual([0, 1, 1, 2, 7, 8, 8]);
    expect([2, 3, 5, 6, 100].map((p) => rankForProgress(p, 'weekly'))).toEqual([0, 1, 1, 2, 8]);
  });
  it('gives the line a rank sits on, 0 for no rank', () => {
    expect(rankLine(0, 'daily')).toBe(0);
    expect(rankLine(1, 'daily')).toBe(3);
    expect(rankLine(4, 'daily')).toBe(30);
    expect(rankLine(8, 'daily')).toBe(300);
    expect(rankLine(3, 'weekly')).toBe(10);
  });
  it('names the next rank line, none past rank 8', () => {
    expect(nextRankMilestone(0, 'daily')).toBe(3);
    expect(nextRankMilestone(5, 'daily')).toBe(100);
    expect(nextRankMilestone(2, 'weekly')).toBe(10);
    expect(nextRankMilestone(8, 'daily')).toBeUndefined();
  });
  it('reads rank progress from the field, else the streak, never below the rank line', () => {
    expect(rankProgressOf(makeHabit({ streakCount: 7 }))).toBe(7);
    expect(rankProgressOf(makeHabit({ rank: 4, streakCount: 0 }))).toBe(30);
    expect(rankProgressOf(makeHabit({ rank: 4, rankProgress: 40 }))).toBe(40);
  });
  it('adds 1 progress a completion and ranks up on reaching the next line, and only then', () => {
    expect(completeHabitStreak(makeHabit({ rank: 0, rankProgress: 2 })).habit).toMatchObject({ rank: 1, rankProgress: 3 });
    expect(completeHabitStreak(makeHabit({ rank: 3, rankProgress: 49 })).habit).toMatchObject({ rank: 5, rankProgress: 50 });
    expect(completeHabitStreak(makeHabit({ period: 'weekly', rankProgress: 2 })).habit.rank).toBe(1);
    expect(completeHabitStreak(makeHabit({ rank: 8, rankProgress: 599 })).habit.rank).toBe(8);
  });
  it('a rank III skill rebuilding after a miss keeps rank III until its next line', () => {
    for (const p of [10, 15, 19]) expect(completeHabitStreak(makeHabit({ rank: 3, rankProgress: p })).habit.rank).toBe(3);
  });
  it('moves progress and streak independently', () => {
    const after = completeHabitStreak(makeHabit({ streakCount: 0, rank: 4, rankProgress: 37 })).habit;
    expect(after.streakCount).toBe(1);
    expect(after.rankProgress).toBe(38);
  });
  it('a miss resets the streak but never the rank', () => {
    expect(resetHabitStreak(makeHabit({ streakCount: 40, rank: 3, rankProgress: 40 }))).toMatchObject({ streakCount: 0, rank: 3 });
  });
  it('a miss keeps 75% of progress, never below the current rank line', () => {
    const miss = (overrides: Partial<Habit>) => resetHabitStreak(makeHabit(overrides));
    expect(miss({ streakCount: 40, rank: 4, rankProgress: 40 })).toMatchObject({ streakCount: 0, rank: 4, rankProgress: 30 });
    expect(miss({ rank: 4, rankProgress: 45 }).rankProgress).toBe(33);
    expect(miss({ rank: 5, rankProgress: 52 }).rankProgress).toBe(50);
    expect(miss({ rank: 5, rankProgress: 50 }).rankProgress).toBe(50);
    expect(miss({ rank: 0, rankProgress: 1 }).rankProgress).toBe(0);
    expect(miss({ rank: 8, rankProgress: 400 }).rankProgress).toBe(300);
    expect(miss({ period: 'weekly', rank: 3, rankProgress: 14 }).rankProgress).toBe(10);
    expect(miss({ streakCount: 40, rank: 0 }).rankProgress).toBe(30);
  });
  it('multiplies by 1 + rank + 1% a day (healing alike, weeklies 3% a week)', () => {
    expect(rankMultiplier(makeHabit({ rank: 5, streakCount: 112 }))).toBeCloseTo(7.12);
    expect(rankMultiplier(makeHabit({ rank: 8, streakCount: 500 }))).toBeCloseTo(14);
    expect(rankMultiplier(makeHabit({ rank: 2, streakCount: 23, damageType: 'healing' }))).toBeCloseTo(3.23);
    expect(rankMultiplier(makeHabit({ rank: 2, streakCount: 9, period: 'weekly' }))).toBeCloseTo(3.27);
    expect(rankMultiplier(makeHabit({ streakCount: 0 }))).toBe(1); // no rank field
  });
  it('migrates a skill from before rank progress: progress from the streak, rank from the new table', () => {
    expect(migrateHabitRank(makeHabit({ streakCount: 34 }))).toMatchObject({ rank: 4, rankProgress: 34 });
    expect(migrateHabitRank(makeHabit({ streakCount: 12, period: 'weekly' }))).toMatchObject({ rank: 3, rankProgress: 12 });
    expect(migrateHabitRank(makeHabit({ rank: 4, streakCount: 0 }))).toMatchObject({ rank: 4, rankProgress: 30 });
    expect(migrateHabitRank(makeHabit({ rank: 2, streakCount: 25 }))).toMatchObject({ rank: 3, rankProgress: 25 });
  });
  it('jumps straight to the highest rank a saved streak earns', () => {
    expect(migrateHabitRank(makeHabit({ streakCount: 120 })).rank).toBe(6);
  });
  it('leaves a skill that has rank progress alone, so migrating twice changes nothing', () => {
    const has = makeHabit({ rank: 1, rankProgress: 5 });
    expect(migrateHabitRank(has)).toBe(has);
    const once = migrateHabitRank(makeHabit({ streakCount: 34 }));
    expect(migrateHabitRank(once)).toBe(once);
  });
});
