<script setup lang="ts">
import { ref } from 'vue';
import { Lock } from 'lucide-vue-next';
import type { ServiceId } from '../../game-engine';
import { useCenteredArt } from '../../composables/useCenteredArt';
import ShopBuyButton from './ShopBuyButton.vue';

// One upgrade (docs/mockups/services-rotation.html, without the
// rotation): its scene across the top, its name and what it does, and the buy
// button with its next price. A `sealed` one (docs/mockups/upgrades-locked.html,
// A) has its scene dimmed under a padlock, its button reading the level it
// opens at. The scene is 216 x 64 art px at 2 CSS px per art pixel, as wide as
// the other backdrops, centred by a whole-px offset and cropped evenly on
// narrow phones.
const ART_W = 432;
defineProps<{
  id: ServiceId;
  name: string;
  text: string;
  price: number;
  buyable: boolean;
  short?: boolean;
  sealed?: boolean;
  label?: string;
  /** What a buy changes, e.g. "7 → 8 slots". */
  change?: string;
}>();
defineEmits<{ buy: [] }>();
const baseUrl = import.meta.env.BASE_URL;

const frame = ref<HTMLElement | null>(null);
const offset = useCenteredArt(frame, ART_W);
</script>

<template>
  <article class="shop-featured upgrade-card" :class="{ sealed }">
    <div ref="frame" class="velvet" :style="{ '--art-x': `${offset}px` }">
      <img class="service-scene" :src="`${baseUrl}sprites/services/${id}-scene.png`" alt="" />
      <Lock v-if="sealed" class="sealed-lock" :size="34" aria-hidden="true" />
    </div>
    <div class="featured-body">
      <strong class="shop-name">{{ name }}</strong>
      <p class="shop-text">{{ text }}</p>
      <p v-if="change" class="shop-text service-change">{{ change }}</p>
      <div class="featured-foot">
        <ShopBuyButton :price="price" :buyable="buyable" :short="short" :label="label" @buy="$emit('buy')" />
      </div>
    </div>
  </article>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.velvet {
  position: relative;
  height: 128px;
  overflow: hidden;
}

.service-scene {
  position: absolute;
  left: var(--art-x);
  top: 0;
  width: 432px;
  height: 128px;
  max-width: none;
  image-rendering: pixelated;
}

.sealed-lock {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
}

.featured-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  column-gap: 10px;
  row-gap: 5px;
  padding: 10px 12px 12px;
}

/* The name runs across; the text sits left with the buy button to its right. */
.shop-name {
  grid-column: 1 / -1;
}

.shop-text {
  grid-column: 1;
  margin: 0;
}

.featured-foot {
  grid-column: 2;
  grid-row: 2 / span 2;
  align-self: center;
  display: flex;
  justify-content: flex-end;
}
</style>
