<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue';
import { GAIN_DELAY_MS } from '../../composables/useCountUp';
import { useMoneyShown } from '../../composables/useMoneyFlight';
import { expToNextLevel } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
import StatIcon from './StatIcon.vue';

// One plate above the tab bar for what a check, a kill or a claim just paid out
// (banners-review.html): EXP, then gold, then gems, each its icon and number.
// Gains that land close together (a kill pays EXP and gold at once) wait 400ms
// (GAIN_DELAY_MS, which the purse's count waits out too) and show as one.
// A loss (spending, a death's toll, a prestige reset) adds nothing. Gold and gems are
// the purse's numbers (useMoneyFlight), so a gain that flies in shows as it lands.
const SHOW_MS = 3000;

const characterStore = useCharacterStore();
const shownMoney = useMoneyShown();

const snapshot = computed(() => ({
  gold: shownMoney.gold.value,
  gems: shownMoney.gems.value,
  level: characterStore.character.level,
  exp: characterStore.character.exp,
}));

let last = { ...snapshot.value };
const pending = { gold: 0, gems: 0, exp: 0 };
const parts = ref<{ kind: 'exp' | 'gold' | 'gems'; amount: number }[]>([]);
const shown = ref(false);
let flushTimer: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

/** EXP earned going from one level/exp to the next: the rest of each level passed, then what's in the new one. */
function expGained(from: { level: number; exp: number }, to: { level: number; exp: number }): number {
  if (to.level < from.level) return 0;
  if (to.level === from.level) return Math.max(0, to.exp - from.exp);
  let total = expToNextLevel(from.level) - from.exp;
  for (let level = from.level + 1; level < to.level; level++) total += expToNextLevel(level);
  return total + to.exp;
}

// While the plate is up, what lands next joins it (a kill's gold flies in after its EXP).
function flush() {
  const held = shown.value ? Object.fromEntries(parts.value.map((part) => [part.kind, part.amount])) : {};
  const total = (kind: 'exp' | 'gold' | 'gems') => (held[kind] ?? 0) + pending[kind];
  const next: typeof parts.value = [];
  if (total('exp') > 0.5) next.push({ kind: 'exp', amount: total('exp') });
  if (total('gold') > 0) next.push({ kind: 'gold', amount: total('gold') });
  if (total('gems') > 0) next.push({ kind: 'gems', amount: total('gems') });
  const added = pending.exp > 0.5 || pending.gold > 0 || pending.gems > 0;
  pending.gold = pending.gems = pending.exp = 0;
  if (!added) return;
  parts.value = next;
  shown.value = true;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => (shown.value = false), SHOW_MS);
}

watch(snapshot, (now) => {
  if (now.gold > last.gold) pending.gold += now.gold - last.gold;
  if (now.gems > last.gems) pending.gems += now.gems - last.gems;
  pending.exp += expGained(last, now);
  last = { ...now };
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, GAIN_DELAY_MS);
});

onScopeDispose(() => {
  clearTimeout(flushTimer);
  clearTimeout(hideTimer);
});

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
</script>

<template>
  <div class="gain-popup" :class="{ show: shown }" role="status">
    <span v-for="part in parts" :key="part.kind" class="gain-part"><StatIcon :name="part.kind" :size="15" />+{{ fmt(part.amount) }}</span>
  </div>
</template>

<style scoped>
/* Always night, like the stage's plates, so it keeps the bright EXP, coin and gem
   and its fixed colours in every theme. GameToast's dock places it, just above the
   tab bar or a note; it never takes a tap. */
.gain-popup {
  --icon-exp: #d8b46a;
  --icon-coin: #f0c64e;
  --icon-gem: #6fd6ea;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 14px;
  white-space: nowrap;
  pointer-events: none;
  background: #07080c;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #333c52,
    inset -2px -2px 0 #0c0f15;
  color: #f0f3f7;
  font-family: var(--sans);
  font-size: 14px;
  font-weight: 700;
  opacity: 0;
  transform: translateY(10px);
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.gain-popup.show {
  opacity: 1;
  transform: none;
}

.gain-part {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

@media (prefers-reduced-motion: reduce) {
  .gain-popup,
  .gain-popup.show {
    transform: none;
    transition: opacity 0.2s;
  }
}
</style>
