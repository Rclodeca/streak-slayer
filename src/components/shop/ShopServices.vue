<script setup lang="ts">
import { computed, ref } from 'vue';
import { HandCoins } from 'lucide-vue-next';
import { MAX_EQUIP_SLOTS, SERVICE_DEFS, SERVICE_GATE, UNLOCK_LEVELS, maxEquipSlots } from '../../game-engine';
import type { ServiceId } from '../../game-engine';
import { pay } from '../../composables/useMoneyFlight';
import { useServices } from '../../composables/useServices';
import { useCharacterStore } from '../../store/characterStore';
import SectionTitle from '../ui/SectionTitle.vue';
import ShopServiceCard from './ShopServiceCard.vue';
import ShopServicePicker from './ShopServicePicker.vue';

// The Upgrades side (docs/mockups/services-rotation.html): work done at once,
// to a skill, a worn item or the hero. The four gold upgrades (Item slots,
// Overdrive, Reroll, Enchant), each on a card with its scene and its next
// price. A card whose upgrade isn't open yet is sealed, its button reading the
// level it opens at (SERVICE_GATE). The streak freeze and the Gold Pouch are on Supplies.
const characterStore = useCharacterStore();
const services = useServices();

// A slot buys in one tap, the others ask for a target first. With nothing to
// work on (no habits, nothing worn) the price shows greyed, like a potion with
// nothing to cure.
const pickerService = ref<'reroll' | 'overdrive' | 'enchant' | null>(null);
const pickerOpen = computed({
  get: () => pickerService.value !== null,
  set: (open) => {
    if (!open) pickerService.value = null;
  },
});

/** A sealed upgrade's button: the level it opens at. */
function sealedLabel(status: string, id: ServiceId): string | undefined {
  return status === 'sealed' ? `Level ${UNLOCK_LEVELS[SERVICE_GATE[id]]}` : undefined;
}

const cards = computed(() =>
  SERVICE_DEFS.map((def) => {
    const state = services.state(def.id);
    const label = sealedLabel(state.status, def.id) ?? (state.status === 'maxed' ? 'Full' : undefined);
    const slots = maxEquipSlots(characterStore.character);
    const change = def.id === 'slot' && slots < MAX_EQUIP_SLOTS ? `${slots} → ${slots + 1} slots` : undefined;
    return { ...def, price: state.price, buyable: state.status === 'buy', short: state.status === 'short', sealed: state.status === 'sealed', label, change };
  }),
);

function onService(id: ServiceId) {
  if (id === 'slot') void pay('gold', services.state('slot').price, () => services.buySlot());
  else pickerService.value = id;
}

</script>

<template>
  <div class="shop-wares">
    <SectionTitle title="Upgrades"><HandCoins :size="20" class="section-icon" /></SectionTitle>
    <ShopServiceCard
      v-for="card in cards"
      :id="card.id"
      :key="card.id"
      :name="card.name"
      :text="card.effect"
      :price="card.price"
      :buyable="card.buyable"
      :short="card.short"
      :sealed="card.sealed"
      :label="card.label"
      :change="card.change"
      @buy="onService(card.id)"
    />

    <ShopServicePicker v-if="pickerService" v-model="pickerOpen" :service="pickerService" />
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.shop-wares,
.shop-rows {
  display: flex;
  flex-direction: column;
}

.shop-wares {
  gap: 12px;
}

.shop-rows {
  gap: 6px;
}
</style>
