// Which one-time spotlight hints the player has seen (see SpotlightHint.vue).
// A UI setting, not game state: it lives in its own localStorage key (like
// themeStore's) so a death reset or a SaveState schema bump never shows a
// hint twice.

import { defineStore } from 'pinia';
import { storage } from './storage';

/** The check-off hints (the first good habit due, the first bad habit), and the first look at Tasks. */
export type HintId = 'checkGood' | 'checkBad' | 'addTask';

export const STORAGE_KEY = 'streak-slayer:hints:v1';

type Seen = Record<HintId, boolean>;

/** What's stored, and whether it was stored before the Tasks hint existed. */
function loadSaved(): { seen: Seen; beforeAddTask: boolean } | null {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return null;
    return {
      seen: { checkGood: saved.checkGood === true, checkBad: saved.checkBad === true, addTask: saved.addTask === true },
      beforeAddTask: !('addTask' in saved),
    };
  } catch {
    return null;
  }
}

export const useHintStore = defineStore('hint', {
  state: () => ({ seen: loadSaved()?.seen ?? { checkGood: false, checkBad: false, addTask: false } }),
  actions: {
    /**
     * Called once on load. With nothing saved yet, a save that already has
     * habits belongs to a player from before these hints, who doesn't need
     * them; a brand-new player starts with every hint unseen. The Tasks hint
     * came later: a player whose Tasks are already open on load has been
     * there, so hints stored before it count it as seen.
     */
    settle(hasHabits: boolean, questsAlreadyOpen: boolean) {
      const saved = loadSaved();
      if (saved && !saved.beforeAddTask) return;
      this.seen = saved
        ? { ...saved.seen, addTask: questsAlreadyOpen }
        : { checkGood: hasHabits, checkBad: hasHabits, addTask: questsAlreadyOpen };
      this.persist();
    },
    markSeen(id: HintId) {
      this.seen[id] = true;
      this.persist();
    },
    persist() {
      storage.setItem(STORAGE_KEY, JSON.stringify(this.seen));
    },
  },
});
