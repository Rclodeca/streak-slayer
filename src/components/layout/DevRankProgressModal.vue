<script setup lang="ts">
import { reactive } from 'vue';
import { rankForProgress, rankLine, rankProgressOf } from '../../game-engine';
import type { Habit } from '../../game-engine';
import { useHabitStore } from '../../store/habitStore';
import Modal from '../ui/Modal.vue';

// Temporary dev tool (cog menu): type a skill's rank progress and Set it, to
// patch an old save onto the rank progress rules. Setting it earns the ranks
// it reaches and never drops one, as completing and missing do. Remove this
// file and its AppMenu entry once the save is patched.
defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const habitStore = useHabitStore();
const typed = reactive<Record<string, string>>({});

function setProgress(habit: Habit) {
  const value = Math.floor(Number(typed[habit.id] ?? rankProgressOf(habit)));
  if (!Number.isFinite(value) || value < 0) return;
  const rankProgress = Math.max(value, rankLine(habit.rank ?? 0, habit.period));
  habitStore.updateHabit({ ...habit, rankProgress, rank: Math.max(habit.rank ?? 0, rankForProgress(rankProgress, habit.period)) });
  typed[habit.id] = String(rankProgress);
}
</script>

<template>
  <Modal :model-value="modelValue" title="Dev: rank progress" @update:model-value="emit('update:modelValue', $event)">
    <p class="dev-rank-note">Setting it earns the ranks it reaches. A rank never drops.</p>
    <div v-for="habit in habitStore.habits" :key="habit.id" class="dev-rank-row">
      <span class="dev-rank-name">{{ habit.name }} <small>rank {{ habit.rank ?? 0 }} · streak {{ habit.streakCount }}</small></span>
      <input v-model="typed[habit.id]" type="number" min="0" inputmode="numeric" :placeholder="String(rankProgressOf(habit))" :aria-label="`${habit.name} rank progress`" />
      <button type="button" @click="setProgress(habit)">Set</button>
    </div>
  </Modal>
</template>

<style scoped>
.dev-rank-note {
  margin: 0 0 0.75rem;
  font-size: 0.85rem;
}

.dev-rank-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
}

.dev-rank-name {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}

.dev-rank-name small {
  display: block;
  opacity: 0.7;
}

.dev-rank-row input {
  width: 4.5rem;
  min-height: 44px;
}

.dev-rank-row button {
  min-height: 44px;
  min-width: 44px;
}
</style>
