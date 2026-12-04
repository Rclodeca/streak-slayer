// How many runes (talent points) the player held when they last looked at
// Talents (see useRuneNews): more in hand than that is a new rune, and the
// Talents tab wears a dot. A UI setting, not game state: it lives in its own
// localStorage key (like shopSeenStore's) so a death or a SaveState schema
// bump never lights the dot again. Nothing saved counts as none seen, so runes
// already waiting show the dot once.

import { defineStore } from 'pinia';
import { storage } from './storage';

export const STORAGE_KEY = 'streak-slayer:talents-seen:v1';

function loadRunes(): number {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    return saved && typeof saved.runes === 'number' ? saved.runes : 0;
  } catch {
    return 0;
  }
}

export const useTalentSeenStore = defineStore('talentSeen', {
  state: () => ({ runes: loadRunes() }),
  actions: {
    /** The player is looking at Talents with `runes` in hand. Also called after a buy, so runes spent never hide the next new one. */
    see(runes: number) {
      if (this.runes === runes) return;
      this.runes = runes;
      storage.setItem(STORAGE_KEY, JSON.stringify({ runes }));
    },
  },
});
