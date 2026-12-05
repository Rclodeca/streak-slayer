<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ITEM_CATALOG, itemDoubleFactor, sellPrice } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useCelebration } from '../../composables/useCelebration';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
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
const baseUrl = import.meta.env.BASE_URL;

const equippedItems = computed(() =>
  ITEM_CATALOG.filter((item) => characterStore.character.equippedItemIds.includes(item.id)),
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
// confirm; with every slot full it asks which worn item to drop, and pays when
// one is. Closing it, or picking the new item and cancelling, costs nothing.
const confirming = computed(() => offer.value !== null && !isFull.value);
// The screen that asks what to drop: every slot full and nothing to confirm.
const replacing = computed(() => current.value !== null && !isCurrentEquipped.value && !confirming.value);

// What can leave: the new item first, then the worn ones. The pick is the one tapped, else
// the item that sells for least (the cheapest loss). A boss drop weighs all of them, and the
// new item wins a tie (dropping it loses nothing); a purchase weighs only the worn ones, as
// buying it was already chosen. A new front entry starts over, and a pick that is no longer
// there falls back the same way.
const candidates = computed<ItemDef[]>(() => (current.value ? [current.value, ...equippedItems.value] : []));
const pickedId = ref<string | null>(null);
watch(current, () => {
  pickedId.value = null;
});
const cheapest = (items: ItemDef[]) => items.reduce<ItemDef | null>((low, item) => (!low || sellPrice(item.rarity) < sellPrice(low.rarity) ? item : low), null);
const selected = computed<ItemDef | null>(() => {
  const picked = candidates.value.find((item) => item.id === pickedId.value);
  if (picked) return picked;
  return cheapest(offer.value ? equippedItems.value : candidates.value) ?? current.value;
});
const isNew = (item: ItemDef) => item.id === current.value?.id;
const gain = (item: ItemDef) => sellPrice(item.rarity).toLocaleString('en-US');
// A socket's price: what a worn or dropped item sells for, and what the new item costs when it is bought.
const socketLabel = (item: ItemDef) => (isNew(item) && offer.value ? `${item.name}, new, costs ${offer.value.price.toLocaleString('en-US')}` : `${item.name}${isNew(item) ? ', new' : ''}, sells for ${gain(item)}`);
const title = computed(() => (confirming.value ? 'Purchase Item' : offer.value ? 'Make room' : 'Item found!'));

// The button follows the pick: a worn item is dropped for the new one; the new item is
// dropped (a boss drop sells) or, bought from the shop, cancelled.
const cancelsPurchase = computed(() => offer.value !== null && selected.value !== null && isNew(selected.value));
function choose() {
  if (!selected.value) return;
  if (isNew(selected.value)) dismiss();
  else replace(selected.value.id);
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
      <!-- The find itself; Light sets it on a night-sky banner. Where a choice is
           asked, the new item is the first socket below, so only the boss's name stays. -->
      <p v-if="replacing && droppedBy" class="dropped-by">Spoils of the <span class="dropped-by-name">{{ droppedBy }}</span></p>
      <div v-else-if="!replacing" class="found" :class="`rarity-${current.rarity}`">
        <p v-if="droppedBy" class="dropped-by">Spoils of the <span class="dropped-by-name">{{ droppedBy }}</span></p>
        <ItemHero :item="current" />
      </div>

      <div v-if="confirming && offer" class="offer-acts">
        <button type="button" class="drop-button offer-cancel" @click="dismiss">Cancel</button>
        <ShopBuyButton verb="Buy" :price="offer.price" :buyable="true" :currency="offer.currency" @buy="accept" />
      </div>

      <template v-else-if="!isCurrentEquipped">
        <p class="replace-label">Drop one to make room</p>
        <div class="swap-sockets" role="radiogroup" aria-label="Items to drop">
          <button
            v-for="(item, index) in candidates"
            :key="item.id"
            type="button"
            role="radio"
            class="swap-socket"
            :class="[`rarity-${item.rarity}`, { selected: item.id === selected?.id, enchanted: doubleFactor(item.id) > 1, new: isNew(item) }]"
            :aria-checked="item.id === selected?.id"
            :aria-label="socketLabel(item)"
            @click="pickedId = item.id"
          >
            <span v-if="isNew(item)" class="swap-new">New</span>
            <span class="gear-icon">
              <ItemSparks :rarity="item.rarity" :seed="index" />
              <span class="gear-art">
                <img :src="`${baseUrl}sprites/${item.icon}.png`" alt="" />
              </span>
            </span>
            <span v-if="isNew(item) && offer" class="swap-price"><StatIcon :name="offer.currency" :size="13" />{{ offer.price.toLocaleString('en-US') }}</span>
            <span v-else class="swap-price"><StatIcon name="gold" :size="13" />{{ gain(item) }}</span>
          </button>
        </div>
        <!-- Every candidate's stats share one cell and only the picked one shows, so the plate is
             as tall as the tallest and the screen doesn't shift as the pick changes. -->
        <div v-if="selected" class="swap-detail">
          <ItemLines
            v-for="item in candidates"
            :key="item.id"
            :item="item"
            :factor="doubleFactor(item.id)"
            :tag="isNew(item) ? 'New' : undefined"
            :class="[`rarity-${item.rarity}`, { shown: item.id === selected.id }]"
            :aria-hidden="item.id !== selected.id"
          />
        </div>
      </template>

      <template v-else>
        <p class="equipped-note">✓ Equipped</p>
        <button type="button" class="dismiss-button primary-button" @click="dismiss">Nice!</button>
      </template>
    </template>

    <!-- Pinned below the sockets, so the choice is in reach without scrolling. -->
    <template v-if="replacing && selected" #footer>
      <button v-if="cancelsPurchase" type="button" class="swap-cta drop-button" @click="choose">Don't buy</button>
      <!-- Pale when your gear changes; stone (the quiet button) when the new item is the one dropped. -->
      <button v-else type="button" class="swap-cta" :class="isNew(selected) ? 'drop-button' : 'primary-button'" @click="choose">
        Drop {{ selected.name }} <span class="swap-gain"><StatIcon name="gold" :size="14" />+{{ gain(selected) }}</span>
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

/* "Replace", centred between two hairlines. */
.replace-label {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0.9rem 0 0;
  color: var(--text);
  font-size: 0.7rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}

.replace-label::before,
.replace-label::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--border);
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


/* The items that can leave: five sockets across, each with its price under it. The new
   item is the first and wears a "New" tag. Sockets at the rack's size, as the Hero tab's. */
.swap-sockets {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 5px;
  margin-top: 0.5rem;
}

.swap-socket {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 6px 0 5px;
  color: var(--text-h);
  cursor: pointer;
}

.swap-socket .gear-icon {
  display: grid;
  place-items: center;
  width: var(--rack-slot);
  height: var(--rack-slot);
}

.swap-socket .gear-art img {
  width: var(--rack-art);
  height: var(--rack-art);
}

.swap-new {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  padding: 0 4px;
  font-size: 0.55rem;
  font-weight: 700;
  line-height: 13px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.swap-price {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 0.78rem;
  font-weight: 700;
}

.swap-detail {
  display: grid;
  margin-top: 8px;
  padding: 8px 10px;
}

.swap-detail > * {
  grid-area: 1 / 1;
  visibility: hidden;
}

.swap-detail > .shown {
  visibility: visible;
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
