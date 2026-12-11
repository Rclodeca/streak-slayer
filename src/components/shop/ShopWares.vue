<script setup lang="ts">
import { BookOpen, CalendarDays, LayoutGrid, List, RefreshCw } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { catalogEntries, catalogPrice, catalogState, foundOf, maxEquipSlots, weeklyPrice, weeklyState } from '../../game-engine';
import type { ItemDef, WeeklyWare } from '../../game-engine';
import { pay, willFly } from '../../composables/useMoneyFlight';
import { useShop } from '../../composables/useShop';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useShopViewStore } from '../../store/shopViewStore';
import ItemSparks from '../ui/ItemSparks.vue';
import SectionTitle from '../ui/SectionTitle.vue';
import StatIcon from '../ui/StatIcon.vue';
import ShopItemCard from './ShopItemCard.vue';
import ShopItemRow from './ShopItemRow.vue';

// The Wares side (docs/mockups/shop-wares.html, C; shop-list-view.html, D): the
// weekly shop's four as rows, items never found at full price and deals (found
// before) at 30%, with the restock under them (gold once a week, then
// gems); then the permanent
// shop (#catalog), best rarity first, every common and every item found, each
// priced at 60%: an icon grid with the price on a strip under its art, or one
// row per item, as the toggle on its banner picks (grid by default). Tapping an item,
// weekly or permanent, opens its card (ShopItemCard) to buy. The four are drawn on the first look
// each week and kept through a death or a prestige. A weekly item's card has a pin
// key: a pinned item stays in the four through restocks and new weeks (see pinWare).
// A restock sweeps the unpinned rows off to the left and slides the new ones in
// from the right, one after another (docs/mockups/spend-feedback-2.html, 3B).
const characterStore = useCharacterStore();
const accountStore = useAccountStore();
const shop = useShop();
const shopView = useShopViewStore();
const baseUrl = import.meta.env.BASE_URL;

watch(
  () => shop.week.value === null,
  (stale) => {
    if (stale) shop.ensureStock();
  },
  { immediate: true },
);

const LABELS = { sold: 'Sold', owned: 'Owned' } as const;
const art = (item: ItemDef) => `${baseUrl}sprites/${item.icon}.png`;
const byId = (id: string) => catalogEntries(accountStore.account).find((entry) => entry.item.id === id)!.item;

/** A weekly ware's tile: its item, price, whether it's a deal, and why it can't be bought. */
function tileOf(ware: WeeklyWare) {
  const item = byId(ware.itemId);
  const state = weeklyState(accountStore.account, characterStore.character, ware);
  return {
    item,
    state,
    price: weeklyPrice(accountStore.account, ware),
    pinned: !!ware.pinned,
    deal: (state === 'buy' || state === 'short') && (!!ware.deal || foundOf(accountStore.account).includes(ware.itemId)),
    short: state === 'short',
    label: state === 'sold' || state === 'owned' ? LABELS[state] : undefined,
  };
}
const tiles = computed(() => (shop.week.value?.wares ?? []).map(tileOf));

// The restock's sweep: the old rows leave, then the new ones (by id) arrive.
const SWEEP_MS = 420;
const ARRIVE_MS = 700;
const sweeping = ref(false);
const arrived = ref<string[]>([]);
const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// When the price flies (useMoneyFlight), the rows sweep off while it is in the air
// and the new ones come in once it has landed in the key.
async function restock() {
  const row = shop.restockRow.value;
  if (sweeping.value || row.status !== 'buy') return;
  const before = tiles.value.map((tile) => tile.item.id);
  if (reducedMotion()) {
    shop.restock();
    return;
  }
  const flies = willFly(row.currency);
  sweeping.value = true;
  const restocked = flies
    ? await pay(row.currency, row.price, () => shop.restock())
    : await new Promise((resolve) => setTimeout(resolve, SWEEP_MS)).then(() => shop.restock());
  sweeping.value = false;
  if (!restocked) return;
  arrived.value = tiles.value.map((tile) => tile.item.id).filter((id) => !before.includes(id));
  setTimeout(() => (arrived.value = []), ARRIVE_MS);
}

const restockUsed = computed(() => shop.restockRow.value.status === 'used' || shop.restockRow.value.status === 'pinned');

/** The permanent shop, best rarity first: each item for sale, its price, and whether the hero holds it or can't afford it. */
const icons = computed(() =>
  catalogEntries(accountStore.account)
    .filter((entry) => entry.found)
    .map(({ item }) => {
      const state = catalogState(accountStore.account, characterStore.character, item.id);
      return { item, state, price: catalogPrice(item.rarity), owned: state === 'owned', short: state === 'short' };
    }),
);

/** The tapped item, weekly or permanent, open on its card. */
const picked = ref<{ from: 'weekly' | 'catalog'; id: string } | null>(null);
const card = computed(() => {
  const at = picked.value;
  if (!at) return null;
  const tile = at.from === 'weekly' ? tiles.value.find((entry) => entry.item.id === at.id) : undefined;
  const found = at.from === 'weekly' ? tile : icons.value.find((entry) => entry.item.id === at.id);
  if (!found) return null;
  return {
    item: found.item,
    price: found.price,
    state: found.state === 'unfound' ? 'sold' : found.state,
    pinnable: !!tile && (tile.state === 'buy' || tile.state === 'short'),
    pinned: !!tile?.pinned,
  } as const;
});

/** Pins or unpins the open weekly item (its card's pin key). */
function pinPicked(pinned: boolean) {
  if (picked.value) shop.pin(picked.value.id, pinned);
}

// With a slot open the gold flies into Buy and the card closes once it lands; with
// every slot full Buy only opens Make room, which takes the gold.
function buyPicked() {
  const at = picked.value;
  const price = card.value?.price ?? 0;
  if (!at) return;
  const buy = () => (at.from === 'weekly' ? shop.buy(at.id) : shop.buyFromCatalog(at.id));
  const full = characterStore.character.equippedItemIds.length >= maxEquipSlots(characterStore.character);
  void (full ? Promise.resolve(buy()) : pay('gold', price, buy)).then((bought) => {
    if (bought) picked.value = null;
  });
}
</script>

<template>
  <div class="shop-wares">
    <SectionTitle class="week-head" title="Weekly shop" :aside="`${shop.daysLeft.value}d left`"><CalendarDays :size="20" class="section-icon" /></SectionTitle>
    <div class="shop-week item-list" :class="{ restocking: sweeping || arrived.length }">
      <ShopItemRow
        v-for="(tile, index) in tiles"
        :key="tile.item.id"
        class="shop-week-row"
        :class="{ out: !!tile.label, 'sweep-out': sweeping && !tile.pinned, 'sweep-in': arrived.includes(tile.item.id) }"
        :style="{ '--i': index }"
        :item="tile.item"
        :seed="index"
        tagged
        :price="tile.price"
        :label="tile.label"
        :short="tile.short"
        :deal="tile.deal"
        :pinned="tile.pinned"
        @click="picked = { from: 'weekly', id: tile.item.id }"
      />
    </div>
    <div class="shop-restock">
      <button
        type="button"
        class="shop-restock-key"
        :class="{ short: shop.restockRow.value.status === 'short' }"
        :disabled="shop.restockRow.value.status !== 'buy'"
        @click="restock"
      >
        <RefreshCw :size="14" aria-hidden="true" />Restock
        <span v-if="!restockUsed" class="price" :aria-label="`${shop.restockRow.value.price} ${shop.restockRow.value.currency}`"><StatIcon :name="shop.restockRow.value.currency" :size="13" />{{ shop.restockRow.value.price.toLocaleString('en-US') }}</span>
      </button>
      <p v-if="shop.restockRow.value.status === 'pinned'" class="shop-restock-note">Every item is pinned</p>
    </div>

    <div id="catalog" class="catalog-head">
      <SectionTitle title="Permanent shop"><BookOpen :size="20" class="section-icon" /></SectionTitle>
      <div class="shop-view-toggle" role="group" aria-label="View">
        <button type="button" class="shop-view-key" :class="{ selected: shopView.view === 'grid' }" :aria-pressed="shopView.view === 'grid'" aria-label="Grid" @click="shopView.setView('grid')"><LayoutGrid :size="18" /></button>
        <button type="button" class="shop-view-key" :class="{ selected: shopView.view === 'list' }" :aria-pressed="shopView.view === 'list'" aria-label="List" @click="shopView.setView('list')"><List :size="18" /></button>
      </div>
    </div>
    <div v-if="shopView.view === 'list'" class="item-list catalog-list">
      <ShopItemRow
        v-for="(icon, index) in icons"
        :key="icon.item.id"
        :class="{ owned: icon.owned }"
        :item="icon.item"
        :seed="index + 4"
        :price="icon.price"
        :label="icon.owned ? 'Owned' : undefined"
        :short="icon.short"
        @click="picked = { from: 'catalog', id: icon.item.id }"
      />
    </div>
    <div v-else class="catalog-grid">
      <button
        v-for="(icon, index) in icons"
        :key="icon.item.id"
        type="button"
        class="catalog-tile"
        :class="[`rarity-${icon.item.rarity}`, { owned: icon.owned, short: icon.short }]"
        :data-item="icon.item.id"
        :aria-label="icon.item.name"
        @click="picked = { from: 'catalog', id: icon.item.id }"
      >
        <span class="catalog-art-well"><ItemSparks :rarity="icon.item.rarity" :seed="index + 4" /><img class="catalog-art" :src="art(icon.item)" alt="" /></span>
        <span v-if="icon.owned" class="catalog-price spent">Owned</span>
        <span v-else class="catalog-price" :aria-label="`${icon.price} gold`"><StatIcon name="gold" :size="11" />{{ icon.price.toLocaleString('en-US') }}</span>
      </button>
    </div>
    <ShopItemCard
      :item="card?.item ?? null"
      :price="card?.price ?? 0"
      :state="card?.state ?? 'sold'"
      :pinnable="card?.pinnable"
      :pinned="card?.pinned"
      :can-pin="shop.canPin.value"
      @buy="buyPicked"
      @pin="pinPicked"
      @close="picked = null"
    />
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.shop-wares {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.item-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

/* The restock's sweep (3B): rows leave to the left and arrive from the right,
   a beat apart; nothing in the list takes a tap meanwhile. */
.shop-week.restocking {
  overflow-x: clip;
  pointer-events: none;
}

.sweep-out {
  animation: sweep-out 0.3s calc(var(--i) * 0.04s) ease-in forwards;
}

.sweep-in {
  animation: sweep-in 0.38s calc(var(--i) * 0.07s) cubic-bezier(0.2, 1.3, 0.5, 1) both;
}

@keyframes sweep-out {
  to {
    transform: translateX(-110%);
  }
}

@keyframes sweep-in {
  from {
    transform: translateX(110%);
  }
}

.catalog-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.catalog-head .section-title {
  flex: 1;
  min-width: 0;
}

.shop-view-toggle {
  flex: none;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 3px;
}

.shop-view-key {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
}

.shop-restock {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.shop-restock-key {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 14px;
  white-space: nowrap;
}

.shop-restock-key .price {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.catalog-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
}

/* Wider phones (docs/mockups/shop-wares-final.html). 440 to 479: the 390 phone's 85px
   tile, four across, spaced out with a margin at the sides. 480 up: five across, and
   from 640 six. The
   desktop's modal is 460px at any window width, so these stop at the phone layout. */
@media (min-width: 440px) and (max-width: 479px) {
  .catalog-grid {
    grid-template-columns: repeat(4, 85px);
    justify-content: space-between;
    gap: 10px 6px;
    padding: 0 10px;
  }
}

@media (min-width: 480px) and (max-width: 820px) {
  .catalog-grid {
    grid-template-columns: repeat(5, 1fr);
  }
}

@media (min-width: 640px) and (max-width: 820px) {
  .catalog-grid {
    grid-template-columns: repeat(6, 1fr);
  }
}

.catalog-tile {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 0;
}

.catalog-art-well {
  position: relative;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
}

/* A dark rarity rim round the silhouette and a soft rarity glow, as the Hero tab's rack. */
.catalog-art {
  --rim: color-mix(in srgb, var(--rarity) 55%, #000);
  width: var(--shop-art);
  height: var(--shop-art);
  max-width: none;
  image-rendering: pixelated;
  filter:
    drop-shadow(2px 0 0 var(--rim))
    drop-shadow(-2px 0 0 var(--rim))
    drop-shadow(0 2px 0 var(--rim))
    drop-shadow(0 -2px 0 var(--rim))
    drop-shadow(0 0 6px color-mix(in srgb, var(--rarity) 45%, transparent));
}

.catalog-price {
  min-height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
</style>
