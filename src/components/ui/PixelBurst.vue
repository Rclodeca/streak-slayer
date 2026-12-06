<script setup lang="ts">
import { computed } from 'vue';

// Square bits thrown out from the middle of whatever holds it, once, then gone:
// a hero's dust as a look goes on (useSkinUnveil), a talent's sparks as a rank
// lands. The holder places it (it fills the holder) and remounts it to replay.
const props = withDefaults(defineProps<{ color: string; count?: number; spread?: number }>(), { count: 14, spread: 56 });

// Spread evenly round the circle, each a little off its line and its reach.
const bits = computed(() =>
  Array.from({ length: props.count }, (_, i) => {
    const angle = (i / props.count) * Math.PI * 2 + (i % 3) * 0.35;
    const reach = props.spread * (0.6 + ((i * 7) % 5) * 0.1);
    return { '--x': `${Math.round(Math.cos(angle) * reach)}px`, '--y': `${Math.round(Math.sin(angle) * reach)}px`, '--d': `${550 + ((i * 3) % 4) * 70}ms` };
  }),
);
</script>

<template>
  <span class="pixel-burst" :style="{ '--bit': color }" aria-hidden="true"><i v-for="(bit, i) in bits" :key="i" :style="bit" /></span>
</template>

<style scoped>
.pixel-burst {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.pixel-burst i {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 5px;
  height: 5px;
  margin: -2px 0 0 -2px;
  background: var(--bit);
  opacity: 0;
  animation: fly var(--d) cubic-bezier(0.2, 0.8, 0.4, 1) forwards;
}

@keyframes fly {
  from {
    opacity: 1;
    transform: none;
  }
  to {
    opacity: 0;
    transform: translate(var(--x), var(--y));
  }
}

@media (prefers-reduced-motion: reduce) {
  .pixel-burst {
    display: none;
  }
}
</style>
