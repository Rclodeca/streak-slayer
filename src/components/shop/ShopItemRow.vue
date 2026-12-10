<script setup lang="ts">
import { Pin } from 'lucide-vue-next';
import type { ItemDef } from '../../game-engine';
import ItemSparks from '../ui/ItemSparks.vue';
import StatIcon from '../ui/StatIcon.vue';
import ShopItemLines from './ShopItemLines.vue';

// An item as a row (docs/mockups/shop-list-view.html, D): its socket, its name,
// its stats as icons and its effect, and the tiles' price plate on the right.
// The whole row is the button; tapping it opens the item's card, as a tile does.
// `label` (Sold, Owned) stands in for the price; `seed` (the row's index) offsets
// the sparks so rows never pulse together. `tagged` puts the rarity after the
// name, as on the weekly shop (docs/mockups/shop-rarity-groups.html, G).
// `pinned` puts a brass "Pinned" strip over the price (docs/mockups/shop-pin-5.html, C).
defineProps<{ item: ItemDef; price: number; label?: string; short?: boolean; deal?: boolean; seed?: number; tagged?: boolean; pinned?: boolean }>();
const baseUrl = import.meta.env.BASE_URL;
</script>

<template>
  <button type="button" class="shop-item-row" :class="[`rarity-${item.rarity}`, { short }]" :data-item="item.id" :aria-label="item.name">
    <span class="shop-socket">
      <ItemSparks :rarity="item.rarity" :seed="seed" />
      <span v-if="deal" class="deal-tag">30%</span>
      <img class="shop-art" :src="`${baseUrl}sprites/${item.icon}.png`" alt="" />
    </span>
    <span class="shop-mid">
      <span class="shop-title">
        <strong class="shop-name">{{ item.name }}</strong>
        <span v-if="tagged" class="shop-rarity">{{ item.rarity }}</span>
      </span>
      <ShopItemLines :item="item" bare />
    </span>
    <span class="shop-end">
      <span v-if="pinned" class="pin-strip"><Pin :size="10" aria-hidden="true" />Pinned</span>
      <span v-if="label" class="catalog-price spent">{{ label }}</span>
      <span v-else class="catalog-price" :aria-label="`${price} gold`"><StatIcon name="gold" :size="12" />{{ price.toLocaleString('en-US') }}</span>
    </span>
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

/* A dark rarity rim round the silhouette and a soft rarity glow, as the grid tiles' art. */
.shop-art {
  --rim: color-mix(in srgb, var(--rarity) 55%, #000);
  width: var(--rack-art);
  height: var(--rack-art);
  max-width: none;
  image-rendering: pixelated;
  filter:
    drop-shadow(2px 0 0 var(--rim))
    drop-shadow(-2px 0 0 var(--rim))
    drop-shadow(0 2px 0 var(--rim))
    drop-shadow(0 -2px 0 var(--rim))
    drop-shadow(0 0 6px color-mix(in srgb, var(--rarity) 45%, transparent));
}

.deal-tag {
  position: absolute;
  z-index: 1;
  top: 2px;
  right: 2px;
}

.shop-end {
  flex: none;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.pin-strip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 66px;
  height: 16px;
  padding: 0 4px;
}

.pin-strip :deep(svg) {
  transform: rotate(35deg);
}

.pin-strip :deep(path) {
  fill: currentColor;
}

.shop-mid {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.shop-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 8px;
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
