<script setup lang="ts">
import { ref } from 'vue';
import { Coins } from 'lucide-vue-next';
import { useCenteredArt } from '../../composables/useCenteredArt';
import { useDailyPurse } from '../../composables/useDailyPurse';
import { useModalPriority } from '../../composables/useModalPriority';
import Modal from './Modal.vue';
import StatIcon from './StatIcon.vue';

// The daily purse (docs/mockups/daily-login.html, option A): the shopkeeper's
// room across the top, the day's gold in a sunk well, and Claim. On every
// 7th login day the login bonus's gems sit in a smaller well under the gold,
// paid with the claim. Shows before the Daily update (useModalPriority).
const { gold, loginGems, claim } = useDailyPurse();
const { purseVisible } = useModalPriority();
const baseUrl = import.meta.env.BASE_URL;

// The shop backdrop at 2 CSS px per art pixel, as on the Shop tab.
const ART_W = 432;
const ART_H = 232;
const strip = ref<HTMLElement | null>(null);
const offset = useCenteredArt(strip, ART_W);
</script>

<template>
  <Modal :model-value="purseVisible" :dismissible="false" max-width="420px">
    <div class="purse">
      <div ref="strip" class="purse-strip" :style="{ '--art-w': `${ART_W}px`, '--art-h': `${ART_H}px`, '--art-x': `${offset}px` }">
        <img class="purse-room" :src="`${baseUrl}sprites/home/shop.png`" alt="" />
        <h3 class="purse-title">A new day</h3>
      </div>

      <p class="purse-gold" :aria-label="`${gold} gold`">
        <Coins :size="30" aria-hidden="true" />
        <b>+{{ gold.toLocaleString('en-US') }}</b>
      </p>
      <p class="purse-line">The merchant leaves a purse at your door.</p>

      <p v-if="loginGems" class="purse-login" :aria-label="`${loginGems} gems, 7 days`">
        <StatIcon name="gems" :size="18" /><b>+{{ loginGems }}</b>7 days
      </p>

      <button type="button" class="claim primary-button" @click="claim"><Coins :size="18" aria-hidden="true" />Claim</button>
    </div>
  </Modal>
</template>

<style scoped>
/* The strip runs to the popup's edges and top, as on the level-up popup: past
   the scroll box's padding (1rem 1.25rem) and the empty header's gap (0.75rem). */
.purse-strip {
  position: relative;
  height: 120px;
  margin: calc(-1rem - 0.75rem) -1.25rem 0.9rem;
  overflow: hidden;
  background: #07080c;
  border-bottom: 3px solid var(--card-lip, #0e0e19);
}

/* Shifted up 24 art px, so the strip shows the shopkeeper and his counter. */
.purse-room {
  position: absolute;
  left: var(--art-x);
  top: -48px;
  width: var(--art-w);
  height: var(--art-h);
  max-width: none;
  image-rendering: pixelated;
}

/* Night behind the title, and a little at the foot. */
.purse-strip::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(rgba(8, 8, 17, 0.55), rgba(8, 8, 17, 0.1) 60%, rgba(8, 8, 17, 0.5));
  pointer-events: none;
}

.purse-title {
  position: absolute;
  z-index: 1;
  top: 14px;
  left: 1.25rem;
  margin: 0;
  font-family: var(--heading);
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: #f4f4fa;
}

/* The gold in a sunk well. */
.purse-gold {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin: 0;
  padding: 14px 0 12px;
  color: var(--icon-coin);
  background: var(--code-bg);
  clip-path: polygon(0 2px, 2px 2px, 2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px));
  box-shadow: inset 2px 2px 0 var(--sunk-hi), inset -2px -2px 0 var(--sunk-lo);
}

.purse-gold b {
  font-family: var(--heading);
  font-size: 2.4rem;
  line-height: 1;
  text-shadow: 0 2px 0 #000;
  font-variant-numeric: tabular-nums;
}

.purse-line {
  margin: 8px 0 0;
  font-size: 0.875rem;
  text-align: center;
  color: var(--text);
}

/* The login bonus: a smaller well under the gold. */
.purse-login {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin: 12px 0 0;
  padding: 8px 0;
  font-size: 0.875rem;
  color: var(--text);
  background: var(--code-bg);
  clip-path: polygon(0 2px, 2px 2px, 2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px));
  box-shadow: inset 2px 2px 0 var(--sunk-hi), inset -2px -2px 0 var(--sunk-lo);
}

.purse-login b {
  margin-right: 4px;
  font-family: var(--heading);
  font-size: 1.2rem;
  line-height: 1;
  color: var(--icon-gem);
  text-shadow: 0 1px 0 #000;
}

.claim {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  margin-top: 1rem;
}
</style>
