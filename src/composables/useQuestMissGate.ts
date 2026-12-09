// Small shared (module-scope) queue of quest misses detected during the
// last daily rollover — same singleton reasoning as useMissedSkillsGate:
// the code that detects them (useDailyRollover) and the component that
// renders the blocking popup (QuestMissPopup, mounted once in AppShell)
// must see the same state.
//
// Detection and resolution are split the same way useMissedSkillsGate
// splits them: queuing only records which quests are overdue. The actual
// damage/reward is applied by acknowledge(), once the player has seen the
// list and clicked OK.

import { computed, ref } from 'vue';
import type { Difficulty, Quest } from '../game-engine';
import { useCombatActions } from './useCombatActions';

interface PendingQuestMiss {
  questId: string;
  description: string;
  dueDateKey: string;
  difficulty: Difficulty;
}

const pending = ref<PendingQuestMiss[]>([]);
const overridden = ref<Set<string>>(new Set());

export function useQuestMissGate() {
  const { completeQuest, failQuest, settleDay } = useCombatActions();

  const misses = computed(() => pending.value);
  const hasPending = computed(() => pending.value.length > 0);

  /** Whether `questId` is currently flagged as "I actually did this" (resolves as a completion instead of a miss on acknowledge). */
  function isOverridden(questId: string): boolean {
    return overridden.value.has(questId);
  }

  /** Toggles the "I actually did this" flag for `questId`. */
  function toggleOverride(questId: string): void {
    const next = new Set(overridden.value);
    if (next.has(questId)) next.delete(questId);
    else next.add(questId);
    overridden.value = next;
  }

  /** Records an overdue quest for the popup; a quest with no deadline can't miss. */
  function queueMiss(quest: Quest): void {
    // The rollover can run again while the popup is still up; a quest stays overdue until acknowledged.
    if (!quest.dueDateKey || pending.value.some((item) => item.questId === quest.id)) return;
    pending.value.push({
      questId: quest.id,
      description: quest.description,
      dueDateKey: quest.dueDateKey,
      difficulty: quest.difficulty,
    });
  }

  /**
   * Resolves every queued quest (failQuest if not overridden, completeQuest
   * if overridden), clears the queue, then lands any Doom that's due. The
   * habit-miss popup always comes first (see useModalPriority), so the day's
   * habit outcomes have already resolved by now.
   */
  function acknowledge(): void {
    for (const item of pending.value) {
      if (overridden.value.has(item.questId)) {
        completeQuest(item.questId);
      } else {
        failQuest(item.questId);
      }
    }
    pending.value = [];
    overridden.value = new Set();
    settleDay();
  }

  return { misses, hasPending, queueMiss, isOverridden, toggleOverride, acknowledge };
}
