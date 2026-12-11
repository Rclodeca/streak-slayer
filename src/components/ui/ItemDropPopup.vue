<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { Lock } from 'lucide-vue-next';
import { ITEM_CATALOG, characterGold, itemDoubleFactor, sellPrice } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import { useCelebration } from '../../composables/useCelebration';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { gain as gainFlight, moneyMoving, pay } from '../../composables/useMoneyFlight';
import { useServices } from '../../composables/useServices';
import { useCharacterStore } from '../../store/characterStore';
import ItemHero from './ItemHero.vue';
import ItemLines from './ItemLines.vue';
import ShopBuyButton from '../shop/ShopBuyButton.vue';
import Modal from './Modal.vue';
import StatIcon from './StatIcon.vue';

const { current, droppedBy, offer, isFull, accept, dismiss, replace, settle } = useItemDropQueue();
// A kill's drops wait until the boss has fallen on screen and its gold has flown in
// (useMoneyFlight). Once open it stays open while its own buys and scraps fly.
const { celebrating } = useCelebration();
let wasOpen = false;
const open = computed(() => (wasOpen = current.value !== null && !celebrating.value && (wasOpen || !moneyMoving.value)));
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

// The worn items as the list shows them: the order fixed when the popup opens (the
// first pick moved up under the new item), then whatever is worn now. The snapshot is
// only a sort key, so a scrap never leaves a stale row and a new one lands at the foot.
const openOrder = ref<string[]>([]);
const listedItems = computed(() => {
  const rank = (item: ItemDef) => {
    const at = openOrder.value.indexOf(item.id);
    return at === -1 ? openOrder.value.length : at;
  };
  return [...equippedItems.value].sort((a, b) => rank(a) - rank(b));
});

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
// confirm; with every slot full it asks which worn item to scrap, and pays when
// one is. Closing it costs nothing.
const confirming = computed(() => offer.value !== null && !isFull.value);
// The screen that asks what to scrap: every slot full and nothing to confirm.
const replacing = computed(() => current.value !== null && !isCurrentEquipped.value && !confirming.value);
const title = computed(() => (confirming.value ? 'Purchase item' : offer.value ? 'Purchase' : 'Item found'));

const gain = (item: ItemDef) => sellPrice(item.rarity).toLocaleString('en-US');
const amount = (price: number) => price.toLocaleString('en-US');

// Unlock a slot: offered only when the shop would sell one now (open at this level,
// slots left to buy) and the hero can pay for it, plus the item when it is a purchase
// in gold. Picked like a row; the key buys the slot and wears the new item in it.
const slot = computed(() => services.state('slot'));
const canUnlock = computed(() => {
  if (slot.value.status !== 'buy') return false;
  const itemGold = offer.value?.currency === 'gold' ? offer.value.price : 0;
  return characterGold(characterStore.character) >= slot.value.price + itemGold;
});
// Every buy here flies its gold (or gems) from the purse into the key first, and every
// scrap flies its sale gold out of the key (useMoneyFlight).
function unlock() {
  const item = current.value;
  if (!item) return;
  const itemGold = offer.value?.currency === 'gold' ? offer.value.price : 0;
  void pay('gold', slot.value.price + itemGold, () => {
    if (!services.buySlot(item)) return;
    if (offer.value) {
      accept();
      return;
    }
    settle(); // wears the boss drop in the new slot
    dismiss();
  });
}

function buy() {
  if (offer.value) void pay(offer.value.currency, offer.value.price, accept);
}

// The pick (docs/mockups/make-room-card-in-list.html): a worn item's id, NEW (a boss drop's
// "Keep my gear") or SLOT (Unlock a slot). One key does what the pick says.
const NEW = 'new';
const SLOT = 'slot';
const pick = ref<string>(NEW);
const picked = computed(() => (pick.value === NEW ? current.value : equippedItems.value.find((item) => item.id === pick.value) ?? null));

// It opens on the item that sells for least, the first in slot order on a tie, never an
// enchanted one; a boss drop weighs the new item too, and it wins a tie.
function firstPick(): string {
  const plain = equippedItems.value.filter((item) => doubleFactor(item.id) === 1);
  const pool = plain.length > 0 ? plain : equippedItems.value;
  const low = pool.reduce<ItemDef | null>((least, item) => (least === null || sellPrice(item.rarity) < sellPrice(least.rarity) ? item : least), null);
  if (!offer.value && current.value && (low === null || sellPrice(current.value.rarity) <= sellPrice(low.rarity))) return NEW;
  return low?.id ?? NEW;
}

function choose() {
  if (pick.value === SLOT) return unlock();
  if (pick.value === NEW) {
    // A boss drop not kept sells; an offer turned down costs nothing.
    const before = characterGold(characterStore.character);
    dismiss();
    void gainFlight('gold', characterGold(characterStore.character) - before);
    return;
  }
  const scrapped = picked.value;
  const id = pick.value;
  const swap = () => {
    replace(id);
    if (scrapped && !characterStore.character.ownedItemIds.includes(scrapped.id)) void gainFlight('gold', sellPrice(scrapped.rarity));
  };
  if (offer.value) void pay(offer.value.currency, offer.value.price, swap);
  else swap();
}

// Only the list scrolls; its foot (and its head, once scrolled) fades into the well.
const listEl = ref<HTMLElement | null>(null);
const scrolled = ref(false);
const atEnd = ref(false);
function drawFade() {
  const list = listEl.value;
  if (!list) return;
  scrolled.value = list.scrollTop > 2;
  atEnd.value = list.scrollTop >= list.scrollHeight - list.clientHeight - 2;
}

watch(
  () => (replacing.value && open.value ? current.value : null),
  async (item) => {
    if (!item) return;
    pick.value = firstPick();
    // A worn first pick moves up to sit under the new item, so both show on open.
    const slotOrder = equippedItems.value.map((worn) => worn.id);
    openOrder.value = slotOrder.includes(pick.value) ? [pick.value, ...slotOrder.filter((id) => id !== pick.value)] : slotOrder;
    await nextTick();
    // The list always opens at its top.
    const list = listEl.value;
    if (list) list.scrollTop = 0;
    requestAnimationFrame(drawFade);
  },
  { immediate: true },
);
</script>

<template>
  <Modal
    :model-value="open"
    :dismissible="isCurrentEquipped || offer !== null"
    :purse="offer !== null"
    :scroll-key="current"
    :title="title"
    max-width="460px"
    @update:model-value="dismiss"
  >
    <template v-if="current">
      <!-- Make room (docs/mockups/make-room-card-in-list.html): a boss drop is the list's
           first row; a purchase (not owned, so it cannot be scrapped) is a card above it.
           Every worn item has a radio in one well; the key at the foot scraps the pick. -->
      <div v-if="replacing" class="make-room">
        <div v-if="offer" class="room-card" :class="[`rarity-${current.rarity}`, 'priced']">
          <span class="room-cost" :aria-label="`Costs ${amount(offer.price)} ${offer.currency}`"><StatIcon :name="offer.currency" :size="15" />{{ amount(offer.price) }}</span>
          <span class="room-socket">
            <span class="room-art"><img :src="`${baseUrl}sprites/${current.icon}.png`" alt="" /></span>
          </span>
          <ItemLines :item="current" :factor="doubleFactor(current.id)" tag="New" />
        </div>
        <p id="room-label" class="room-label">Slots full, scrap one</p>
        <div class="room-well" :class="{ scrolled, 'at-end': atEnd }">
          <ul ref="listEl" class="room-list" role="radiogroup" aria-labelledby="room-label" @scroll="drawFade">
            <li
              v-if="!offer"
              class="room-row room-new"
              :class="[`rarity-${current.rarity}`, { sel: pick === NEW }]"
              role="radio"
              :aria-checked="pick === NEW"
              :aria-label="`Keep my gear, scrap ${current.name}`"
              tabindex="0"
              @click="pick = NEW"
              @keydown.enter.space.prevent="pick = NEW"
            >
              <span class="room-slot">
                <span class="room-art"><img :src="`${baseUrl}sprites/${current.icon}.png`" alt="" /></span>
              </span>
              <span class="room-new-body">
                <ItemLines :item="current" :factor="doubleFactor(current.id)" tag="New" />
                <span class="room-keep" :class="{ on: pick === NEW }">{{ pick === NEW ? `Will be scrapped +${gain(current)}` : 'Keep your gear instead' }}</span>
              </span>
              <span class="room-radio" aria-hidden="true" />
            </li>
            <li
              v-for="item in listedItems"
              :key="item.id"
              class="room-row"
              :class="[`rarity-${item.rarity}`, { sel: pick === item.id, enchanted: doubleFactor(item.id) > 1 }]"
              role="radio"
              :aria-checked="pick === item.id"
              tabindex="0"
              @click="pick = item.id"
              @keydown.enter.space.prevent="pick = item.id"
            >
              <span class="room-slot">
                <span class="room-art"><img :src="`${baseUrl}sprites/${item.icon}.png`" alt="" /></span>
              </span>
              <ItemLines :item="item" :factor="doubleFactor(item.id)" short />
              <span class="room-radio" aria-hidden="true" />
            </li>
            <li
              v-if="canUnlock"
              class="room-unlock"
              :class="{ on: pick === SLOT }"
              role="radio"
              :aria-checked="pick === SLOT"
              :aria-label="`Unlock a slot for ${amount(slot.price)} gold`"
              tabindex="0"
              @click="pick = SLOT"
              @keydown.enter.space.prevent="pick = SLOT"
            >
              <Lock :size="14" aria-hidden="true" />Unlock a slot for <span class="room-gain"><StatIcon name="gold" :size="13" />{{ amount(slot.price) }}</span>
            </li>
          </ul>
        </div>
      </div>

      <template v-else>
        <!-- The find itself; Light sets it on a night-sky banner. -->
        <div class="found" :class="`rarity-${current.rarity}`">
          <p v-if="droppedBy" class="dropped-by">Spoils of the <span class="dropped-by-name">{{ droppedBy }}</span></p>
          <ItemHero :item="current" />
        </div>

        <div v-if="confirming && offer" class="offer-acts">
          <button type="button" class="drop-button offer-cancel" @click="dismiss">Cancel</button>
          <ShopBuyButton verb="Buy" :price="offer.price" :buyable="true" :currency="offer.currency" @buy="buy" />
        </div>

        <template v-else>
          <p class="equipped-note">✓ Equipped</p>
          <button type="button" class="dismiss-button primary-button" @click="dismiss">Onward</button>
        </template>
      </template>
    </template>

    <!-- Pinned to the foot, so the key is in reach however long the list. Stone when
         the gear stays (the new item is scrapped), pale when it changes. -->
    <template v-if="replacing && current" #footer>
      <button type="button" class="room-key" :class="pick === NEW ? 'drop-button' : 'primary-button'" @click="choose">
        <template v-if="pick === SLOT">Unlock a slot <span class="room-gain"><StatIcon name="gold" :size="13" />{{ amount(slot.price) }}</span></template>
        <template v-else-if="picked">Scrap {{ picked.name }} <span class="room-gain"><StatIcon name="gold" :size="13" />+{{ gain(picked) }}</span></template>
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

/* Make room (docs/mockups/make-room-fixes.html): as tall as the other popups at most,
   and only the well's list scrolls. */
:global(.modal-backdrop:has(.make-room)) {
  padding: 10px;
}

:global(.modal-content:has(.make-room)) {
  max-height: 80dvh;
}

:global(.modal-content:has(.make-room) .modal-scroll) {
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 1rem 12px 0;
}

:global(.modal-content:has(.make-room) .modal-header) {
  flex-shrink: 0;
}

:global(.modal-content:has(.make-room) .modal-body) {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

:global(.modal-content:has(.make-room) .modal-footer) {
  padding: 12px 12px 14px;
  border-top: 0;
}

.make-room {
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* The new item on its side: the art left, its lines right, a purchase's price on the corner. */
.room-card {
  position: relative;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px 10px 10px;
}

.room-socket {
  position: relative;
  flex: none;
  width: 108px;
  height: 108px;
}

.room-cost {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
}

.room-card.priced :deep(.gear-name) {
  padding-right: 84px;
}

/* Clips the art's transparent padding, which overflows the slot. */
.room-art {
  position: absolute;
  inset: 0;
  overflow: hidden;
}

/* The rim is a dark rarity tone around the silhouette, as on the gear rows. */
.room-art img {
  --rim: color-mix(in srgb, var(--rarity) 55%, #000);
  position: absolute;
  left: 50%;
  top: 50%;
  width: 96px;
  height: 96px;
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

.room-label {
  flex-shrink: 0;
  margin: 12px 2px 6px;
}

.room-well {
  position: relative;
  display: flex;
  min-height: 0;
}

.room-list {
  position: relative;
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 2px 4px;
  list-style: none;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
}

.room-list::-webkit-scrollbar {
  display: none;
}

/* The fades: the foot until the end is in view, the head once scrolled. */
.room-well::before,
.room-well::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  z-index: 2;
  pointer-events: none;
  transition: opacity 0.2s;
}

.room-well::after {
  bottom: 0;
  height: 36px;
}

.room-well::before {
  top: 0;
  height: 20px;
  opacity: 0;
}

.room-well.scrolled::before {
  opacity: 1;
}

.room-well.at-end::after {
  opacity: 0;
}

/* The 32x32 art at a whole number of device px per art pixel, a socket round it. */
.room-row {
  display: grid;
  grid-template-columns: calc(var(--rack-art) + 8px) 1fr auto;
  column-gap: 10px;
  align-items: center;
  padding: 9px 4px;
  cursor: pointer;
}

.room-row.sel {
  position: relative;
  z-index: 1;
  margin: 0 -2px;
  padding-left: 6px;
  padding-right: 6px;
}

.room-slot {
  position: relative;
  width: calc(var(--rack-art) + 8px);
  height: calc(var(--rack-art) + 8px);
}

.room-slot .room-art img {
  width: var(--rack-art);
  height: var(--rack-art);
}

.room-row .gear-text {
  gap: 2px;
}

/* The new item's row: the big card's size (96px art in a 108px socket), its lines over
   what picking it does. */
.room-new {
  grid-template-columns: 108px 1fr auto;
  column-gap: 12px;
  padding-top: 10px;
  padding-bottom: 10px;
}

.room-new .room-slot {
  width: 108px;
  height: 108px;
}

.room-new .room-slot .room-art img {
  width: 96px;
  height: 96px;
}

.room-new-body {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.room-radio {
  position: relative;
  width: 24px;
  height: 24px;
  margin: 0 6px 0 4px;
  border-radius: 50%;
}

.room-unlock {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 44px;
  margin: 6px 2px;
  cursor: pointer;
}

.room-gain {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.room-key {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
}
</style>
