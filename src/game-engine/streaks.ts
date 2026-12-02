import { MILESTONE_EXP, MILESTONES } from './constants/milestones';
import { TUNING } from './constants/tuning';
import type { Habit, Period } from './types';

/** How many of the period's rank lines `progress` has reached (0-8). */
export function rankForProgress(progress: number, period: Period): number {
  return TUNING.RANK_MILESTONES[period].filter((line) => progress >= line).length;
}

/** The progress a rank sits on: 0 for no rank; a rank past the table reads as the last line. */
export function rankLine(rank: number, period: Period): number {
  const lines = TUNING.RANK_MILESTONES[period];
  return rank <= 0 ? 0 : lines[Math.min(rank, lines.length) - 1];
}

/**
 * A skill's rank progress. A habit from before rank progress reads as its
 * streak; it is never below its rank's line, so a rank always has its
 * progress behind it.
 */
export function rankProgressOf(habit: Habit): number {
  return Math.max(habit.rankProgress ?? habit.streakCount, rankLine(habit.rank ?? 0, habit.period));
}

/** The progress that earns `rank + 1`; undefined once the last rank is reached. */
export function nextRankMilestone(rank: number, period: Period): number | undefined {
  return TUNING.RANK_MILESTONES[period][rank];
}

/** The rank's share of a hit's multiplier: +100% a rank, +25% for healing. Undefined rank reads as 0. */
export function rankBonus(habit: Habit): number {
  const perRank = habit.damageType === 'healing' ? TUNING.HEAL_RANK_BONUS : TUNING.RANK_BONUS;
  return (habit.rank ?? 0) * perRank;
}

/** The streak's share of a hit's multiplier: +1% a day, +3% a week for a weekly. */
export function streakBonus(habit: Habit): number {
  const perCount = habit.period === 'weekly' ? TUNING.WEEKLY_STREAK_BONUS : TUNING.STREAK_BONUS;
  return habit.streakCount * perCount;
}

/** 1 + rank bonus + streak bonus, from the habit as it stands (before this completion bumps it). */
export function rankMultiplier(habit: Habit): number {
  return 1 + rankBonus(habit) + streakBonus(habit);
}

/** Bumps the streak and the rank progress, and ranks up on reaching the next line. A rank never goes down. */
export function completeHabitStreak(habit: Habit): { habit: Habit; milestoneExp: number } {
  const streakCount = habit.streakCount + 1;
  const milestoneExp = MILESTONES.includes(streakCount) ? MILESTONE_EXP[streakCount] : 0;
  const rankProgress = rankProgressOf(habit) + 1;
  const rank = Math.max(habit.rank ?? 0, rankForProgress(rankProgress, habit.period));
  return { habit: { ...habit, streakCount, rankProgress, rank }, milestoneExp };
}

/** A miss drops the streak to 0 and cuts the rank progress by RANK_PROGRESS_MISS_LOSS, never below the rank's line; the rank stays. */
export function resetHabitStreak(habit: Habit): Habit {
  const kept = Math.floor(rankProgressOf(habit) * (1 - TUNING.RANK_PROGRESS_MISS_LOSS));
  const rankProgress = Math.max(rankLine(habit.rank ?? 0, habit.period), kept);
  return { ...habit, streakCount: 0, rankProgress };
}

/** Gives a saved habit from before rank progress its progress (its streak, at least its rank's line) and the ranks that earns; a habit with rank progress comes back unchanged. */
export function migrateHabitRank(habit: Habit): Habit {
  if (habit.rankProgress !== undefined) return habit;
  const rankProgress = Math.max(habit.streakCount, rankLine(habit.rank ?? 0, habit.period));
  const rank = Math.max(habit.rank ?? 0, rankForProgress(rankProgress, habit.period));
  return { ...habit, rankProgress, rank };
}
