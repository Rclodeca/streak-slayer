<script setup lang="ts">
import { UserRound } from 'lucide-vue-next';
import { computed } from 'vue';
import { useBodyScrollLock } from '../../composables/useBodyScrollLock';
import { useModalPriority } from '../../composables/useModalPriority';
import { useShop } from '../../composables/useShop';
import { useCharacterStore } from '../../store/characterStore';
import ItemSparks from '../ui/ItemSparks.vue';

// A rare-or-better item just bought, on its own screen (docs/mockups/shop-bought.html, B):
// it drops into a big socket over rays in its rarity's colour, with its name
// and Worn, until the player taps anywhere. Common and uncommon buys show in the
// toast instead (useShop). A cleared dungeon's relic shows here too, won: Worn
// only if a slot was open, else Make room follows Onward. Mounted once in AppShell.
const { bought, won, dismissBought } = useShop();
const { boughtRevealVisible } = useModalPriority();
const characterStore = useCharacterStore();
const worn = computed(() => !!bought.value && characterStore.character.equippedItemIds.includes(bought.value.id));
const baseUrl = import.meta.env.BASE_URL;
useBodyScrollLock(() => boughtRevealVisible.value && !!bought.value);
</script>

<template>
  <Teleport to="body">
    <div v-if="boughtRevealVisible && bought" class="bought-reveal" :class="`rarity-${bought.rarity}`" role="dialog" aria-modal="true" :aria-label="`${bought.name} ${won ? 'won' : 'bought'}`" @click="dismissBought">
      <span class="rays" aria-hidden="true" />
      <span class="kicker">Yours</span>
      <span class="socket">
        <ItemSparks :rarity="bought.rarity" />
        <img :src="`${baseUrl}sprites/${bought.icon}.png`" alt="" />
      </span>
      <strong class="name">{{ bought.name }}</strong>
      <span class="rarity">{{ bought.rarity }}</span>
      <span v-if="worn" class="worn"><UserRound :size="14" aria-hidden="true" />Worn</span>
      <button type="button" class="onward primary-button" @click.stop="dismissBought">Onward</button>
    </div>
  </Teleport>
</template>

<style scoped>
.rarity-rare {
  --rarity: var(--rarity-rare);
}

.rarity-epic {
  --rarity: var(--rarity-epic);
}

.rarity-relic {
  --rarity: var(--rarity-relic);
}

.bought-reveal {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: env(safe-area-inset-top, 0px) 16px env(safe-area-inset-bottom, 0px);
  overflow: hidden;
  background: rgba(2, 3, 6, 0.86);
  text-align: center;
  animation: fade-in 0.2s;
}

.rays {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 560px;
  height: 560px;
  margin: -320px 0 0 -280px;
  opacity: 0.55;
  background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--rarity) 60%, transparent) 0 6deg, transparent 6deg 22.5deg);
  -webkit-mask: radial-gradient(circle, #000 10%, transparent 60%);
  mask: radial-gradient(circle, #000 10%, transparent 60%);
  animation: spin 14s linear infinite;
  pointer-events: none;
}

.kicker {
  position: relative;
  font: 700 0.6875rem var(--heading);
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--brass-solid);
  animation: rise 0.4s 0.35s both;
}

.socket {
  position: relative;
  width: 140px;
  height: 140px;
  display: grid;
  place-items: center;
  clip-path: var(--px3);
  background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--rarity) 60%, #0a0a14) 0, #07070e 82%);
  box-shadow:
    inset 0 0 0 2px color-mix(in srgb, var(--rarity) 82%, #000),
    inset 4px 4px 0 rgba(0, 0, 0, 0.5),
    inset -4px -4px 0 color-mix(in srgb, var(--rarity) 52%, #000);
  animation: drop 0.5s cubic-bezier(0.2, 1.6, 0.5, 1) both;
}

.socket img {
  position: relative;
  width: 112px;
  height: 112px;
  image-rendering: pixelated;
  --rim: color-mix(in srgb, var(--rarity) 55%, #000);
  filter: drop-shadow(2px 0 0 var(--rim)) drop-shadow(-2px 0 0 var(--rim)) drop-shadow(0 2px 0 var(--rim)) drop-shadow(0 -2px 0 var(--rim))
    drop-shadow(0 0 6px color-mix(in srgb, var(--rarity) 45%, transparent));
}

.name {
  position: relative;
  margin-top: 8px;
  font: 700 1.375rem var(--serif);
  color: var(--text-h);
  animation: rise 0.4s 0.25s both;
}

.rarity {
  position: relative;
  font: 700 0.7rem var(--heading);
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--rarity);
  animation: rise 0.4s 0.25s both;
}

.worn {
  position: relative;
  margin-top: 4px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: 700 0.8125rem var(--sans);
  color: var(--text);
  animation: rise 0.4s 0.45s both;
}

.onward {
  position: relative;
  width: 200px;
  min-height: 48px;
  margin-top: 18px;
  animation: rise 0.4s 0.6s both;
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes drop {
  from {
    transform: translateY(-60px) scale(0.6);
    opacity: 0;
  }
}

@keyframes rise {
  from {
    transform: translateY(8px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bought-reveal,
  .rays,
  .kicker,
  .socket,
  .name,
  .rarity,
  .worn,
  .onward {
    animation: none;
  }
}
</style>
