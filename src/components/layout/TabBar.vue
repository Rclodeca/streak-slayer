<script setup lang="ts">
import { computed, watch } from 'vue';
import { Anvil, Lock, ScrollText, Store, Sword, UserRound } from 'lucide-vue-next';
import { dailyPeriodKey, dayOfWeekIndex, isDueOn, periodKeyFor, questsOpen, shopGateOpen, talentsOpen } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugClockStore } from '../../store/debugClockStore';
import { useHabitStore } from '../../store/habitStore';
import { useQuestStore } from '../../store/questStore';
import { useSkinUnveilStore } from '../../store/skinUnveilStore';
import { useHintStore } from '../../store/hintStore';
import { useTabStore } from '../../store/tabStore';
import { useShopNews } from '../../composables/useShopNews';
import { useRuneNews } from '../../composables/useRuneNews';
import { useItemNews } from '../../composables/useItemNews';
import { useSkins } from '../../composables/useSkins';

// The phone's bottom bar (docs/mockups/pixel-tabs-final.html): which list
// shows under the stage. Quests counts what's due today or overdue. The Shop
// took Trials' place; Trials, with its claim count,
// is the stage's Trials button now (AppShell). The gain popup floats just above the bar. The Shop wears a pip while a side
// of it has something new (useShopNews). Talents wears the same dot
// from a new rune until the player looks at Talents, bought or not (useRuneNews), and Hero
// from a new item until the player has been to the Hero tab (useItemNews), or a new
// home base or hero look waiting to play in there (useSkinUnveil; a hero look seen
// on the stage first has played). An arena gets no dot: it plays on Habits or Tasks,
// whose tabs carry counts. Tasks wears the dot from its unlock until the new
// task hint is seen (QuestSection). Skills counts the good skills still to do today: the
// dailies that are due and unchecked, and on a Sunday (the last day of the
// Monday-start week) the unchecked weeklies too. Sealed (before their UNLOCK_LEVELS
// level) Quests, Shop and Talents each
// grey out under a lock, with no badges, and can't be tapped. Once open they stay open.
const tabStore = useTabStore();
const characterStore = useCharacterStore();
const questStore = useQuestStore();
const habitStore = useHabitStore();
const debugClockStore = useDebugClockStore();
const runeNews = useRuneNews();
const shopNews = useShopNews();
const itemNews = useItemNews();
const unveilStore = useSkinUnveilStore();
const skins = useSkins();
const hintStore = useHintStore();
const lookNew = computed(() => tabStore.tab !== 'hero' && !!(unveilStore.pending.home || unveilStore.pending[skins.heroClass.value]));

const TABS = [
  { id: 'skills', label: 'Habits', icon: Sword },
  { id: 'quests', label: 'Tasks', icon: ScrollText },
  { id: 'shop', label: 'Shop', icon: Store },
  { id: 'talents', label: 'Talents', icon: Anvil },
  { id: 'hero', label: 'Hero', icon: UserRound },
] as const;

const questsSealed = computed(() => !questsOpen(characterStore.character));
const shopSealed = computed(() => !shopGateOpen(characterStore.character, 'shop'));
const talentsSealed = computed(() => !talentsOpen(characterStore.character));
/** Whether a tab is greyed out under its lock. */
function isSealed(id: (typeof TABS)[number]['id']): boolean {
  return (id === 'quests' && questsSealed.value) || (id === 'shop' && shopSealed.value) || (id === 'talents' && talentsSealed.value);
}
// A sealed tab left selected (a new hero after a reset) falls back to Skills
// rather than leaving its seal up with no way to tap it.
watch(
  () => TABS.find((tab) => tab.id === tabStore.tab && isSealed(tab.id)),
  (sealed) => {
    if (sealed) tabStore.select('skills');
  },
);
const todayKey = computed(() => dailyPeriodKey(debugClockStore.now()));
// dueDateKey is YYYY-MM-DD, so it compares as text; a quest with no deadline is never due.
const dueCount = computed(
  () => questStore.quests.filter((quest) => !quest.doneDayKey && (quest.overdue || (!!quest.dueDateKey && quest.dueDateKey <= todayKey.value))).length,
);
const skillsLeft = computed(() => {
  const now = debugClockStore.now();
  const sunday = dayOfWeekIndex(now) === 6;
  return habitStore.habits.filter(
    (habit) =>
      !habit.isBad &&
      (habit.period === 'daily' || sunday) &&
      isDueOn(habit, now) &&
      habit.lastCompletedPeriodKey !== periodKeyFor(habit.period, now),
  ).length;
});
</script>

<template>
  <div class="tab-bar" role="tablist" aria-label="Lists">
    <button
      v-for="tab in TABS"
      :key="tab.id"
      type="button"
      role="tab"
      class="tab"
      :class="[`tab-${tab.id}`, { selected: tabStore.tab === tab.id, sealed: isSealed(tab.id) }]"
      :aria-selected="tabStore.tab === tab.id"
      :disabled="isSealed(tab.id)"
      @click="tabStore.select(tab.id)"
    >
      <component :is="tab.icon" :size="21" class="tab-icon" />
      <span class="tab-label">{{ tab.label }}</span>
      <Lock v-if="isSealed(tab.id)" :size="12" class="tab-lock" aria-hidden="true" />
      <span v-else-if="tab.id === 'skills' && skillsLeft" class="tab-count" aria-label="Left to do today"><span>{{ skillsLeft }}</span></span>
      <span v-else-if="tab.id === 'quests' && dueCount" class="tab-count"><span>{{ dueCount }}</span></span>
      <span v-else-if="tab.id === 'quests' && !hintStore.seen.addTask" class="tab-new" role="img" aria-label="Something new in Tasks"><span /></span>
      <span v-else-if="tab.id === 'shop' && shopNews.any.value" class="tab-new" role="img" aria-label="Something new in the shop"><span /></span>
      <span v-else-if="tab.id === 'talents' && runeNews.isNew.value" class="tab-new" role="img" aria-label="A new rune"><span /></span>
      <span v-else-if="tab.id === 'hero' && itemNews.isNew.value" class="tab-new" role="img" aria-label="A new item"><span /></span>
      <span v-else-if="tab.id === 'hero' && lookNew" class="tab-new" role="img" aria-label="A new look"><span /></span>
    </button>
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. The bar runs
   under an iPhone's home bar, its tabs clear of it (the safe-area inset, real
   with index.html's viewport-fit=cover), and keeps a little air under its
   labels on phones without one. */
.tab-bar {
  position: relative;
  display: flex;
  padding: 0 6px max(14px, env(safe-area-inset-bottom, 0px));
  background: var(--bg);
  border-top: 1px solid var(--border);
}

.tab {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 58px;
  padding: 3px 0 0;
  background: none;
  border: 0;
  border-radius: 0;
  color: var(--text);
  font-size: 0.7rem;
  -webkit-tap-highlight-color: transparent;
}

.tab.selected {
  color: var(--text-h);
}

/* The badges ride the icon's top-right corner. */
.tab-lock,
.tab-count,
.tab-new {
  position: absolute;
  top: 6px;
  left: calc(50% + 7px);
}

.tab-count {
  min-width: 16px;
  font-size: 0.7rem;
  font-weight: 700;
  line-height: 16px;
}
</style>
