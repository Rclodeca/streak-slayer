<script setup lang="ts">
import { computed } from 'vue';
import { baseSpriteUrl } from '../ui/spriteUrl';

// The hero whole, stood in the slice of their home base right behind them, as
// the Hero tab draws them (HomeBase): the room's centre column, the hero's
// feet 15 art px above its foot. `row` is the menu's account row (1 CSS px per
// art px), `banner` the Account page's (2, the Hero tab's own size). Framed in
// the prestige colour (--c, --d from the parent).
const props = defineProps<{ heroArt: string; roomArt: string; size: 'row' | 'banner' }>();
const roomUrl = computed(() => `${import.meta.env.BASE_URL}sprites/${props.roomArt}.png`);
</script>

<template>
  <span class="hero-in-room" :class="size">
    <img class="room" :src="roomUrl" alt="" />
    <img class="hero" :src="baseSpriteUrl(heroArt)" alt="" />
  </span>
</template>

<style scoped>
.hero-in-room {
  position: relative;
  flex: none;
  display: block;
  overflow: hidden;
  background: #0a0c12;
  clip-path: var(--px3, none);
}

/* The rim over the art. */
.hero-in-room::after {
  content: '';
  position: absolute;
  inset: 0;
  box-shadow:
    inset 3px 3px 0 var(--c),
    inset -3px -3px 0 var(--d);
}

.room,
.hero {
  position: absolute;
  max-width: none;
  image-rendering: pixelated;
}

.row {
  width: 70px;
  height: 70px;
}

.row .room {
  width: 216px;
  left: -73px;
  top: -34px;
}

.row .hero {
  width: 64px;
  left: 3px;
  top: 3px;
}

.banner {
  width: 134px;
  height: 150px;
}

.banner .room {
  width: 432px;
  left: -149px;
  top: -71px;
}

.banner .hero {
  width: 128px;
  left: 3px;
  top: 3px;
}
</style>
