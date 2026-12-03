<script setup lang="ts">
import { computed } from 'vue';
import { catalogPrice, catalogState, characterGold } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useShop } from '../../composables/useShop';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import ItemHero from '../ui/ItemHero.vue';
import Modal from '../ui/Modal.vue';
import ShopBuyButton from './ShopBuyButton.vue';

// A permanent shop item opened from its tile (docs/mockups/shop-permanent.html,
// A): the item, then Close and Buy. Buy wears it at once with a slot open, or
// closes this for the drop popup's Replace with every slot full.
const props = defineProps<{ item: ItemDef | null }>();
const emit = defineEmits<{ close: [] }>();
const characterStore = useCharacterStore();
const accountStore = useAccountStore();
const shop = useShop();

const state = computed(() => (props.item ? catalogState(accountStore.account, characterStore.character, props.item.id) : 'unfound'));
const price = computed(() => (props.item ? catalogPrice(props.item.rarity) : 0));
const note = computed(() => {
  if (state.value === 'owned') return 'You wear this.';
  if (state.value === 'short') return `${(price.value - characterGold(characterStore.character)).toLocaleString('en-US')} gold short.`;
  return undefined;
});

function buy() {
  if (props.item && shop.buyFromCatalog(props.item.id)) emit('close');
}
</script>

<template>
  <Modal :model-value="item !== null" title="Permanent shop" max-width="460px" @update:model-value="emit('close')">
    <template v-if="item">
      <ItemHero :item="item" />
      <div class="offer-acts">
        <button type="button" class="drop-button offer-cancel" @click="emit('close')">Close</button>
        <ShopBuyButton verb="Buy" :price="price" :buyable="state === 'buy'" :short="state === 'short'" :label="state === 'owned' ? 'Owned' : undefined" @buy="buy" />
      </div>
      <p v-if="note" class="card-note">{{ note }}</p>
    </template>
  </Modal>
</template>

<style scoped>
/* Base layout only, as ItemDropPopup's offer; the Pixel-cut look is in themes/ashen.scss. */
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
