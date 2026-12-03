<script setup lang="ts">
import { computed } from 'vue';
import { characterGold } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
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
      <div class="card-head">
        <span class="shop-socket card-socket"><img class="card-art" :src="`${baseUrl}sprites/${item.icon}.png`" alt="" /></span>
        <span class="card-title">
          <strong class="shop-name">{{ item.name }}</strong>
          <span class="card-rarity">{{ item.rarity }}</span>
        </span>
      </div>
      <ShopItemLines :item="item" />
      <div class="offer-acts">
        <button type="button" class="drop-button offer-cancel" @click="emit('close')">Close</button>
        <ShopBuyButton verb="Buy" :price="price" :buyable="state === 'buy'" :short="state === 'short'" :label="state === 'owned' || state === 'sold' ? LABELS[state] : undefined" @buy="emit('buy')" />
      </div>
      <p v-if="note" class="card-note">{{ note }}</p>
    </div>
  </Modal>
</template>

<style scoped>
/* Base layout only, as ItemDropPopup's offer; the Pixel-cut look is in themes/ashen.scss. */
.card-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.card-socket {
  flex: none;
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
}

.card-art {
  width: 48px;
  height: 48px;
  image-rendering: pixelated;
}

.card-title {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.drop-button {
  display: block;
  width: 100%;
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text-h);
}

.offer-acts {
  display: grid;
  grid-template-columns: 1fr 1.6fr;
  gap: 8px;
  margin-top: 1rem;
}

.offer-acts > * {
  width: 100%;
  min-height: 44px;
}

.card-note {
  margin: 8px 0 0;
  text-align: center;
}
</style>
