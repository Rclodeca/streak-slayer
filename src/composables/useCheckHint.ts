// The check-off hint a new player is owed right now, if any: their first good
// habit, then their first bad one, each once ever, on a day it can be checked
// (see hintStore). HabitList shows it once its popups are clear; on a
// computer, where both lists are on screen, QuestSection's Tasks hint waits
// behind it so only one spotlight is ever up.

import { computed } from 'vue';
import type { ComputedRef } from 'vue';
import { isDueOn, periodKeyFor } from '../game-engine';
import type { Habit } from '../game-engine';
import { useDebugClockStore } from '../store/debugClockStore';
import { useHabitStore } from '../store/habitStore';
import { useHintStore } from '../store/hintStore';
import type { HintId } from '../store/hintStore';

export function useCheckHint(): ComputedRef<{ id: HintId; habit: Habit } | null> {
  const hintStore = useHintStore();
  const habitStore = useHabitStore();
  const debugClockStore = useDebugClockStore();
  return computed(() => {
    const now = debugClockStore.now();
    for (const id of ['checkGood', 'checkBad'] as const) {
      if (hintStore.seen[id]) continue;
      const habit = habitStore.habits.find(
        (h) => h.isBad === (id === 'checkBad') && isDueOn(h, now) && h.lastCompletedPeriodKey !== periodKeyFor(h.period, now),
      );
      if (habit) return { id, habit };
    }
    return null;
  });
}
