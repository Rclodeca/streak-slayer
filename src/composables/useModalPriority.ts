// Shared blocking-modal precedence for the popups that queue behind one another.
//
// Each of those is a full-screen, non-dismissible-by-backdrop-click Modal
// (same as DeathScreen/ItemDropPopup/MissedSkillsPopup), and more than one
// can become "wants to show" in the very same render — e.g. a single
// rollover-acknowledge pass that both kills the player and levels them up,
// or a quest-miss queued from the same rollover that also queued a
// habit-miss. Without an explicit arbiter, whichever Modal happens to mount
// later in AppShell.vue paints on top and permanently blocks the others'
// buttons (confirmed via manual testing — see the quests design spec's
// review notes). This centralizes the precedence order so it's declared
// once instead of re-derived pairwise per modal:
// death > item drop > daily purse > habit miss > quest miss > boss skill > quest complete > level up > quest unlock > talent unlock > enchant reveal / service done / look bought > item bought > key won.
// Boss skill, level up, quest unlock, talent unlock, the enchant reveal and service done also wait out a kill or level-up
// still playing on the panels (useCelebration), as does the item drop popup itself, and gold or gems still in the air (useMoneyFlight).

import { computed } from 'vue';
import { questUnlockPending, talentUnlockPending } from '../game-engine';
import { useBossSkillCard } from './useBossSkillCard';
import { useCelebration } from './useCelebration';
import { useDeathScreen } from './useDeathScreen';
import { useDungeonKeys } from './useDungeonKeys';
import { useItemDropQueue } from './useItemDropQueue';
import { useLevelUp } from './useLevelUp';
import { moneyMoving } from './useMoneyFlight';
import { useMissedSkillsGate } from './useMissedSkillsGate';
import { useQuestMissGate } from './useQuestMissGate';
import { useCharacterStore } from '../store/characterStore';
import { useDailyPurse } from './useDailyPurse';
import { useServices } from './useServices';
import { useShop } from './useShop';
import { useSkins } from './useSkins';

export function useModalPriority() {
  const { isDead } = useDeathScreen();
  const { current: itemDropCurrent } = useItemDropQueue();
  const { hasPending: habitMissPending } = useMissedSkillsGate();
  const { hasPending: questMissPending } = useQuestMissGate();
  const characterStore = useCharacterStore();
  const { revealed: enchantRevealed, done: serviceDone } = useServices();
  const { celebrating: playing } = useCelebration();
  // A kill or level-up still playing, or money still flying: the queued popups wait.
  const celebrating = computed(() => playing.value || moneyMoving.value);
  const { current: bossSkillCurrent } = useBossSkillCard();
  const { current: levelUpCurrent } = useLevelUp();
  const { due: purseDue } = useDailyPurse();
  const { bought } = useShop();
  const { bought: boughtLook } = useSkins();
  const { won: wonKey } = useDungeonKeys();

  /**
   * True when the day's purse is still to claim, ahead of the Daily update. It
   * waits out a death (the new run gets the gold), so a hero who fell yesterday
   * sees the recap and the death screen first.
   */
  const purseVisible = computed(
    () => purseDue.value && !isDead.value && !celebrating.value && itemDropCurrent.value === null,
  );

  /** True when the Daily update has outcomes to show and the purse isn't up. */
  const habitMissVisible = computed(() => habitMissPending.value && !purseVisible.value);

  /** The purse or the Daily update is still ahead: everything below them waits. */
  const dailyAhead = computed(() => habitMissPending.value || purseVisible.value);

  /**
   * True when a quest miss is pending and no habit miss is. It shows even after
   * a death: the death screen waits for it (DeathScreen), so every hit queued
   * that day lands before a gem revive is offered.
   */
  const questMissVisible = computed(() => questMissPending.value && !dailyAhead.value);

  /** True when a fired boss skill's card is queued and nothing higher-priority (death, item drop, habit miss, quest miss, a celebration) is. */
  const bossSkillVisible = computed(
    () =>
      bossSkillCurrent.value !== null &&
      !celebrating.value &&
      !isDead.value &&
      itemDropCurrent.value === null &&
      !dailyAhead.value &&
      !questMissPending.value,
  );

  /** True when a level-up's popup is waiting and nothing higher-priority (death, item drop, a miss, boss skill, a celebration) is. */
  const levelUpVisible = computed(
    () =>
      levelUpCurrent.value !== null &&
      !celebrating.value &&
      !isDead.value &&
      itemDropCurrent.value === null &&
      !dailyAhead.value &&
      !questMissPending.value &&
      bossSkillCurrent.value === null,
  );

  /**
   * True when the "Quests unlocked" popup is due with no level-up popup to
   * carry the news (whose Onward unlocks quests), and nothing higher-priority is up.
   */
  const questUnlockVisible = computed(
    () =>
      questUnlockPending(characterStore.character) &&
      levelUpCurrent.value === null &&
      !celebrating.value &&
      !isDead.value &&
      itemDropCurrent.value === null &&
      !dailyAhead.value &&
      !questMissPending.value &&
      bossSkillCurrent.value === null,
  );

  /** True when the "Talents unlocked" popup is due with no level-up popup to carry the news, and nothing higher-priority is up (it follows the quest popup). */
  const talentUnlockVisible = computed(
    () =>
      talentUnlockPending(characterStore.character) &&
      levelUpCurrent.value === null &&
      !questUnlockPending(characterStore.character) &&
      !celebrating.value &&
      !isDead.value &&
      itemDropCurrent.value === null &&
      !dailyAhead.value &&
      !questMissPending.value &&
      bossSkillCurrent.value === null,
  );

  /** Nothing above the shop's popups is up: no kill or level-up playing, no death, drop, miss, boss skill, level up or unlock. */
  const shopPopupClear = computed(
    () =>
      !celebrating.value &&
      levelUpCurrent.value === null &&
      !isDead.value &&
      itemDropCurrent.value === null &&
      !dailyAhead.value &&
      !questMissPending.value &&
      bossSkillCurrent.value === null &&
      !questUnlockPending(characterStore.character) &&
      !talentUnlockPending(characterStore.character),
  );

  /** True while a shop-enchanted item is on show and nothing higher-priority is up. */
  const enchantRevealVisible = computed(() => enchantRevealed.value !== null && shopPopupClear.value);

  /** True while a reroll's popup is waiting and nothing higher-priority is up. */
  const serviceDoneVisible = computed(() => serviceDone.value !== null && shopPopupClear.value);

  /** True while a rare-or-better item just bought (or a relic won) is on show and nothing higher-priority is up. A won relic follows its dungeon's won arena. */
  const boughtRevealVisible = computed(() => bought.value !== null && shopPopupClear.value && boughtLook.value === null);

  /** True while a look just bought is on show and nothing higher-priority is up. */
  const lookRevealVisible = computed(() => boughtLook.value !== null && shopPopupClear.value);

  /** True while a dungeon key just given is on show, after any item or look reveal. */
  const keyRevealVisible = computed(() => wonKey.value !== null && shopPopupClear.value && bought.value === null && boughtLook.value === null);

  /** Every popup a kill can bring is closed (or never came): the next boss may rise (useCelebration's release). */
  const killPopupsClosed = computed(() => shopPopupClear.value && wonKey.value === null);


  return { purseVisible, habitMissVisible, bossSkillVisible, questMissVisible, levelUpVisible, questUnlockVisible, talentUnlockVisible, enchantRevealVisible, serviceDoneVisible, boughtRevealVisible, lookRevealVisible, keyRevealVisible, shopPopupClear, killPopupsClosed };
}
