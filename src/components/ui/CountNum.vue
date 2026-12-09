<script setup lang="ts">
import { computed, toRef } from 'vue';
import { useCountUp } from '../../composables/useCountUp';
import StatIcon from './StatIcon.vue';
import type { StatIconName } from './statIcons';

// An icon and a number that counts up or down when it changes (the purse's gold and
// gems; docs/mockups/purse-count.html, A): pale gold while it climbs, red while it
// falls, and the icon hops or dips. Counting lives in useCountUp.
const props = defineProps<{ icon: StatIconName; value: number; size?: number }>();
const { shown, dir, pulse } = useCountUp(toRef(props, 'value'));
const text = computed(() => shown.value.toLocaleString('en-US'));
</script>

<template>
  <span class="count-num">
    <span :key="`i${pulse}`" class="count-icon" :class="pulse ? dir : ''"><StatIcon :name="icon" :size="size" /></span>
    <span :key="`n${pulse}`" class="count-val" :class="pulse ? dir : ''">{{ text }}</span>
  </span>
</template>

<style scoped>
.count-num {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.count-icon {
  display: inline-flex;
}

/* Stepped, so the motion stays chunky; only transforms and colour. */
.count-icon.up {
  animation: count-hop 0.32s steps(4);
}

.count-icon.down {
  animation: count-dip 0.32s steps(4);
}

.count-val.up {
  animation: count-tint-up 0.7s steps(7) both;
}

.count-val.down {
  animation: count-tint-down 0.7s steps(7) both;
}

@keyframes count-hop {
  40% {
    transform: translateY(-3px) scale(1.18);
  }
}

@keyframes count-dip {
  40% {
    transform: translateY(2px) scale(0.86);
  }
}

@keyframes count-tint-up {
  0%,
  70% {
    color: #f6e3a0;
  }
}

@keyframes count-tint-down {
  0%,
  70% {
    color: #e0766b;
  }
}

@media (prefers-reduced-motion: reduce) {
  .count-icon,
  .count-val {
    animation: none;
  }
}
</style>
