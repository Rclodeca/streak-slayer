<script setup lang="ts">
import { computed } from 'vue';
import type { DamageType } from '../../game-engine';
import { TUNING } from '../../game-engine/constants/tuning';
import { ArrowRight } from 'lucide-vue-next';
import { useModalPriority } from '../../composables/useModalPriority';
import { useServices } from '../../composables/useServices';
import { DAMAGE_TYPE_COLORS } from '../habits/damageTypeColors';
import Modal from '../ui/Modal.vue';
import StatIcon from '../ui/StatIcon.vue';
import type { StatIconName } from '../ui/statIcons';

// What an upgrade just did, once the picker has closed, under its seal
// (docs/mockups/ui-consistency.html, 1A): a reroll, the skill and its old and
// new damage type; Overdrive, how often the skill can now be used; Item slots, the old
// count and the new (and the item worn in it, from the drop popup). Mounted
// once in AppShell beside the enchant reveal; useServices holds it.
const { done, dismissDone } = useServices();
const { serviceDoneVisible } = useModalPriority();
const baseUrl = import.meta.env.BASE_URL;
const TITLES = { reroll: 'Rerolled', overdrive: 'Overdrive', slot: 'Item slots' } as const;
const title = computed(() => (done.value ? TITLES[done.value.id] : ''));

const DAMAGE_TYPES: Record<DamageType, { label: string; icon: StatIconName }> = {
  physical: { label: 'Physical', icon: 'physical' },
  magic: { label: 'Magic', icon: 'magic' },
  healing: { label: 'Healing', icon: 'healing' },
  trueDamage: { label: 'True damage', icon: 'true' },
};
</script>

<template>
  <Modal :model-value="serviceDoneVisible" :dismissible="false" :title="title" max-width="420px">
    <div v-if="done" class="service-done">
      <img class="service-done-seal" :src="`${baseUrl}sprites/services/${done.id}.png`" alt="" />
      <template v-if="done.id === 'reroll'">
        <p class="service-done-name">{{ done.habitName }}</p>
        <p class="service-done-change">
          <span class="service-done-type old" :style="{ '--c': DAMAGE_TYPE_COLORS[done.from] }"><StatIcon :name="DAMAGE_TYPES[done.from].icon" :size="15" />{{ DAMAGE_TYPES[done.from].label }}</span>
          <ArrowRight :size="16" />
          <span class="service-done-type new" :style="{ '--c': DAMAGE_TYPE_COLORS[done.to] }"><StatIcon :name="DAMAGE_TYPES[done.to].icon" :size="15" />{{ DAMAGE_TYPES[done.to].label }}</span>
        </p>
      </template>
      <p v-else-if="done.id === 'overdrive'" class="service-done-line">
        <b>{{ done.habitName }}</b> can now be used up to {{ 1 + TUNING.OVERDRIVE_MAX_EXTRA_USES }} times per {{ done.period === 'daily' ? 'day' : 'week' }}
      </p>
      <template v-else>
        <p class="service-done-change">
          <span class="service-done-count old">{{ done.from }}</span>
          <ArrowRight :size="16" />
          <span class="service-done-count new">{{ done.to }} slots</span>
        </p>
        <p v-if="done.wearing" class="service-done-worn">Wearing {{ done.wearing }}</p>
      </template>
      <button type="button" class="ok primary-button" @click="dismissDone">Onward</button>
    </div>
  </Modal>
</template>

<style scoped>
.service-done {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  text-align: center;
}

/* The 32x32 seal at 2 CSS px per art pixel. */
.service-done-seal {
  width: 64px;
  height: 64px;
  image-rendering: pixelated;
  margin-bottom: 4px;
}

.service-done-name,
.service-done-change {
  margin: 0;
}

.service-done-name {
  font-family: var(--serif);
  font-weight: 700;
  font-size: 1.1rem;
}

.service-done-change {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin: 4px 0;
  font-weight: 700;
}

.service-done-type {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
}

.service-done-line {
  margin: 0;
}

.service-done-count {
  padding: 7px 12px;
}

.service-done-worn {
  margin: 0;
}

.ok {
  display: block;
  width: 100%;
  margin-top: 0.75rem;
}
</style>
