import { onBeforeUnmount, watch } from 'vue';

// Stops the page behind an open Modal from scrolling. Ref-counted because
// modals can stack (e.g. an item drop over another popup); the body is only
// unlocked once the last one releases.

let locks = 0;
let previousOverflow = '';

/** Locks body scroll and returns a release function (safe to call twice). */
export function lockBodyScroll(): () => void {
  if (locks === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  locks++;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks--;
    if (locks === 0) document.body.style.overflow = previousOverflow;
  };
}

/** Locks body scroll while `open()` is true (a full-screen moment), released on unmount. Call in setup. */
export function useBodyScrollLock(open: () => boolean) {
  let release: (() => void) | null = null;
  const unlock = () => {
    release?.();
    release = null;
  };
  watch(
    open,
    (now) => {
      if (now && !release) release = lockBodyScroll();
      else if (!now) unlock();
    },
    { immediate: true },
  );
  onBeforeUnmount(unlock);
}
