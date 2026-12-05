// A quiet note at the foot of the screen that goes on its own
// (docs/mockups/potion-toast.html, A): what a potion, an Item slot or an
// Overdrive just did, so nothing has to be tapped away. Module-scoped like the
// other popups' state, so GameToast (mounted once in AppShell) shows what was
// sent; a new note waits its turn behind the one up.

import { ref } from 'vue';
import type { StatIconName } from '../components/ui/statIcons';

export interface Toast {
  /** A sprite under public/sprites/ (a potion, a service's seal). */
  art?: string;
  /** A stat icon in the art's place (a task's EXP), when there's no sprite. */
  icon?: StatIconName;
  title: string;
  text?: string;
  /** The text's colour and the draining line's, a CSS colour. */
  tone: string;
  /** Bumped per note, so the same note twice still replays. */
  key: number;
}

/** How long a note stays up, in ms. */
export const TOAST_MS = 4500;

const current = ref<Toast | null>(null);
const waiting: Toast[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let count = 0;

function next(): void {
  current.value = waiting.shift() ?? null;
  timer = current.value ? setTimeout(next, TOAST_MS) : null;
}

export function useToast() {
  function show(toast: Omit<Toast, 'key'>): void {
    count += 1;
    waiting.push({ ...toast, key: count });
    if (!current.value) next();
  }

  /** Takes the note down and drops any still waiting. */
  function dismiss(): void {
    if (timer) clearTimeout(timer);
    timer = null;
    waiting.length = 0;
    current.value = null;
  }

  return { current, show, dismiss };
}
