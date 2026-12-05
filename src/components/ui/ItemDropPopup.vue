<script setup lang="ts">
import { computed, watch } from 'vue';
import { Lock, TriangleAlert } from 'lucide-vue-next';
import { ITEM_CATALOG, characterGold, itemDoubleFactor, maxEquipSlots, sellPrice } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useCelebration } from '../../composables/useCelebration';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { useServices } from '../../composables/useServices';
import { useCharacterStore } from '../../store/characterStore';
import ItemHero from './ItemHero.vue';
import ItemLines from './ItemLines.vue';
import ItemSparks from './ItemSparks.vue';
import ShopBuyButton from '../shop/ShopBuyButton.vue';
import Modal from './Modal.vue';
import StatIcon from './StatIcon.vue';

const { current, droppedBy, offer, isFull, accept, dismiss, replace, settle } = useItemDropQueue();
// A kill's drops wait until the boss has fallen on screen.
const { celebrating } = useCelebration();
// A kill and a death can land in one pass, so the drop waits (hidden) while the hero is down.
// Rising again can leave a slot free (the setback takes an item): wear it then, not ask what to sell.
const { isDead } = useDeathScreen();
watch(isDead, (dead) => {
  if (!dead) settle();
});
const characterStore = useCharacterStore();
const services = useServices();
const baseUrl = import.meta.env.BASE_URL;

// In slot order, as the Hero tab's rack has them.
const equippedItems = computed(() =>
  characterStore.character.equippedItemIds.map((id) => ITEM_CATALOG.find((item) => item.id === id)).filter((item): item is ItemDef => item !== undefined),
);

const doubleFactor = (itemId: string) => itemDoubleFactor(characterStore.character, itemId);

// `current` can already be sitting in `equippedItemIds` if it auto-equipped
// into the last open slot (see `useItemDropQueue.processFront` — an
// auto-equipped item stays queued so its informational popup still shows,
// it just isn't shifted out). Branching on this instead of the live `isFull`
// is what keeps the just-picked-up item from appearing in `equippedItems`
// as a candidate to replace itself.
const isCurrentEquipped = computed(
  () => current.value !== null && characterStore.character.equippedItemIds.includes(current.value.id),
);

// A shop's item for sale (see useItemDropQueue): with a slot open it asks to
// confirm; with every slot full it asks which worn item to sell, and pays when
// one is. Closing it, or Cancel, costs nothing.
const confirming = computed(() => offer.value !== null && !isFull.value);
// The screen that asks what to sell: every slot full and nothing to confirm.
const replacing = computed(() => current.value !== null && !isCurrentEquipped.value && !confirming.value);
const title = computed(() => (confirming.value ? 'Purchase Item' : offer.value ? 'Purchase' : 'Item found!'));

const slotCount = computed(() => maxEquipSlots(characterStore.character));
const gain = (item: ItemDef) => sellPrice(item.rarity).toLocaleString('en-US');
const amount = (price: number) => price.toLocaleString('en-US');

// Unlock a slot (docs/mockups/make-room-list.html, W2): offered only when the shop
// would sell one now (open at this level, slots left to buy) and the hero can pay
// for it, plus the item when it is a purchase in gold. One tap buys the slot and
// wears the new item in it.
const slot = computed(() => services.state('slot'));
const canUnlock = computed(() => {
  if (slot.value.status !== 'buy') return false;
  const itemGold = offer.value?.currency === 'gold' ? offer.value.price : 0;
  return characterGold(characterStore.character) >= slot.value.price + itemGold;
});
function unlock() {
  if (!services.buySlot()) return;
  if (offer.value) {
    accept();
    return;
  }
  settle(); // wears the boss drop in the new slot
  dismiss();
}
</script>

<template>
  <Modal
    :model-value="current !== null && !celebrating"
    :dismissible="isCurrentEquipped || offer !== null"
    :scroll-key="current"
    :title="title"
    max-width="460px"
    @update:model-value="dismiss"
  >
    <template v-if="current">
      <!-- The choice (docs/mockups/make-room-list.html): the new item as the big card, a
           Gear full banner, then each worn item with its stats and its own Sell. -->
      <template v-if="replacing">
        <div class="swap-card" :class="`rarity-${current.rarity}`">
          <span v-if="offer" class="swap-cost" :aria-label="`Costs ${amount(offer.price)} ${offer.currency}`"><StatIcon :name="offer.currency" :size="15" />{{ amount(offer.price) }}</span>
          <ItemHero :item="current" :factor="doubleFactor(current.id)" tag="New" short />
        </div>
        <p class="full-banner" role="status"><TriangleAlert :size="16" aria-hidden="true" />Gear full! <b>{{ slotCount }}/{{ slotCount }}</b></p>
        <p class="replace-label">Sell one to make room</p>
        <ul class="swap-list">
          <li v-for="(item, index) in equippedItems" :key="item.id" class="swap-row" :class="[`rarity-${item.rarity}`, { enchanted: doubleFactor(item.id) > 1 }]">
            <span class="gear-icon">
              <ItemSparks :rarity="item.rarity" :seed="index" />
              <span class="gear-art">
                <img :src="`${baseUrl}sprites/${item.icon}.png`" alt="" />
              </span>
            </span>
            <ItemLines :item="item" :factor="doubleFactor(item.id)" short :class="`rarity-${item.rarity}`" />
            <button type="button" class="swap-sell primary-button" :aria-label="`Sell ${item.name} for ${gain(item)} gold`" @click="replace(item.id)">
              <span>Sell</span><span class="swap-gain"><StatIcon name="gold" :size="13" />+{{ gain(item) }}</span>
            </button>
          </li>
          <li v-if="canUnlock" class="swap-row swap-unlock">
            <span class="gear-icon"><Lock :size="18" aria-hidden="true" /></span>
            <span class="swap-unlock-text">Unlock a slot</span>
            <button type="button" class="swap-sell drop-button" :aria-label="`Unlock a slot for ${amount(slot.price)} gold`" @click="unlock">
              <span class="swap-gain"><StatIcon name="gold" :size="13" />{{ amount(slot.price) }}</span>
            </button>
          </li>
        </ul>
      </template>

      <template v-else>
        <!-- The find itself; Light sets it on a night-sky banner. -->
        <div class="found" :class="`rarity-${current.rarity}`">
          <p v-if="droppedBy" class="dropped-by">Spoils of the <span class="dropped-by-name">{{ droppedBy }}</span></p>
          <ItemHero :item="current" />
        </div>

        <div v-if="confirming && offer" class="offer-acts">
          <button type="button" class="drop-button offer-cancel" @click="dismiss">Cancel</button>
          <ShopBuyButton verb="Buy" :price="offer.price" :buyable="true" :currency="offer.currency" @buy="accept" />
        </div>

        <template v-else>
          <p class="equipped-note">✓ Equipped</p>
          <button type="button" class="dismiss-button primary-button" @click="dismiss">Nice!</button>
        </template>
      </template>
    </template>

    <!-- Pinned to the foot, so the way out is in reach however long the list. -->
    <template v-if="replacing && current" #footer>
      <p v-if="!offer" class="swap-or">Or</p>
      <button v-if="offer" type="button" class="swap-cta drop-button" @click="dismiss">Cancel</button>
      <button v-else type="button" class="swap-cta drop-button" @click="dismiss">
        Drop {{ current.name }} <span class="swap-gain"><StatIcon name="gold" :size="14" />+{{ gain(current) }}</span>
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.rarity-common {
  --rarity: var(--rarity-common);
}

.rarity-uncommon {
  --rarity: var(--rarity-uncommon);
}

.rarity-rare {
  --rarity: var(--rarity-rare);
}

.rarity-epic {
  --rarity: var(--rarity-epic);
}

.rarity-relic {
  --rarity: var(--rarity-relic);
}

.dropped-by {
  margin: -0.25rem 0 0.75rem;
  color: var(--text);
  font-size: 0.9rem;
  text-align: center;
}

.dropped-by-name {
  color: var(--text-h);
  font-weight: 600;
}

.replace-label {
  margin: 0.9rem 0 0;
  color: var(--text);
  font-size: 0.7rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}


/* A recessed slot: rarity hairline, a dark inner bevel and a faint glow. */
.gear-icon {
  position: relative;
  flex-shrink: 0;
  width: var(--item-slot);
  height: var(--item-slot);
  border: 1px solid color-mix(in srgb, var(--rarity) 55%, transparent);
  border-radius: 4px;
  background: radial-gradient(circle, color-mix(in srgb, var(--rarity) 22%, transparent), rgba(0, 0, 0, 0.55) 72%);
  box-shadow:
    inset 0 0 0 3px rgba(0, 0, 0, 0.55),
    inset 0 0 0 4px color-mix(in srgb, var(--rarity) 22%, transparent),
    0 0 14px -6px var(--rarity);
}

/* Clips the art's transparent padding, which overflows the slot. */
.gear-art {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: inherit;
}

/* Sized for the icons' grid, as on the character modal's gear rows (see
   main.scss), so every art pixel is a whole number of device pixels. The rim
   is a dark rarity tone around the silhouette, which thickens thin items. */
.gear-art img {
  --rim: color-mix(in srgb, var(--rarity) 55%, #000);
  position: absolute;
  left: 50%;
  top: 50%;
  width: var(--item-art);
  height: var(--item-art);
  transform: translate(-50%, -50%);
  image-rendering: pixelated;
  pointer-events: none;
  filter:
    drop-shadow(2px 0 0 var(--rim))
    drop-shadow(-2px 0 0 var(--rim))
    drop-shadow(0 2px 0 var(--rim))
    drop-shadow(0 -2px 0 var(--rim))
    drop-shadow(0 0 6px color-mix(in srgb, var(--rarity) 45%, transparent));
}

.equipped-note {
  margin: 0.75rem 0 0;
  text-align: center;
  color: var(--heal-color);
  font-size: 0.9rem;
}

.dismiss-button {
  display: block;
  width: 100%;
  margin-top: 0.5rem;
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


/* The choice (docs/mockups/make-room-list.html) is a long list, so its popup takes
   the screen's height, clear of the notch and the home bar, before it scrolls. */
:global(.modal-content:has(.swap-list)) {
  max-height: calc(100dvh - 2rem - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
}

/* The new item's card, its price (a purchase) on the card's corner so it adds no height. */
.swap-card {
  position: relative;
}

.swap-cost {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  font-weight: 700;
}

.full-banner {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 34px;
  margin: 12px 0 0;
}

.full-banner b {
  margin-left: 2px;
}

/* Every worn item in one panel, split by rules, each with its own Sell. */
.swap-list {
  list-style: none;
  margin: 6px 0 0;
  padding: 2px 6px;
}

.swap-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 4px 9px 0;
}

.swap-row .gear-icon {
  display: grid;
  place-items: center;
  width: var(--rack-slot);
  height: var(--rack-slot);
}

.swap-row .gear-art img {
  width: var(--rack-art);
  height: var(--rack-art);
}

.swap-unlock-text {
  flex: 1;
}

.swap-sell {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 84px;
  min-height: 44px;
  padding: 0;
  line-height: 1.1;
}

/* "Or", between two rules, over Drop or Cancel. */
.swap-or {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 10px;
}

.swap-or::before,
.swap-or::after {
  content: '';
  flex: 1;
  height: 2px;
  background: var(--border);
}

.swap-cta {
  display: block;
  width: 100%;
  min-height: 44px;
}

.swap-gain {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin-left: 4px;
}
</style>
