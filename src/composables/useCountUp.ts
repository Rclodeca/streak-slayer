// A number that runs from its old value to its new one (docs/mockups/purse-count.html, A)
// instead of jumping. A gain waits for the gain popup (GAIN_DELAY_MS) so the two land
// together, unless its first coin just flew in (useMoneyFlight); a spend runs at once. A change that lands mid-run restarts from what's on
// screen. Reduced motion, or no animation frames, jumps straight there.

import { onScopeDispose, ref, watch } from 'vue';
import type { Ref } from 'vue';
import { justLanded } from './useMoneyFlight';

/** GainPopup's wait for payouts that land close together. */
export const GAIN_DELAY_MS = 400;
const COUNT_MS = 520;

export function useCountUp(source: Ref<number>) {
  const shown = ref(source.value);
  /** Which way the last run went, for the tint; `pulse` bumps on each run to restart it. */
  const dir = ref<'up' | 'down'>('up');
  const pulse = ref(0);
  let raf = 0;
  let wait: ReturnType<typeof setTimeout> | undefined;

  function stop() {
    clearTimeout(wait);
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  function run(to: number) {
    const from = shown.value;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / COUNT_MS);
      shown.value = p >= 1 ? to : Math.round(from + (to - from) * (1 - (1 - p) ** 3));
      raf = p < 1 ? requestAnimationFrame(tick) : 0;
    };
    raf = requestAnimationFrame(tick);
  }

  watch(source, (to, from) => {
    stop();
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !globalThis.requestAnimationFrame) {
      shown.value = to;
      return;
    }
    const go = () => {
      dir.value = to > from ? 'up' : 'down';
      pulse.value++;
      run(to);
    };
    if (to > from && !justLanded()) wait = setTimeout(go, GAIN_DELAY_MS);
    else go();
  });

  onScopeDispose(stop);

  return { shown, dir, pulse };
}
