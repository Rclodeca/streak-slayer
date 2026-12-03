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
import ShopWareRow from './ShopWareRow.vue';

// The Wares side (docs/mockups/shop-wares.html, B over C): this week's four
// on a 2×2 of velvet tiles, items never found at full price and deals (found
// before) at 30%, with the gem restock under them; then the permanent shop
// (#catalog) as an icon grid by rarity, best first, every common and uncommon
// and every item found, the rest dark shapes. Tapping an icon shows its row
// under its grid, to buy at 60%. The four are drawn on the first look each
// week and kept through a death or a prestige.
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
    price: weeklyPrice(accountStore.account, ware),
    deal: !!ware.deal || foundOf(accountStore.account).includes(ware.itemId),
    buyable: state === 'buy',
    short: state === 'short',
    label: state === 'sold' || state === 'owned' ? LABELS[state] : undefined,
  };
}
const tiles = computed(() => (shop.week.value?.wares ?? []).map(tileOf));

const restockLabel = computed(() => (shop.restockRow.value.status === 'used' ? 'Restocked today' : undefined));

/** The permanent shop by rarity: each icon, found or a dark shape, and whether the hero holds it. */
const groups = computed(() => {
  const entries = catalogEntries(accountStore.account);
  return (['relic', 'epic', 'rare', 'uncommon', 'common'] as const).map((rarity) => {
    const icons = entries.filter((entry) => entry.item.rarity === rarity).map(({ item, found }) => ({ item, found, owned: characterStore.character.ownedItemIds.includes(item.id) }));
    return { rarity, title: `${RARITY_NAMES[rarity]}s`, found: icons.filter((icon) => icon.found).length, icons };
  });
});

const picked = ref<string | null>(null);
/** The tapped icon's row: its price and button. */
const peek = computed(() => {
  if (!picked.value) return null;
  const item = byId(picked.value);
  const state = catalogState(accountStore.account, characterStore.character, item.id);
  return { item, price: catalogPrice(item.rarity), buyable: state === 'buy', short: state === 'short', label: state === 'owned' ? 'Owned' : undefined };
});

function pick(itemId: string) {
  picked.value = picked.value === itemId ? null : itemId;
}
</script>

<template>
  <div class="shop-wares">
    <SectionTitle class="week-head" title="This week" :aside="`${shop.daysLeft.value}d left`"><CalendarDays :size="20" class="section-icon" /></SectionTitle>
    <div class="shop-week">
      <article v-for="tile in tiles" :key="tile.item.id" class="shop-week-tile" :class="[`rarity-${tile.item.rarity}`, { out: !!tile.label }]">
        <span v-if="tile.deal" class="deal-tag">30%</span>
        <img class="week-art" :src="art(tile.item)" alt="" />
        <strong class="shop-name">{{ tile.item.name }}</strong>
        <span class="week-rarity">{{ RARITY_NAMES[tile.item.rarity] }}</span>
        <ShopBuyButton :price="tile.price" :buyable="tile.buyable" :short="tile.short" :label="tile.label" @buy="shop.buy(tile.item.id)" />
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

    <SectionTitle id="catalog" title="Catalog" aside="60%"><BookOpen :size="20" class="section-icon" /></SectionTitle>
    <section v-for="group in groups" :key="group.rarity" class="catalog-group" :class="`rarity-${group.rarity}`">
      <h3 class="catalog-rarity">{{ group.title }}<small>{{ group.found }} of {{ group.icons.length }} found</small></h3>
      <div class="catalog-grid">
        <template v-for="icon in group.icons" :key="icon.item.id">
          <button
            v-if="icon.found"
            type="button"
            class="catalog-tile"
            :class="[`rarity-${icon.item.rarity}`, { picked: picked === icon.item.id }]"
            :data-item="icon.item.id"
            :aria-label="icon.item.name"
            :aria-pressed="picked === icon.item.id"
            @click="pick(icon.item.id)"
          >
            <img class="catalog-art" :src="art(icon.item)" alt="" />
            <span v-if="icon.owned" class="catalog-owned">Owned</span>
          </button>
          <span v-else class="catalog-tile unfound" :data-item="icon.item.id" role="img" aria-label="Not yet found">
            <img class="catalog-art" :src="art(icon.item)" alt="" />
          </span>
        </template>
      </div>
      <ShopWareRow
        v-if="peek && peek.item.rarity === group.rarity"
        class="catalog-peek"
        kind="item"
        :name="peek.item.name"
        :item="peek.item"
        :price="peek.price"
        :buyable="peek.buyable"
        :short="peek.short"
        :label="peek.label"
        @buy="shop.buyFromCatalog(peek.item.id)"
      />
    </section>
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.shop-wares,
.catalog-group {
  display: flex;
  flex-direction: column;
}

.shop-wares {
  gap: 12px;
}

.catalog-group {
  gap: 8px;
}

.shop-week {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.shop-week-tile {
  position: relative;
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

.catalog-rarity {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 0 0;
}

.catalog-rarity small {
  margin-left: auto;
}

.catalog-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}

.catalog-tile {
  position: relative;
  aspect-ratio: 1;
  min-height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
}

.catalog-art {
  width: var(--rack-art);
  height: var(--rack-art);
  max-width: none;
  image-rendering: pixelated;
}

.catalog-owned {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 3px;
}
</style>
