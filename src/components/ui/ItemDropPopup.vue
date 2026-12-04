<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { describeItemBonus, describeItemBonusParts, ITEM_CATALOG, itemDoubleFactor, sellPrice } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useCelebration } from '../../composables/useCelebration';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { useCharacterStore } from '../../store/characterStore';
import ItemHero from './ItemHero.vue';
import ItemSparks from './ItemSparks.vue';
import ShopBuyButton from '../shop/ShopBuyButton.vue';
import Modal from './Modal.vue';
import StatIcon from './StatIcon.vue';
import { BOOST_STAT_ICON } from './statIcons';

const { current, droppedBy, offer, isFull, accept, dismiss, replace } = useItemDropQueue();
// A kill's drops wait until the boss has fallen on screen.
const { celebrating } = useCelebration();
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
// confirm; with every slot full it lists the slots to replace, and pays on
// Replace. Closing it, or Cancel, costs nothing.
const confirming = computed(() => offer.value !== null && !isFull.value);

// The worn item the Sell button sells: the one tapped, else the worn item that
// sells for least (the cheapest loss). A new front entry starts over, and a
// pick that is no longer worn falls back the same way.
const pickedId = ref<string | null>(null);
watch(current, () => {
  pickedId.value = null;
});
const selected = computed<ItemDef | null>(() => {
  const picked = equippedItems.value.find((item) => item.id === pickedId.value);
  if (picked) return picked;
  return equippedItems.value.reduce<ItemDef | null>((low, item) => (!low || sellPrice(item.rarity) < sellPrice(low.rarity) ? item : low), null);
});
const gain = (item: ItemDef) => sellPrice(item.rarity).toLocaleString('en-US');
const title = computed(() => (confirming.value ? 'Purchase Item' : offer.value ? 'Make room' : 'Item found!'));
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
      <!-- The find itself; Light sets it on a night-sky banner. -->
      <div class="found" :class="`rarity-${current.rarity}`">
        <p v-if="droppedBy" class="dropped-by">Spoils of the <span class="dropped-by-name">{{ droppedBy }}</span></p>
        <ItemHero :item="current" />
      </div>

      <div v-if="confirming && offer" class="offer-acts">
        <button type="button" class="drop-button offer-cancel" @click="dismiss">Cancel</button>
        <ShopBuyButton verb="Buy" :price="offer.price" :buyable="true" :currency="offer.currency" @buy="accept" />
      </div>

      <template v-else-if="!isCurrentEquipped">
        <p v-if="offer" class="offer-price">
          <StatIcon :name="offer.currency" :size="14" />{{ offer.price.toLocaleString('en-US') }}
        </p>
        <p class="replace-label">Sell one to make room</p>
        <div class="swap-sockets" role="group" aria-label="Worn items">
          <button
            v-for="(item, index) in equippedItems"
            :key="item.id"
            type="button"
            class="swap-socket"
            :class="[`rarity-${item.rarity}`, { selected: item.id === selected?.id, enchanted: doubleFactor(item.id) > 1 }]"
            :aria-pressed="item.id === selected?.id"
            :aria-label="item.name"
            @click="pickedId = item.id"
          >
            <span class="gear-icon">
              <ItemSparks :rarity="item.rarity" :seed="index" />
              <span class="gear-art">
                <img :src="`${baseUrl}sprites/${item.icon}.png`" alt="" />
              </span>
            </span>
            <span class="swap-price"><StatIcon name="gold" :size="13" />{{ gain(item) }}</span>
          </button>
        </div>
        <div v-if="selected" class="swap-detail" :class="[`rarity-${selected.rarity}`, { enchanted: doubleFactor(selected.id) > 1 }]">
          <span class="gear-name">{{ selected.name }}</span>
          <span class="gear-tags">
            <span class="gear-rarity">{{ selected.rarity }}</span>
            <span v-if="doubleFactor(selected.id) > 1" class="gear-enchanted">Enchanted</span>
          </span>
          <span v-if="selected.type === 'consumable'" class="gear-bonus">{{ describeItemBonus(selected) }}</span>
          <span v-else class="gear-bonuses">
            <span v-for="part in describeItemBonusParts(selected, doubleFactor(selected.id))" :key="`${part.stat}${part.text}`" class="gear-bonus">
              <StatIcon :name="BOOST_STAT_ICON[part.stat]" /><span class="gear-bonus-value">{{ part.text }}</span> <span class="gear-bonus-label">{{ part.label }}</span>
            </span>
          </span>
          <span v-if="selected.effectText" class="gear-effect">{{ selected.effectText }}</span>
        </div>
      </template>

      <template v-else>
        <p class="equipped-note">✓ Equipped</p>
        <button type="button" class="dismiss-button primary-button" @click="dismiss">Nice!</button>
      </template>
    </template>

    <!-- Pinned below the sockets, so Sell and Drop are in reach without scrolling. -->
    <template v-if="current && selected && !isCurrentEquipped && !confirming" #footer>
      <div class="swap-acts">
        <button type="button" class="swap-sell primary-button" @click="replace(selected.id)">
          Sell {{ selected.name }} <span class="swap-gain"><StatIcon name="gold" :size="14" />+{{ gain(selected) }}</span>
        </button>
        <button type="button" class="drop-button" @click="dismiss">
          <template v-if="offer">Cancel</template>
          <template v-else>Drop {{ current.name }} <span class="swap-gain"><StatIcon name="gold" :size="14" />+{{ gain(current) }}</span></template>
        </button>
      </div>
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


/* The same rows as the character modal's equipment list. */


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

.gear-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.gear-name {
  color: var(--text-h);
  font-weight: 600;
}

/* The rarity (and Enchanted) on a line of their own under the name. */
.gear-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.4rem;
}

.gear-rarity {
  color: var(--rarity);
  font-size: 0.7rem;
  font-weight: 400;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.gear-enchanted {
  margin-left: 0.4rem;
  padding: 0 0.4rem;
  background: rgba(167, 139, 250, 0.14);
  border: 1px solid rgba(167, 139, 250, 0.5);
  border-radius: 999px;
  color: var(--accent-solid);
  font-size: 0.7rem;
  font-weight: 600;
}

.gear-effect {
  color: var(--rarity);
  font-size: 0.75rem;
  font-style: italic;
}

.gear-bonuses {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.75rem;
}

.gear-bonus {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--text-h);
  font-size: 0.8rem;
}

.enchanted .gear-bonuses .gear-bonus {
  color: var(--accent-solid);
}

.gear-bonus-label {
  color: var(--text);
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

.offer-price {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin: 0.75rem 0 0;
  color: var(--text-h);
  font-weight: 700;
}


/* The worn items: four sockets across, each with its sale price under it. */
.swap-sockets {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 0.5rem;
}

.swap-socket {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 8px 0 6px;
  background: var(--code-bg);
  border: 1px solid var(--border);
  color: var(--text-h);
  cursor: pointer;
}

.swap-socket.selected {
  border-color: var(--text-h);
}

.swap-price {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 0.8rem;
  font-weight: 700;
}

.swap-detail {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-top: 8px;
  padding: 8px 10px;
  background: var(--code-bg);
  border: 1px solid var(--border);
}

.swap-acts {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.swap-acts > * {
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
