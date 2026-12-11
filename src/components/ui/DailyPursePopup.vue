<script setup lang="ts">
import { computed, ref } from 'vue';
import { Check, Coins } from 'lucide-vue-next';
import { useCenteredArt } from '../../composables/useCenteredArt';
import { useDailyPurse } from '../../composables/useDailyPurse';
import { gain } from '../../composables/useMoneyFlight';
import { useModalPriority } from '../../composables/useModalPriority';
import { LOGIN_BONUS } from '../../game-engine';
import Modal from './Modal.vue';
import StatIcon from './StatIcon.vue';

// The daily purse (docs/mockups/daily-login.html, option A, with the day boxes
// of purse-week-boxes.html): the shopkeeper's room across the top, the day's
// gold in a sunk well (the 7th's gems beside it), the set of seven as boxes
// four over three, and Claim. Claimed days are checked off in red, today is
// lifted, day 7 shows only its gems (it pays its gold too). Shows before the
// Daily update (useModalPriority). Claim flies the gold (and gems) out of the well into
// the purse (useMoneyFlight); the popup stays up until they land.
const { gold, week, dayIndex, loginGems, claim } = useDailyPurse();
const goldEl = ref<HTMLElement | null>(null);
const gemsEl = ref<HTMLElement | null>(null);
const holding = ref(false);
async function take() {
  if (holding.value) return;
  const paid = gold.value;
  const gems = loginGems.value;
  claim();
  holding.value = true;
  await Promise.all([gain('gold', paid, { from: goldEl.value }), gain('gems', gems, { from: gemsEl.value })]);
  holding.value = false;
}
const days = computed(() =>
  week.value.map((amount, i) => ({
    day: i + 1,
    amount,
    gem: i === week.value.length - 1,
    state: i < dayIndex.value ? 'got' : i === dayIndex.value ? 'today' : 'next',
  })),
);
const { purseVisible } = useModalPriority();
const baseUrl = import.meta.env.BASE_URL;

// The shop backdrop at 2 CSS px per art pixel, as on the Shop tab.
const ART_W = 432;
const ART_H = 232;
const strip = ref<HTMLElement | null>(null);
const offset = useCenteredArt(strip, ART_W);
</script>

<template>
  <Modal :model-value="purseVisible || holding" :dismissible="false" max-width="420px">
    <div class="purse">
      <div ref="strip" class="purse-strip" :style="{ '--art-w': `${ART_W}px`, '--art-h': `${ART_H}px`, '--art-x': `${offset}px` }">
        <img class="purse-room" :src="`${baseUrl}sprites/home/shop.png`" alt="" />
        <h3 class="purse-title">A new day</h3>
      </div>

      <p class="purse-gold" :aria-label="loginGems ? `${gold} gold and ${loginGems} gems` : `${gold} gold`">
        <span ref="goldEl" class="pair"><Coins :size="30" aria-hidden="true" /><b>+{{ gold.toLocaleString('en-US') }}</b></span>
        <template v-if="loginGems">
          <span class="sep" aria-hidden="true" />
          <span ref="gemsEl" class="pair gems"><StatIcon name="gems" :size="26" /><b>+{{ loginGems }}</b></span>
        </template>
      </p>

      <ol class="purse-days" aria-label="Seven days">
        <li v-for="d in days" :key="d.day" class="purse-day" :class="[d.state, { gem: d.gem }]" :aria-label="`Day ${d.day}${d.state === 'got' ? ', claimed' : ''}`">
          <small>Day {{ d.day }}</small>
          <span class="ic"><StatIcon v-if="d.gem" name="gems" :size="20" /><Coins v-else :size="20" aria-hidden="true" /></span>
          <span class="amt">+{{ d.gem ? LOGIN_BONUS.gems : d.amount }}</span>
          <Check v-if="d.state === 'got'" class="mark" :size="30" :stroke-width="3" aria-hidden="true" />
        </li>
      </ol>

      <p class="purse-line">{{ loginGems ? 'A gem glints among the coins.' : 'The merchant leaves a purse at your door.' }}</p>

      <button type="button" class="claim primary-button" @click="take"><Coins :size="18" aria-hidden="true" />Claim</button>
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

.purse-gold .pair {
  display: flex;
  align-items: center;
  gap: 8px;
}

.purse-gold b {
  font-family: var(--heading);
  font-size: 2.4rem;
  line-height: 1;
  text-shadow: 0 2px 0 #000;
  font-variant-numeric: tabular-nums;
}

.purse-gold .sep {
  width: 3px;
  height: 30px;
  margin: 0 4px;
  background: var(--card-hi);
}

.purse-gold .gems b {
  font-size: 1.9rem;
  color: var(--icon-gem);
}

/* The set of seven: four over three on an 8-column grid, each box two wide, the
   second row half a box in so it sits centred. */
.purse-days {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  gap: 6px;
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}

.purse-day {
  position: relative;
  grid-column: span 2;
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: 8px 2px 7px;
  color: var(--icon-coin);
  background: var(--code-bg);
  clip-path: polygon(0 2px, 2px 2px, 2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px));
  box-shadow: inset 2px 2px 0 var(--sunk-hi), inset -2px -2px 0 var(--sunk-lo);
}

.purse-day:nth-child(5) {
  grid-column: 2 / span 2;
}

.purse-day small {
  font-family: var(--heading);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  white-space: nowrap;
  color: var(--text);
  opacity: 0.7;
}

.purse-day .ic {
  display: grid;
  place-items: center;
  height: 22px;
}

.purse-day .amt {
  font-size: 0.8rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.purse-day.gem {
  color: var(--icon-gem);
}

/* Today, lifted; the 7th glows when it pays. */
.purse-day.today {
  background: var(--card);
  box-shadow: inset 2px 2px 0 var(--card-hi), inset -2px -2px 0 var(--card-lo);
}

.purse-day.today small {
  color: var(--brass);
  opacity: 1;
}

.purse-day.gem.today {
  background: #173944;
  box-shadow: inset 2px 2px 0 #3c8796, inset -2px -2px 0 #0b1d24;
  animation: purse-glow 1.6s ease-in-out infinite;
}

@keyframes purse-glow {
  50% {
    filter: brightness(1.3);
  }
}

@media (prefers-reduced-motion: reduce) {
  .purse-day.gem.today {
    animation: none;
  }
}

/* Claimed: a red check stamped over the reward, which shows through dimly. */
.purse-day.got .ic,
.purse-day.got .amt {
  opacity: 0.35;
}

.purse-day .mark {
  position: absolute;
  top: 50%;
  left: 50%;
  margin: -12px 0 0 -15px;
  color: #d0503f;
  filter: drop-shadow(0 1px 0 #000);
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
