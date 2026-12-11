<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ArrowRight } from 'lucide-vue-next';
import { describeItemBonusParts, enchantTargets, overdriveTargets, rerollTargets } from '../../game-engine';
import type { Habit } from '../../game-engine';
import { TUNING } from '../../game-engine/constants/tuning';
import { pay } from '../../composables/useMoneyFlight';
import { useServices } from '../../composables/useServices';
import { useCharacterStore } from '../../store/characterStore';
import { useHabitStore } from '../../store/habitStore';
import RerollSkillRow from '../habits/RerollSkillRow.vue';
import { sortByDamageType } from '../habits/habitDisplay';
import Modal from '../ui/Modal.vue';
import StatIcon from '../ui/StatIcon.vue';
import { BOOST_STAT_ICON } from '../ui/statIcons';
import ServiceIntro from './ServiceIntro.vue';
import ShopItemLines from './ShopItemLines.vue';

// Where a service that needs a target asks for it: tap a skill (reroll,
// Overdrive) or a worn item (enchant), then confirm
// (docs/mockups/service-popups.html). Nothing is paid until the confirm, and
// a target that has gone by then buys nothing (useServices).
const props = defineProps<{ modelValue: boolean; service: 'reroll' | 'overdrive' | 'enchant' }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const characterStore = useCharacterStore();
const habitStore = useHabitStore();
const services = useServices();
const baseUrl = import.meta.env.BASE_URL;

const NAMES = { reroll: 'Reroll', overdrive: 'Overdrive', enchant: 'Enchant' } as const;

const pickedId = ref<string | null>(null);
watch(
  () => [props.modelValue, props.service],
  () => {
    pickedId.value = null;
  },
);

const skills = computed<Habit[]>(() => {
  if (props.service === 'enchant') return [];
  return props.service === 'reroll' ? rerollTargets(habitStore.habits) : overdriveTargets(habitStore.habits);
});
const groups = computed(() => [
  { label: 'Daily', habits: sortByDamageType(skills.value.filter((habit) => habit.period === 'daily')) },
  { label: 'Weekly', habits: sortByDamageType(skills.value.filter((habit) => habit.period === 'weekly')) },
]);
const items = computed(() => (props.service === 'enchant' ? enchantTargets(characterStore.character) : []));

const state = computed(() => services.state(props.service));
const picked = computed(() => (props.service === 'enchant' ? items.value.find((item) => item.id === pickedId.value) : skills.value.find((habit) => habit.id === pickedId.value)));

// The picked item's bonuses before and after, the ones enchanting changes (a drawback stays as it is).
const doubled = computed(() => {
  const item = items.value.find((candidate) => candidate.id === pickedId.value);
  if (!item) return [];
  const after = describeItemBonusParts(item, TUNING.DOUBLED_ITEM_MULTIPLIER);
  return describeItemBonusParts(item)
    .map((part, i) => ({ stat: part.stat, label: part.label, before: part.text, after: after[i].text }))
    .filter((row) => row.before !== row.after);
});

function toggle(id: string) {
  pickedId.value = pickedId.value === id ? null : id;
}

// The gold flies into the key before it is paid; the picker closes once it lands.
function confirm() {
  const target = picked.value;
  if (!target) return;
  const buy = () =>
    props.service === 'reroll' ? services.buyReroll(target.id) : props.service === 'overdrive' ? services.buyOverdrive(target.id) : services.buyEnchant(target.id);
  void pay('gold', state.value.price, buy).then((bought) => {
    if (bought) emit('update:modelValue', false);
  });
}
</script>

<template>
  <Modal :model-value="modelValue" purse sheet fit hide-close :title="NAMES[service]" max-width="520px" @update:model-value="emit('update:modelValue', $event)">
    <ServiceIntro :seal="service">
      <template v-if="service === 'reroll'"><b>New damage type</b> for one habit. Rank, streak and power stay.</template>
      <template v-else-if="service === 'overdrive'"><b>Upgrade a habit.</b> It can be used multiple times per period.</template>
      <template v-else><b>Double every bonus</b> on one worn item. Once per item.</template>
    </ServiceIntro>

    <template v-if="service !== 'enchant'">
      <div v-for="group in groups" :key="group.label" class="habit-group">
        <template v-if="group.habits.length">
          <h3 class="habit-group-title picker-group-title">{{ group.label }}</h3>
          <ul class="reroll-list">
            <RerollSkillRow v-for="habit in group.habits" :key="habit.id" :habit="habit" :selected="habit.id === pickedId" @pick="toggle(habit.id)" />
          </ul>
        </template>
      </div>
    </template>

    <template v-else>
      <h3 class="habit-group-title picker-group-title">Worn</h3>
      <ul class="reroll-list pick-items">
        <li v-for="item in items" :key="item.id">
          <button type="button" class="shop-ware-row item pick-row" :class="[`rarity-${item.rarity}`, { selected: item.id === pickedId }]" :aria-pressed="item.id === pickedId" @click="toggle(item.id)">
            <span class="pick" />
            <span class="shop-socket"><img class="shop-art" :src="`${baseUrl}sprites/${item.icon}.png`" alt="" /></span>
            <span class="shop-mid">
              <strong class="shop-name">{{ item.name }}</strong>
              <ShopItemLines :item="item" />
            </span>
          </button>
        </li>
      </ul>

      <div v-if="doubled.length" class="service-well doubled">
        <div class="service-well-cap">Bonuses doubled</div>
        <div v-for="row in doubled" :key="row.stat" class="doubled-row">
          <StatIcon :name="BOOST_STAT_ICON[row.stat]" :size="14" />
          <span class="doubled-label">{{ row.label }}</span>
          <span class="doubled-old">{{ row.before }}</span>
          <ArrowRight :size="14" class="doubled-arrow" />
          <b class="doubled-new">{{ row.after }}</b>
        </div>
      </div>
    </template>

    <button type="button" class="ok primary-button purchase" :disabled="!picked || state.status === 'short'" @click="confirm">
      <template v-if="!picked">{{ service === 'enchant' ? 'Pick an item' : 'Pick a habit' }}</template>
      <template v-else>
        {{ NAMES[service] }} <span class="picker-price" :class="{ short: state.status === 'short' }"><StatIcon name="gold" :size="13" />{{ state.price.toLocaleString('en-US') }}</span>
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

.pick-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 44px;
  padding: 7px 8px 7px 10px;
  text-align: left;
  cursor: pointer;
}

.shop-socket {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--rack-slot);
  height: var(--rack-slot);
  overflow: hidden;
}

.shop-art {
  width: var(--rack-art);
  height: var(--rack-art);
  max-width: none;
  image-rendering: pixelated;
}

.shop-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.pick {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
}

.doubled-row {
  display: grid;
  grid-template-columns: auto 1fr auto auto auto;
  align-items: center;
  gap: 4px 8px;
  font-variant-numeric: tabular-nums;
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
