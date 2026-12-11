<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Minus, Plus } from 'lucide-vue-next';
import { FREEZE, addDaysToDayKey, formatDayKey, freezeCost, weekStartOf } from '../../game-engine';
import type { Habit } from '../../game-engine';
import { pay } from '../../composables/useMoneyFlight';
import { useVault } from '../../composables/useVault';
import { useAccountStore } from '../../store/accountStore';
import { useHabitStore } from '../../store/habitStore';
import RerollSkillRow from '../habits/RerollSkillRow.vue';
import { sortByDamageType } from '../habits/habitDisplay';
import Modal from '../ui/Modal.vue';
import StatIcon from '../ui/StatIcon.vue';
import { WEEKDAY_LETTERS } from '../habits/weekdays';
import ServiceIntro from './ServiceIntro.vue';

// Where a streak freeze is set up, for one skill: tap the skill, then when it
// starts and how long it lasts. It's bought ahead, never for a period under
// way: a daily from tomorrow, by the day (1 to FREEZE.maxDays); a weekly from
// next week, by the week (1 to FREEZE.maxWeeks). Periods that skill already
// has frozen aren't charged again. Nothing is paid until the confirm
// (docs/mockups/service-popups.html).
defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const accountStore = useAccountStore();
const habitStore = useHabitStore();
const vault = useVault();

// Bad habits never miss on their own, so only skills can be frozen.
const skills = computed(() => habitStore.habits.filter((habit) => !habit.isBad));
const groups = computed(() => [
  { label: 'Daily', habits: sortByDamageType(skills.value.filter((habit) => habit.period === 'daily')) },
  { label: 'Weekly', habits: sortByDamageType(skills.value.filter((habit) => habit.period === 'weekly')) },
]);

const pickedId = ref<string | null>(null);
const picked = computed<Habit | undefined>(() => skills.value.find((habit) => habit.id === pickedId.value));
const weekly = computed(() => picked.value?.period === 'weekly');

// `lead` counts days ahead for a daily, weeks ahead for a weekly; `count` days or weeks.
const lead = ref(1);
const count = ref(1);
watch(pickedId, () => {
  lead.value = 1;
  count.value = 1;
});
const maxLead = computed(() => (weekly.value ? FREEZE.maxLeadWeeks : FREEZE.maxLeadDays));
const maxCount = computed(() => (weekly.value ? FREEZE.maxWeeks : FREEZE.maxDays));

const fromDayKey = computed(() =>
  weekly.value ? addDaysToDayKey(weekStartOf(vault.todayKey.value), 7 * lead.value) : addDaysToDayKey(vault.todayKey.value, lead.value),
);
const cost = computed(() => (picked.value ? freezeCost(picked.value, fromDayKey.value, count.value) : 0));
const short = computed(() => accountStore.account.gems < cost.value);

const startLabel = computed(() => {
  const date = formatDayKey(fromDayKey.value, true);
  if (weekly.value) return lead.value === 1 ? `Next week · ${date}` : `Week of ${formatDayKey(fromDayKey.value)}`;
  return lead.value === 1 ? `Tomorrow · ${date}` : date;
});
const countLabel = computed(() => {
  const unit = weekly.value ? 'week' : 'day';
  return count.value === 1 ? `1 ${unit}` : `${count.value} ${unit}s`;
});

// The strip under the steppers: the days (a daily) or weeks (a weekly) around
// the freeze, lit where it lands, dim where this skill is frozen already.
const frozenKeys = computed(() => picked.value?.frozenDayKeys ?? []);
const strip = computed(() => {
  if (!picked.value) return [];
  const today = vault.todayKey.value;
  if (weekly.value) {
    const nextWeek = addDaysToDayKey(weekStartOf(today), 7);
    return Array.from({ length: 6 }, (_, w) => {
      const key = addDaysToDayKey(nextWeek, 7 * w);
      return { key, top: 'wk', day: Number(key.slice(8)), lit: w >= lead.value - 1 && w < lead.value - 1 + count.value, was: frozenKeys.value.includes(key) };
    });
  }
  const first = Math.max(1, lead.value - 3);
  return Array.from({ length: 7 }, (_, i) => {
    const key = addDaysToDayKey(today, first + i);
    const [year, month, day] = key.split('-').map(Number);
    return { key, top: WEEKDAY_LETTERS[(new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7], day, lit: first + i >= lead.value && first + i < lead.value + count.value, was: frozenKeys.value.includes(key) };
  });
});
// Part of what's asked for is frozen already, so it isn't charged again.
const overlaps = computed(() => {
  const days = weekly.value ? count.value * 7 : count.value;
  return Array.from({ length: days }, (_, i) => addDaysToDayKey(fromDayKey.value, i)).some((key) => frozenKeys.value.includes(key));
});

function toggle(id: string) {
  pickedId.value = pickedId.value === id ? null : id;
}

// The gems fly into the key before they are paid; the picker closes once they land.
function confirm() {
  const habit = picked.value;
  if (!habit) return;
  const from = fromDayKey.value;
  const days = count.value;
  void pay('gems', cost.value, () => vault.buyFreeze(habit.id, from, days)).then((bought) => {
    if (bought) emit('update:modelValue', false);
  });
}
</script>

<template>
  <Modal :model-value="modelValue" purse sheet fit hide-close title="Streak freeze" max-width="520px" @update:model-value="emit('update:modelValue', $event)">
    <ServiceIntro seal="freeze"><b>Rest one habit</b> on the days you set. No miss, no streak gained.</ServiceIntro>

    <div v-for="group in groups" :key="group.label" class="habit-group">
      <template v-if="group.habits.length">
        <h3 class="habit-group-title picker-group-title">{{ group.label }}</h3>
        <ul class="reroll-list">
          <RerollSkillRow v-for="habit in group.habits" :key="habit.id" :habit="habit" :selected="habit.id === pickedId" streak @pick="toggle(habit.id)" />
        </ul>
      </template>
    </div>

    <div v-if="picked" class="service-well freeze-well">
      <div class="freeze-step freeze-start">
        <span class="freeze-label">Starts</span>
        <button type="button" class="less" :disabled="lead <= 1" aria-label="Sooner" @click="lead--"><Minus :size="18" /></button>
        <span class="freeze-value">{{ startLabel }}</span>
        <button type="button" class="more" :disabled="lead >= maxLead" aria-label="Later" @click="lead++"><Plus :size="18" /></button>
      </div>

      <div class="freeze-step freeze-days">
        <span class="freeze-label">For</span>
        <button type="button" class="less" :disabled="count <= 1" aria-label="Shorter" @click="count--"><Minus :size="18" /></button>
        <span class="freeze-value">{{ countLabel }}</span>
        <button type="button" class="more" :disabled="count >= maxCount" aria-label="Longer" @click="count++"><Plus :size="18" /></button>
      </div>

      <div class="freeze-strip" :class="{ weekly }" aria-hidden="true">
        <span v-for="cell in strip" :key="cell.key" class="freeze-cell" :class="{ lit: cell.lit, was: cell.was && !cell.lit }">{{ cell.top }}<b>{{ cell.day }}</b></span>
      </div>
      <p v-if="overlaps" class="freeze-note">Frozen days already paid are free.</p>
    </div>

    <button type="button" class="ok primary-button purchase" :disabled="!picked || cost === 0 || short" @click="confirm">
      <template v-if="!picked">Pick a habit</template>
      <template v-else-if="cost === 0">Already frozen</template>
      <template v-else>
        Freeze <span class="picker-price gems" :class="{ short }" :aria-label="`${cost} gems`"><StatIcon name="gems" :size="13" />{{ cost.toLocaleString('en-US') }}</span>
      </template>
    </button>
    <button type="button" class="cancel-button picker-cancel" @click="emit('update:modelValue', false)">Cancel</button>
  </Modal>
</template>

<style scoped>
.habit-group {
  margin-top: 0.75rem;
}

.reroll-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.freeze-step {
  display: grid;
  grid-template-columns: 3.5rem 44px 1fr 44px;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.freeze-start {
  margin-top: 0;
}

.freeze-strip {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  margin-top: 10px;
}

.freeze-strip.weekly {
  grid-template-columns: repeat(6, 1fr);
}

.freeze-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 4px 0 5px;
}

.freeze-note {
  margin: 8px 0 0;
  text-align: center;
}

.freeze-step button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
}

.freeze-value {
  text-align: center;
  font-weight: 700;
}

.ok {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  margin-top: 14px;
}

.picker-price {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

/* Cancel under the buy key, in stone, as the shop item's sheet. */
.picker-cancel {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 8px;
}
</style>
