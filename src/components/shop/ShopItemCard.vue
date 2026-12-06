<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';
import { Pin, TriangleAlert } from 'lucide-vue-next';
import { maxEquipSlots } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
import ItemSparks from '../ui/ItemSparks.vue';
import Modal from '../ui/Modal.vue';
import ShopBuyButton from './ShopBuyButton.vue';
import ShopItemLines from './ShopItemLines.vue';

// A shop item opened from its tile, weekly or permanent
// (docs/mockups/shop-permanent.html, C): a bottom sheet as tall as it needs,
// the art beside its name, what it does, then Close and Buy. The Wares side
// says what Buy does (useShop: worn at once with a slot open, else the drop
// popup's Replace) and closes it. There's no × (Cancel, a tap outside and a drag
// down close it). A weekly item (`pinnable`) has a pin key in the top right
// (docs/mockups/shop-pin-4.html, B with lines): pinned, it stays in the weekly
// shop through restocks and new weeks until unpinned or bought. `canPin` is
// false when the limit is reached.
const props = defineProps<{ item: ItemDef | null; price: number; state: 'buy' | 'short' | 'owned' | 'sold'; pinnable?: boolean; pinned?: boolean; canPin?: boolean }>();
const emit = defineEmits<{ buy: []; close: []; pin: [pinned: boolean] }>();
const baseUrl = import.meta.env.BASE_URL;

const LABELS = { owned: 'Owned', sold: 'Out of stock' } as const;
const note = computed(() => {
  if (props.state === 'owned') return 'You wear this.';
  return undefined;
});

// Pinning stamps the pin down and pops lines off it; unpinning is quiet.
const pop = ref(false);
let popTimer: ReturnType<typeof setTimeout> | undefined;
async function togglePin() {
  const pinning = !props.pinned;
  emit('pin', pinning);
  if (!pinning) return;
  clearTimeout(popTimer);
  pop.value = false;
  await nextTick();
  pop.value = true;
  popTimer = setTimeout(() => (pop.value = false), 500);
}
onBeforeUnmount(() => clearTimeout(popTimer));

// With every slot full, Buy leads to Make room (docs/mockups/make-room-fixes.html, 3):
// say so before the tap.
const characterStore = useCharacterStore();
const gearFull = computed(
  () => (props.state === 'buy' || props.state === 'short') && characterStore.character.equippedItemIds.length >= maxEquipSlots(characterStore.character),
);
</script>

<template>
  <Modal :model-value="item !== null" purse sheet fit hide-close max-width="460px" @update:model-value="emit('close')">
    <div v-if="item" class="shop-card" :class="`rarity-${item.rarity}`">
      <button
        v-if="pinnable"
        type="button"
        class="pin-key"
        :class="{ pinned, pop }"
        :disabled="!pinned && !canPin"
        :aria-pressed="!!pinned"
        :aria-label="pinned ? 'Unpin from the weekly shop' : 'Pin to the weekly shop'"
        @click="togglePin"
      >
        <Pin :size="20" aria-hidden="true" />
        <span class="pin-lines" aria-hidden="true"><i v-for="n in 6" :key="n" :style="{ '--a': `${(n - 1) * 60 + 20}deg` }" /></span>
      </button>
      <span class="shop-socket card-socket"><ItemSparks :rarity="item.rarity" /><img class="card-art" :src="`${baseUrl}sprites/${item.icon}.png`" alt="" /></span>
      <strong class="shop-name">{{ item.name }}</strong>
      <span class="card-tags">
        <span class="card-rarity">{{ item.rarity }}</span>
        <span v-if="pinned" class="card-pinned" :class="{ pop }"><Pin :size="11" aria-hidden="true" />Pinned</span>
      </span>
      <div class="card-lines"><ShopItemLines :item="item" /></div>
      <p v-if="note" class="card-note">{{ note }}</p>
      <p v-if="pinnable && !pinned && !canPin" class="card-note">Pin limit reached · unpin another item first</p>
      <p v-if="gearFull" class="gear-full-note"><TriangleAlert :size="13" aria-hidden="true" />Gear full · scrap an item after buying</p>
      <div class="offer-acts">
        <ShopBuyButton verb="Buy" :price="price" :buyable="state === 'buy'" :short="state === 'short'" :label="state === 'owned' || state === 'sold' ? LABELS[state] : undefined" @buy="emit('buy')" />
        <button type="button" class="drop-button offer-cancel" @click="emit('close')">Cancel</button>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
/* Base layout only, as ItemDropPopup's offer; the Pixel-cut look is in themes/ashen.scss.
   The art at 3 device px per art pixel on a 1x screen, as the drop popup's. */
.shop-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.card-tags {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.card-pinned {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.card-pinned svg,
.pin-key.pinned svg {
  transform: rotate(35deg);
}

.card-pinned :deep(path),
.pin-key.pinned :deep(path) {
  fill: currentColor;
}

/* The pin key: the top right corner of the sheet, a 44px tap box. */
.pin-key {
  position: absolute;
  top: -10px;
  right: -12px;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
}

/* Pinning: the pin stamps down and tips over, the tag fades in, six short lines jump off it. */
.pin-key.pop svg {
  animation: pin-stamp 0.2s cubic-bezier(0.3, 1.4, 0.5, 1);
}

.card-pinned.pop {
  animation: pin-tag 0.18s 0.06s both;
}

.pin-lines {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 0;
  height: 0;
  pointer-events: none;
}

.pin-lines i {
  position: absolute;
  left: -1px;
  top: -3.5px;
  width: 2px;
  height: 7px;
  opacity: 0;
}

.pin-key.pop .pin-lines i {
  animation: pin-line 0.24s 0.05s steps(4) both;
}

@keyframes pin-stamp {
  0% { transform: translateY(-7px) rotate(0) scale(1.25); }
  55% { transform: translateY(1px) rotate(35deg) scale(0.94); }
  100% { transform: translateY(0) rotate(35deg) scale(1); }
}

@keyframes pin-tag {
  from { opacity: 0; transform: translateY(3px); }
  to { opacity: 1; transform: none; }
}

@keyframes pin-line {
  0% { opacity: 1; transform: rotate(var(--a)) translateY(-9px) scaleY(0.4); }
  60% { opacity: 1; }
  100% { opacity: 0; transform: rotate(var(--a)) translateY(-26px) scaleY(1); }
}

@media (prefers-reduced-motion: reduce) {
  .pin-key.pop svg,
  .pin-key.pop .pin-lines i,
  .card-pinned.pop {
    animation: none;
  }
}

.card-socket {
  position: relative;
  display: grid;
  place-items: center;
  width: 120px;
  height: 120px;
  margin-bottom: 8px;
}

.card-art {
  --rim: color-mix(in srgb, var(--rarity) 55%, #000);
  width: 96px;
  height: 96px;
  max-width: none;
  image-rendering: pixelated;
  filter:
    drop-shadow(2px 0 0 var(--rim))
    drop-shadow(-2px 0 0 var(--rim))
    drop-shadow(0 2px 0 var(--rim))
    drop-shadow(0 -2px 0 var(--rim))
    drop-shadow(0 0 6px color-mix(in srgb, var(--rarity) 45%, transparent));
}

.card-lines {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  margin-top: 6px;
}

.card-lines :deep(.shop-bonuses) {
  justify-content: center;
}

.drop-button {
  display: block;
  width: 100%;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-h);
}

.offer-acts {
  align-self: stretch;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 1rem;
}

.offer-acts > * {
  width: 100%;
  min-height: 48px;
}

.card-note {
  margin: 6px 0 0;
}

.gear-full-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 10px 0 0;
}

.gear-full-note + .offer-acts {
  margin-top: 8px;
}
</style>
