<script setup lang="ts">
import { computed } from 'vue';
import { characterGold } from '../../game-engine';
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
// popup's Replace) and closes it.
const props = defineProps<{ item: ItemDef | null; price: number; state: 'buy' | 'short' | 'owned' | 'sold' }>();
const emit = defineEmits<{ buy: []; close: [] }>();
const characterStore = useCharacterStore();
const baseUrl = import.meta.env.BASE_URL;

const LABELS = { owned: 'Owned', sold: 'Out of stock' } as const;
const note = computed(() => {
  if (props.state === 'owned') return 'You wear this.';
  if (props.state === 'short') return `${(props.price - characterGold(characterStore.character)).toLocaleString('en-US')} gold short.`;
  return undefined;
});
</script>

<template>
  <Modal :model-value="item !== null" sheet fit max-width="460px" @update:model-value="emit('close')">
    <div v-if="item" class="shop-card" :class="`rarity-${item.rarity}`">
      <span class="shop-socket card-socket"><ItemSparks :rarity="item.rarity" /><img class="card-art" :src="`${baseUrl}sprites/${item.icon}.png`" alt="" /></span>
      <strong class="shop-name">{{ item.name }}</strong>
      <span class="card-rarity">{{ item.rarity }}</span>
      <div class="card-lines"><ShopItemLines :item="item" /></div>
      <p v-if="note" class="card-note">{{ note }}</p>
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
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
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
</style>
