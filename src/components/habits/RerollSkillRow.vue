<script setup lang="ts">
import { computed } from 'vue';
import { dailyPeriodKey, formatCompact, habitDamageBreakdown } from '../../game-engine';
import type { Habit } from '../../game-engine';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugClockStore } from '../../store/debugClockStore';
import { useHabitStore } from '../../store/habitStore';
import StatIcon from '../ui/StatIcon.vue';
import { DAMAGE_TYPE_ICON } from '../ui/statIcons';
import { DAMAGE_TYPE_COLORS } from './damageTypeColors';
import { MIN_STREAK_SHOWN, powerFill, rankNumeral } from './habitDisplay';
import SkillSigil from './SkillSigil.vue';

// A skill row for the upgrade popups (Reroll, Overdrive, Streak Freeze;
// docs/mockups/service-popups.html): the Skills tab's card end, the hit over
// the PWR bar, with a check where the strike button would be. `streak` adds
// the streak under the name, for the Freeze.
const props = defineProps<{ habit: Habit; selected: boolean; streak?: boolean }>();
defineEmits<{ pick: [] }>();

const characterStore = useCharacterStore();
const bossStore = useBossStore();
const habitStore = useHabitStore();
const debugClockStore = useDebugClockStore();

const effectiveDamage = computed(
  () =>
    habitDamageBreakdown(characterStore.character, props.habit, habitStore.habits, bossStore.boss, dailyPeriodKey(debugClockStore.now()))
      .effectiveDamage,
);

const rank = computed(() => props.habit.rank ?? 0);
const powerLabel = computed(() => (rank.value ? `Rank ${rankNumeral(rank.value)}` : 'Unranked'));
const showStreak = computed(() => props.habit.streakCount >= MIN_STREAK_SHOWN);
const hasSigil = computed(() => !!(props.habit.isSpecial || props.habit.isUlt));
const nameHead = computed(() => props.habit.name.slice(0, props.habit.name.lastIndexOf(' ') + 1));
const nameTail = computed(() => props.habit.name.slice(nameHead.value.length));
</script>

<template>
  <li>
    <button
      type="button"
      class="habit-item reroll-row"
      :class="{ bad: habit.isBad, selected }"
      :style="{ '--c': DAMAGE_TYPE_COLORS[habit.damageType] }"
      :aria-pressed="selected"
      @click="$emit('pick')"
    >
      <span class="pick" />
      <span class="title">
        <span v-if="hasSigil" class="name">{{ nameHead }}<span class="name-end">{{ nameTail }}<SkillSigil :habit="habit" /></span></span>
        <span v-else class="name">{{ habit.name }}</span>
        <span v-if="streak" class="streak-note" :class="{ none: !showStreak }">
          <template v-if="showStreak"><StatIcon name="streak" :size="11" />{{ habit.streakCount }}d streak</template>
          <template v-else>No streak</template>
        </span>
      </span>
      <span class="end">
        <span class="hit"><StatIcon :name="DAMAGE_TYPE_ICON[habit.damageType]" :size="12" /><b>{{ formatCompact(effectiveDamage) }}</b></span>
        <span class="power" role="img" :aria-label="powerLabel"><span class="power-bar"><i :style="{ width: powerFill(rank) }" /></span></span>
      </span>
    </button>
  </li>
</template>

<style scoped>
.reroll-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 54px;
  padding: 6px 12px 6px 10px;
  text-align: left;
  color: inherit;
  cursor: pointer;
}

/* The check, where the main list has the strike button. */
.pick {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
}

.title {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.name {
  overflow-wrap: break-word;
}

.name-end {
  display: inline-block;
}

.sigil {
  margin-left: 0.4em;
}

.streak-note {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

/* The card's right end, as on the Skills tab. */
.end {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex-shrink: 0;
  white-space: nowrap;
  font-variant-numeric: lining-nums tabular-nums;
}

.hit {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
</style>
