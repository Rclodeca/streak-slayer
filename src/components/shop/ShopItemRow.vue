<script setup lang="ts">
import type { ItemDef } from '../../game-engine';
import StatIcon from '../ui/StatIcon.vue';
import ShopItemLines from './ShopItemLines.vue';

// An item as a row (docs/mockups/shop-list-view.html, D): its socket, its name,
// its stats as icons and its effect, and the tiles' price plate on the right.
// The whole row is the button; tapping it opens the item's card, as a tile does.
// `label` (Sold, Owned) stands in for the price.
defineProps<{ item: ItemDef; price: number; label?: string; short?: boolean; deal?: boolean }>();
const baseUrl = import.meta.env.BASE_URL;
</script>

<template>
  <button type="button" class="shop-item-row" :class="[`rarity-${item.rarity}`, { short }]" :data-item="item.id" :aria-label="item.name">
    <span class="shop-socket">
      <span v-if="deal" class="deal-tag">30%</span>
      <img class="shop-art" :src="`${baseUrl}sprites/${item.icon}.png`" alt="" />
    </span>
    <span class="shop-mid">
      <strong class="shop-name">{{ item.name }}</strong>
      <ShopItemLines :item="item" bare />
    </span>
    <span v-if="label" class="catalog-price spent">{{ label }}</span>
    <span v-else class="catalog-price" :aria-label="`${price} gold`"><StatIcon name="gold" :size="12" />{{ price.toLocaleString('en-US') }}</span>
  </button>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. Sizes as ShopWareRow's. */
.shop-item-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 7px 8px 7px 7px;
  text-align: left;
}

.shop-socket {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: var(--rack-slot);
  height: var(--rack-slot);
  overflow: hidden;
}

.shop-art {
  width: var(--rack-art);
  height: var(--rack-art);
  max-width: none;
  image-rendering: pixelated;
}

.deal-tag {
  position: absolute;
  z-index: 1;
  top: 2px;
  right: 2px;
}

.shop-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.catalog-price {
  flex: none;
  width: 66px;
  min-height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}
</style>
