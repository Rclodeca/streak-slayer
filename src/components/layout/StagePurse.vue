<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { purseFlying, registerPurse, useMoneyShown } from '../../composables/useMoneyFlight';
import { purseLifted } from '../../composables/usePurseLift';
import { talentPointsOf, talentsOpen } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
import { useTabStore } from '../../store/tabStore';
import CountNum from '../ui/CountNum.vue';
import StatIcon from '../ui/StatIcon.vue';

// The phone's purse (docs/mockups/app-ui-pass.html, hanging purse): gold and gems on
// one small plate hung from the screen's top-left edge, on every phone tab but the
// Hero tab (its name plate carries them) and the Focus strip. The + after the gems is
// the way to get more: it asks AppShell to open the Challenges. A gain shows in the
// gain popup over the tab bar, and the numbers here count up with it (CountNum). On the Talents tab, once it is open, the
// runes to spend take the +'s place, past its hairline, faintly aglow while there is
// one (docs/mockups/talent-runes-right.html, J). While a popup that sells something
// is open (Modal's `purse`), the plate sits lit above the dimming and the + takes no taps.
// `inert` (the death screen's copy): the + takes no taps and the runes stay out.
// It lives on the body (the phone shell's fixed layer would trap it under a popup's
// dimming), all but the death screen's copy, which sits in that screen's layer. It is
// where the flying gold and gems (useMoneyFlight) leave and land, shows their
// numbers (the store's less what is still in the air), and sits over everything while they fly.
const props = defineProps<{ inert?: boolean }>();
defineEmits<{ 'get-gems': [] }>();

const characterStore = useCharacterStore();
const { gold, gems } = useMoneyShown();
const goldEl = ref<HTMLElement | null>(null);
const gemsEl = ref<HTMLElement | null>(null);
let unregister: (() => void) | undefined;
onMounted(() => {
  unregister = registerPurse({ icon: (kind) => (kind === 'gold' ? goldEl : gemsEl).value?.querySelector('.count-icon') ?? null });
});
onBeforeUnmount(() => unregister?.());
const tabStore = useTabStore();
const runes = computed(() =>
  !props.inert && tabStore.tab === 'talents' && talentsOpen(characterStore.character) ? talentPointsOf(characterStore.character) : null,
);
const runesLabel = computed(() => `${runes.value} ${runes.value === 1 ? 'rune' : 'runes'}`);
</script>

<template>
  <Teleport to="body" :disabled="inert">
    <div class="stage-purse" :class="{ lifted: purseLifted || inert, flying: purseFlying && !inert }">
      <span class="purse-plate" :aria-label="`${gold.toLocaleString('en-US')} gold, ${gems.toLocaleString('en-US')} gems`">
        <span ref="goldEl" class="purse-count"><CountNum icon="gold" :size="13" :value="gold" /></span>
        <span ref="gemsEl" class="purse-count">
          <CountNum icon="gems" :size="13" :value="gems" />
          <button v-if="runes === null" type="button" class="purse-plus" aria-label="Get gems" :disabled="purseLifted || inert" @click="$emit('get-gems')">+</button>
        </span>
        <span v-if="runes !== null" class="purse-count purse-runes" :class="{ none: !runes }" role="img" :aria-label="runesLabel">
          <StatIcon name="runes" :size="13" />{{ runes }}
        </span>
      </span>
    </div>
  </Teleport>
</template>

<style scoped>
/* Hangs from the screen's top edge, its left edge in line with the Hero tab's name
   plate (8px in). Fixed, so the stage's glide doesn't carry it, and above the stage
   (8) but below the popups. It takes no taps but the +. */
.stage-purse {
  position: fixed;
  top: 0;
  left: calc(8px + env(safe-area-inset-left, 0px));
  z-index: 9;
  pointer-events: none;
}

/* Above a popup's dimming (Modal, 1000), not a death screen (1100). A tap on it
   falls through to the dimming and closes the popup like any tap outside. */
.stage-purse.lifted {
  z-index: 1001;
}

.stage-purse.flying {
  z-index: 1240;
}

.stage-purse.lifted .purse-plus {
  pointer-events: none;
}

/* The plate is dark in every theme (the stage is always night), so it keeps the bright
   gold and gem whatever the theme's own are. Lines on its three open sides and both
   bottom corners cut; it grows down over a status bar's inset, so its dark fill
   covers it. */
.purse-plate {
  --icon-coin: #f0c64e;
  --icon-gem: #6fd6ea;
  --icon-rune: #a8c4f0;
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  gap: 7px;
  height: calc(26px + env(safe-area-inset-top, 0px));
  padding: env(safe-area-inset-top, 0px) 8px 0 12px;
  box-sizing: border-box;
  white-space: nowrap;
  color: #f0f3f7;
  font-family: var(--serif);
  font-size: 14.5px;
  font-weight: 700;
  line-height: 1;
}

/* The plate's look is drawn on a layer behind it, so the cut corners clip only the
   paint: a clip-path on the plate itself would also clip the + key's 44px tap box. */
.purse-plate::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: 0;
  background: rgba(7, 8, 12, 0.88);
  box-shadow:
    inset 1px 0 0 #333c52,
    inset -1px 0 0 #333c52,
    inset 0 -1px 0 #333c52;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 4px), calc(100% - 4px) calc(100% - 4px), calc(100% - 4px) 100%, 4px 100%, 4px calc(100% - 4px), 0 calc(100% - 4px));
}

.purse-count {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

/* The runes, in the +'s place past the same hairline; a faint glow while there is one
   to spend, grey at none. */
.purse-runes {
  margin-left: 3px;
  padding-left: 8px;
  border-left: 1px solid #333c52;
  animation: rune-glow 2.6s ease-in-out infinite;
}

.purse-runes.none {
  --icon-rune: #686877;
  color: #686877;
  animation: none;
}

@keyframes rune-glow {
  50% {
    filter: drop-shadow(0 0 4px rgba(168, 196, 240, 0.4));
  }
}

@media (prefers-reduced-motion: reduce) {
  .purse-runes {
    animation: none;
  }
}

/* A bare + after the gems, set off by a hairline. Its 14x18 box is small, so an
   invisible 44px one (::after) takes the tap. */
.purse-plus {
  position: relative;
  width: 14px;
  height: 18px;
  margin-left: 8px;
  padding: 0;
  border: 0;
  background: none;
  color: #dfe0f0;
  font-family: var(--sans);
  font-size: 17px;
  font-weight: 700;
  line-height: 1;
  pointer-events: auto;
}

.purse-plus::before {
  content: '';
  position: absolute;
  left: -5px;
  top: 2px;
  bottom: 2px;
  width: 1px;
  background: #333c52;
}

.purse-plus::after {
  content: '';
  position: absolute;
  inset: -13px -15px;
}
</style>
