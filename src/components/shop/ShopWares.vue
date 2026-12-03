<script setup lang="ts">
import { BookOpen, CalendarDays, RefreshCw } from 'lucide-vue-next';
import { computed, ref, watch } from 'vue';
import { catalogEntries, catalogPrice, catalogState, foundOf, weeklyPrice, weeklyState } from '../../game-engine';
import type { ItemDef, ItemRarity, WeeklyWare } from '../../game-engine';
import { useShop } from '../../composables/useShop';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import SectionTitle from '../ui/SectionTitle.vue';
import StatIcon from '../ui/StatIcon.vue';
import ShopBuyButton from './ShopBuyButton.vue';
import ShopItemCard from './ShopItemCard.vue';

// The Wares side (docs/mockups/shop-wares.html, B over C): the weekly shop's
// four on a 2×2 of velvet tiles, items never found at full price and deals
// (found before) at 30%, with the gem restock under them; then the permanent
// shop (#catalog) as one icon grid, best rarity first, every common and every
// item found, each priced at 60% on a strip under its art. Tapping an item,
// weekly or permanent, opens its card (ShopItemCard) to buy. The four are drawn on the first look
// each week and kept through a death or a prestige.
const characterStore = useCharacterStore();
const accountStore = useAccountStore();
const shop = useShop();
const baseUrl = import.meta.env.BASE_URL;

watch(
  () => shop.week.value === null,
  (stale) => {
    if (stale) shop.ensureStock();
  },
  { immediate: true },
);

const RARITY_NAMES: Record<ItemRarity, string> = { relic: 'Relic', epic: 'Epic', rare: 'Rare', uncommon: 'Uncommon', common: 'Common' };
const LABELS = { sold: 'Out of stock', owned: 'Owned' } as const;
const art = (item: ItemDef) => `${baseUrl}sprites/${item.icon}.png`;
const byId = (id: string) => catalogEntries(accountStore.account).find((entry) => entry.item.id === id)!.item;

/** A weekly ware's tile: its item, price, whether it's a deal, and its button. */
function tileOf(ware: WeeklyWare) {
  const item = byId(ware.itemId);
  const state = weeklyState(accountStore.account, characterStore.character, ware);
  return {
    item,
    state,
    price: weeklyPrice(accountStore.account, ware),
    deal: (state === 'buy' || state === 'short') && (!!ware.deal || foundOf(accountStore.account).includes(ware.itemId)),
    buyable: state === 'buy',
    short: state === 'short',
    label: state === 'sold' || state === 'owned' ? LABELS[state] : undefined,
  };
}
const tiles = computed(() => (shop.week.value?.wares ?? []).map(tileOf));

const restockLabel = computed(() => (shop.restockRow.value.status === 'used' ? 'Restocked today' : undefined));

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
  const found = at && (at.from === 'weekly' ? tiles.value : icons.value).find((entry) => entry.item.id === at.id);
  return found ? { item: found.item, price: found.price, state: found.state === 'unfound' ? 'sold' : found.state } : null;
});

function buyPicked() {
  const at = picked.value;
  if (at && (at.from === 'weekly' ? shop.buy(at.id) : shop.buyFromCatalog(at.id))) picked.value = null;
}
</script>

<template>
  <div class="shop-wares">
    <SectionTitle class="week-head" title="Weekly shop" :aside="`${shop.daysLeft.value}d left`"><CalendarDays :size="20" class="section-icon" /></SectionTitle>
    <div class="shop-week">
      <article v-for="tile in tiles" :key="tile.item.id" class="shop-week-tile" :class="[`rarity-${tile.item.rarity}`, { out: !!tile.label }]" @click="picked = { from: 'weekly', id: tile.item.id }">
        <span v-if="tile.deal" class="deal-tag">30%</span>
        <img class="week-art" :src="art(tile.item)" alt="" />
        <strong class="shop-name">{{ tile.item.name }}</strong>
        <span class="week-rarity">{{ RARITY_NAMES[tile.item.rarity] }}</span>
        <ShopBuyButton :price="tile.price" :buyable="tile.buyable" :short="tile.short" :label="tile.label" />
      </article>
    </div>
    <div class="shop-restock">
      <p class="shop-note">New four every Monday. One restock a day.</p>
      <button
        type="button"
        class="shop-restock-key"
        :class="{ short: shop.restockRow.value.status === 'short' }"
        :disabled="shop.restockRow.value.status !== 'buy'"
        @click="shop.restock()"
      >
        <template v-if="restockLabel">{{ restockLabel }}</template>
        <template v-else>
          <RefreshCw :size="14" aria-hidden="true" />Restock
          <span class="price" :aria-label="`${shop.restockRow.value.gems} gems`"><StatIcon name="gems" :size="13" />{{ shop.restockRow.value.gems }}</span>
        </template>
      </button>
    </div>

    <SectionTitle id="catalog" title="Permanent shop" aside="60%"><BookOpen :size="20" class="section-icon" /></SectionTitle>
    <div class="catalog-grid">
      <button
        v-for="icon in icons"
        :key="icon.item.id"
        type="button"
        class="catalog-tile"
        :class="[`rarity-${icon.item.rarity}`, { owned: icon.owned, short: icon.short }]"
        :data-item="icon.item.id"
        :aria-label="icon.item.name"
        @click="picked = { from: 'catalog', id: icon.item.id }"
      >
        <span class="catalog-art-well"><img class="catalog-art" :src="art(icon.item)" alt="" /></span>
        <span v-if="icon.owned" class="catalog-price owned">Owned</span>
        <span v-else class="catalog-price" :aria-label="`${icon.price} gold`"><StatIcon name="gold" :size="11" />{{ icon.price.toLocaleString('en-US') }}</span>
      </button>
    </div>
    <ShopItemCard :item="card?.item ?? null" :price="card?.price ?? 0" :state="card?.state ?? 'sold'" @buy="buyPicked" @close="picked = null" />
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.shop-wares {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.shop-week {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.shop-week-tile {
  position: relative;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 12px 8px 8px;
  text-align: center;
}

.shop-week-tile .shop-name {
  min-height: 2.3em;
  display: flex;
  align-items: center;
}

.shop-week-tile .shop-buy {
  align-self: stretch;
}

.week-art {
  width: 64px;
  height: 64px;
  max-width: none;
  image-rendering: pixelated;
}

.deal-tag {
  position: absolute;
  top: 6px;
  right: 6px;
}

.shop-restock {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.shop-note {
  margin: 0;
  text-align: center;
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

.catalog-tile {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  padding: 0;
}

.catalog-art-well {
  aspect-ratio: 1;
  display: grid;
  place-items: center;
}

.catalog-art {
  width: var(--rack-art);
  height: var(--rack-art);
  max-width: none;
  image-rendering: pixelated;
}

.catalog-price {
  min-height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
</style>
