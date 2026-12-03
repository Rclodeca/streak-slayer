<script setup lang="ts">
import { FlaskConical, HandCoins, Lock, Shirt, Sword } from 'lucide-vue-next';
import { watch } from 'vue';
import { shopGateOpen, UNLOCK_LEVELS } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
import { useShopNews } from '../../composables/useShopNews';
import { useTabStore } from '../../store/tabStore';
import type { ShopSide } from '../../store/tabStore';
import ShopWares from './ShopWares.vue';
import ShopServices from './ShopServices.vue';
import ShopSupplies from './ShopSupplies.vue';
import ShopVault from './ShopVault.vue';

// Under the shopkeeper's scene (docs/mockups/shop-tab-3.html, A;
// docs/mockups/shop-wares.html): a plain Wares · Upgrades · Supplies · Looks
// switch, then that side's wares. The sides split by
// what's bought, not by coin: each price shows its own, gold or gems. A red dot
// marks a side with something new (useShopNews); showing a side clears it, and
// again if the week turns while it stays open. Upgrades and Looks are sealed
// under a lock until their UNLOCK_LEVELS level, and can't be tapped; Wares and
// Supplies open with the Shop itself.
const tabStore = useTabStore();
const shopNews = useShopNews();
const characterStore = useCharacterStore();
const SIDES: { id: ShopSide; label: string; icon: typeof Sword }[] = [
  { id: 'items', label: 'Wares', icon: Sword },
  { id: 'services', label: 'Upgrades', icon: HandCoins },
  { id: 'supplies', label: 'Supplies', icon: FlaskConical },
  { id: 'vault', label: 'Looks', icon: Shirt },
];

/** Whether `side` is still sealed: Wares and Supplies open with the Shop itself. */
function isSealed(side: ShopSide): boolean {
  if (side === 'items' || side === 'supplies') return false;
  return !shopGateOpen(characterStore.character, side === 'vault' ? 'looks' : 'services');
}

// A sealed side left selected (a new hero, or a way in from elsewhere) falls back to Wares.
watch(
  () => isSealed(tabStore.shopSide),
  (sealed) => {
    if (sealed) tabStore.selectShopSide('items');
  },
  { immediate: true },
);

watch(
  () => [tabStore.shopSide, shopNews.todayKey.value] as const,
  ([side]) => {
    if (!isSealed(side)) shopNews.see(side);
  },
  { immediate: true },
);
</script>

<template>
  <div class="shop-counter">
    <div class="shop-switch" role="tablist" aria-label="Wares, Upgrades, Supplies or Looks">
      <button
        v-for="side in SIDES"
        :key="side.id"
        type="button"
        role="tab"
        class="shop-side"
        :class="[`side-${side.id}`, { selected: tabStore.shopSide === side.id, sealed: isSealed(side.id) }]"
        :aria-selected="tabStore.shopSide === side.id"
        :disabled="isSealed(side.id)"
        :aria-label="isSealed(side.id) ? `${side.label}, opens at level ${UNLOCK_LEVELS[side.id === 'vault' ? 'looks' : 'services']}` : undefined"
        @click="tabStore.selectShopSide(side.id)"
      >
        <component :is="isSealed(side.id) ? Lock : side.icon" :size="15" aria-hidden="true" />{{ side.label }}
        <span v-if="shopNews.isNew(side.id)" class="side-new" role="img" aria-label="New" />
      </button>
    </div>
    <ShopWares v-if="tabStore.shopSide === 'items'" />
    <ShopServices v-else-if="tabStore.shopSide === 'services'" />
    <ShopSupplies v-else-if="tabStore.shopSide === 'supplies'" />
    <ShopVault v-else />
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.shop-counter {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.shop-switch {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 2px;
  padding: 3px;
}

.shop-side {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 0;
  min-height: 44px;
  padding: 4px 2px;
  border: 0;
  background: transparent;
  -webkit-tap-highlight-color: transparent;
}

.side-new {
  position: absolute;
  top: 5px;
  right: 8px;
  width: 10px;
  height: 10px;
}
</style>
