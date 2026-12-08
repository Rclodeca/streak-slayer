// The title-card fade (docs/mockups/dungeons-2.html): going into or out of a
// dungeon, the screen goes black and a name fades up between two brass rules,
// then the stage comes back. Shared (module-scoped) so the screen that starts
// it and the overlay mounted once in AppShell (TitleCardFade) see the same
// card. `swap` runs at 45%, while the screen is black.

import { ref } from 'vue';

export const TITLE_CARD_MS = 2800;
const SWAP_AT = 0.45;

export interface TitleCard {
  title: string;
  sub?: string;
  key: number;
}

const card = ref<TitleCard | null>(null);
let timers: ReturnType<typeof setTimeout>[] = [];
let next = 0;

export function useTitleCard() {
  /** Plays a card, running `swap` once the screen is black. */
  function play(title: string, sub?: string, swap?: () => void) {
    clear();
    card.value = { title, sub, key: ++next };
    if (swap) timers.push(setTimeout(swap, TITLE_CARD_MS * SWAP_AT));
    timers.push(setTimeout(() => (card.value = null), TITLE_CARD_MS));
  }

  /** Stops any card at once (its swap, if still to run, is dropped). */
  function clear() {
    timers.forEach(clearTimeout);
    timers = [];
    card.value = null;
  }

  return { card, play, clear };
}
