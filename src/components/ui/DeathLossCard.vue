<script setup lang="ts">
import { computed } from 'vue';
import { ChevronsDown } from 'lucide-vue-next';
import { formatCompact } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import ItemLines from './ItemLines.vue';
import StatIcon from './StatIcon.vue';
import { baseSpriteUrl } from './spriteUrl';

// The "You'll lose" card, shared by the death screen and the dungeon fall so a change
// to one lands on both: the item the fall drops (with its stats), then the levels and
// gold Continue takes. Each part shows only above zero; with nothing to lose the card
// is not drawn. The parent sets the card's own look (its class lands on this root).
const props = withDefaults(defineProps<{ item?: ItemDef; factor?: number; toll: { levels: number; gold: number; items: number } }>(), { item: undefined, factor: 1 });
// A lost item with no item named (it was sold since the fall) shows as a plain line.
const bareItem = computed(() => props.toll.items > 0 && !props.item);
const hasLosses = computed(() => props.toll.levels > 0 || props.toll.gold > 0 || bareItem.value);
</script>

<template>
  <section v-if="item || hasLosses" class="loss-card">
    <p class="cost-label">You'll lose</p>
    <div v-if="item" class="drop" :style="{ '--rarity': `var(--rarity-${item.rarity})` }">
      <span class="drop-frame"><img :src="baseSpriteUrl(item.icon)" alt="" /></span>
      <span class="drop-text">
        <ItemLines :item="item" :factor="factor" short />
        <span class="drop-tag">Dropped</span>
      </span>
    </div>
    <ul v-if="hasLosses" class="losses">
      <li v-if="toll.levels" class="loss"><ChevronsDown :size="16" />−{{ toll.levels }} level{{ toll.levels === 1 ? '' : 's' }}</li>
      <li v-if="toll.gold" class="loss"><StatIcon name="gold" :size="15" />−{{ formatCompact(toll.gold) }} gold</li>
      <li v-if="bareItem" class="loss">−1 item</li>
    </ul>
  </section>
</template>

<style scoped>
.loss-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cost-label {
  margin: 0 0 -2px;
  color: var(--dg-label, #9a9ab8);
  font: 700 11px var(--sans);
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

/* The item the fall drops, with its stats (ItemLines, icon and number only): the rarity
   above the name, the bonuses in a row, the effect in its rarity's colour. */
.drop {
  display: flex;
  align-items: center;
  gap: 12px;
}

.drop-frame {
  display: grid;
  flex: none;
  width: 72px;
  height: 72px;
  place-items: center;
  background: color-mix(in srgb, var(--rarity) 14%, #12131c);
  box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--rarity) 75%, #000);
  clip-path: var(--px2);
}

.drop-frame img {
  width: 64px;
  height: 64px;
  image-rendering: pixelated;
}

.drop-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.drop-text :deep(.gear-text) {
  gap: 3px;
}

.drop-text :deep(.gear-tags) {
  order: -1;
}

.drop-text :deep(.gear-name) {
  color: var(--dg-text-h, var(--text-h));
  font: 700 17px/1.15 var(--serif);
  overflow-wrap: anywhere;
}

.drop-text :deep(.gear-rarity) {
  color: var(--rarity);
  font: 600 12.5px var(--sans);
  letter-spacing: 0;
  text-transform: capitalize;
}

.drop-text :deep(.gear-bonuses) {
  gap: 3px 14px;
  margin-top: 2px;
}

.drop-text :deep(.gear-bonus) {
  gap: 5px;
  font: 700 14.5px var(--sans);
}

.drop-text :deep(.gear-effect) {
  font: italic 500 13.5px/1.25 var(--sans);
}

.drop-tag {
  margin-top: 3px;
  color: #ef8a7c;
  font: 700 12px var(--sans);
}

.losses {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.loss {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 8px 10px;
  color: #ef8a7c;
  font: 700 16px var(--sans);
  font-variant-numeric: tabular-nums;
  background: #12131c;
  box-shadow:
    inset 0 3px 0 rgba(0, 0, 0, 0.35),
    inset 0 0 0 1px #2c2c47;
  clip-path: var(--px2);
}
</style>
