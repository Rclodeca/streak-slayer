<script setup lang="ts">
// A skill's edit form, inside its details popup (docs/mockups/habit-edit.html,
// A). The name and a daily's days change any time; Repeats and Difficulty
// only show while setupEditable (its first day, before the first check).
// Same fields and keys as the New habit popup.

import { computed, ref } from 'vue';
import { dailyPeriodKey, setupEditable } from '../../game-engine';
import type { Difficulty, Habit, Period } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useDebugClockStore } from '../../store/debugClockStore';
import DayPicker from './DayPicker.vue';
import { ALL_DAYS, dayCountLabel } from './weekdays';

const props = defineProps<{ habit: Habit }>();
const emit = defineEmits<{ done: [] }>();

const { editHabit } = useCombatActions();
const debugClockStore = useDebugClockStore();

const canSetUp = computed(() => setupEditable(props.habit, dailyPeriodKey(debugClockStore.now())));

const name = ref(props.habit.name);
const period = ref<Period>(props.habit.period);
const difficulty = ref<Difficulty>(props.habit.difficulty);
const days = ref<number[]>([...(props.habit.days ?? ALL_DAYS)]);

const periodOptions = computed<{ value: Period; label: string; hint: string }[]>(() => [
  { value: 'daily', label: 'Daily', hint: dayCountLabel(days.value) },
  { value: 'weekly', label: 'Weekly', hint: 'Every week' },
]);

const difficultyOptions: { value: Difficulty; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

function onSave() {
  editHabit(props.habit.id, { name: name.value, period: period.value, difficulty: difficulty.value, days: days.value });
  emit('done');
}
</script>

<template>
  <form class="edit-habit-form" @submit.prevent="onSave">
    <label class="field">
      <span class="field-label">Name</span>
      <input v-model="name" class="name-input" type="text" required />
    </label>

    <fieldset v-if="canSetUp" class="field">
      <legend class="field-label">Repeats</legend>
      <div class="cards two">
        <label v-for="opt in periodOptions" :key="opt.value" class="card" :class="{ selected: period === opt.value }">
          <input v-model="period" type="radio" name="edit-habit-period" :value="opt.value" />
          <span class="card-title">{{ opt.label }}</span>
          <span class="card-hint">{{ opt.hint }}</span>
        </label>
      </div>
      <DayPicker v-if="period === 'daily'" v-model="days" class="cadence-days" />
    </fieldset>

    <fieldset v-else-if="habit.period === 'daily'" class="field">
      <legend class="field-label">Days · {{ dayCountLabel(days) }}</legend>
      <DayPicker v-model="days" />
    </fieldset>

    <fieldset v-if="canSetUp" class="field">
      <legend class="field-label">Difficulty</legend>
      <div class="cards three">
        <label v-for="opt in difficultyOptions" :key="opt.value" class="card" :class="{ selected: difficulty === opt.value }">
          <input v-model="difficulty" type="radio" name="edit-habit-difficulty" :value="opt.value" />
          <span class="card-title">{{ opt.label }}</span>
        </label>
      </div>
      <p class="set-note">Set at the first check, or tomorrow.</p>
    </fieldset>

    <div class="edit-actions">
      <button type="submit" class="submit">Save</button>
      <button type="button" class="cancel-button" @click="emit('done')">Cancel</button>
    </div>
  </form>
</template>

<style scoped>
.cadence-days {
  margin-top: 0.5rem;
}

.edit-habit-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  border: none;
  min-width: 0;
}

.field-label {
  padding: 0;
  color: var(--text);
  font-size: 0.7rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.name-input {
  width: 100%;
  box-sizing: border-box;
  padding: 0.8rem 1rem;
  color: var(--text-h);
  font-family: inherit;
  font-size: 1.1rem;
}

.name-input:focus {
  outline: none;
}

.cards {
  display: grid;
  gap: 0.5rem;
}

.cards.two {
  grid-template-columns: repeat(2, 1fr);
}

.cards.three {
  grid-template-columns: repeat(3, 1fr);
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
}

.card input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.set-note {
  margin: 0.25rem 2px 0;
  color: var(--text);
  font-size: 0.8rem;
}

.edit-actions {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.edit-actions button {
  min-height: 44px;
}

.submit {
  padding: 0.8rem 1.2rem;
  background: var(--accent-bg);
  border-color: var(--accent-border);
  color: var(--text-h);
  font-size: 1.05rem;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.submit:hover {
  box-shadow: 0 0 16px -4px var(--accent);
}
</style>
