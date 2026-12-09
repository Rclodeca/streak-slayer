// The one meaning of a perfect day, shared by the Perfect days trial and the
// dungeon signatures: at least one habit due, every due good habit done, and no
// bad habit given in (docs/superpowers/specs/2026-12-08-venom-hollow-design.md §3.3).

import { isDueOn } from './habits';
import { dailyPeriodKey, periodKeyFor, weekDayKeys } from './time';
import type { Character, Habit } from './types';

/** Whether the day that ended on `endedDate` was perfect. Judge it after the day's misses have landed. */
export function isPerfectDay(habits: Habit[], character: Character, endedDate: Date): boolean {
  const day = dailyPeriodKey(endedDate);
  const lastDayOfWeek = weekDayKeys(endedDate).at(-1) === day;
  const due = habits.filter(
    (h) =>
      isDueOn(h, endedDate) &&
      !(h.createdDayKey !== undefined && h.createdDayKey >= day) &&
      (h.period === 'daily' || lastDayOfWeek),
  );
  if (due.length === 0) return false;
  if (character.lastBadCheckDayKey === day) return false;
  return due.every((h) => h.isBad || h.lastCompletedPeriodKey === periodKeyFor(h.period, endedDate));
}
