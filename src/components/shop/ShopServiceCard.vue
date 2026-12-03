<script setup lang="ts">
import { ref } from 'vue';
import type { ServiceId } from '../../game-engine';
import { useCenteredArt } from '../../composables/useCenteredArt';
import ShopBuyButton from './ShopBuyButton.vue';

// One upgrade, always open (docs/mockups/services-rotation.html, without the
// rotation): its scene across the top, its name and what it does, and the buy
// button with its next price. The scene is 216 x
// 64 art px at 2 CSS px per art pixel, as wide as the other backdrops,
// centred by a whole-px offset and cropped evenly on narrow phones.
const ART_W = 432;
defineProps<{
  id: ServiceId;
  name: string;
  text: string;
  price: number;
  buyable: boolean;
  short?: boolean;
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
  <article class="shop-featured upgrade-card">
    <div ref="frame" class="velvet" :style="{ '--art-x': `${offset}px` }">
      <img class="service-scene" :src="`${baseUrl}sprites/services/${id}-scene.png`" alt="" />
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

.featured-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 12px 12px;
}

.shop-text {
  margin: 0;
}

.featured-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 4px;
}
</style>
