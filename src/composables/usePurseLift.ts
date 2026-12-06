// Lifts the phone's purse (StagePurse) above a popup's dimming while a popup
// that sells something is open, so the gold and gems are in view as you buy
// instead of a "you have" line inside the popup. Ref-counted like the body
// scroll lock, since popups can stack.

import { computed, ref } from 'vue';

const lifts = ref(0);

/** Whether a popup that sells something is open. */
export const purseLifted = computed(() => lifts.value > 0);

/** Lifts the purse and returns a release function (safe to call twice). */
export function liftPurse(): () => void {
  lifts.value++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lifts.value--;
  };
}
