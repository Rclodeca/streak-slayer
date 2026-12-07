// Whether a popup is up that a spotlight hint (SpotlightHint) must wait out:
// the death screen, an item drop, the purse, a missed skill or task, a boss
// skill's card, the Tasks unlock, or an upgrade's reveal. Each list adds its
// own popups on top (HabitList's add and habit popups, QuestSection's).

import { computed } from 'vue';
import type { ComputedRef } from 'vue';
import { useDeathScreen } from './useDeathScreen';
import { useItemDropQueue } from './useItemDropQueue';
import { useMissedSkillsGate } from './useMissedSkillsGate';
import { useModalPriority } from './useModalPriority';
import { useQuestMissGate } from './useQuestMissGate';

export function useHintBlockers(): ComputedRef<boolean> {
  const { isDead } = useDeathScreen();
  const { current: itemDropCurrent } = useItemDropQueue();
  const { hasPending: habitMissPending } = useMissedSkillsGate();
  const { hasPending: questMissPending } = useQuestMissGate();
  const { purseVisible, bossSkillVisible, questUnlockVisible, enchantRevealVisible, serviceDoneVisible } = useModalPriority();
  return computed(
    () =>
      isDead.value ||
      itemDropCurrent.value !== null ||
      purseVisible.value ||
      habitMissPending.value ||
      questMissPending.value ||
      bossSkillVisible.value ||
      questUnlockVisible.value ||
      enchantRevealVisible.value ||
      serviceDoneVisible.value,
  );
}
