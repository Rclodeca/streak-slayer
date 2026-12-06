// The items gained since the player last left the Hero tab (see useItemNews):
// the tab wears a dot, opens on the newest and tags each one New. Oldest first.
// A UI setting, not game state: it lives in its own localStorage key (like
// talentSeenStore's) so a SaveState schema bump never lights the dot again.

import { defineStore } from 'pinia';
import { storage } from './storage';

export const STORAGE_KEY = 'streak-slayer:items-new:v1';
const MAX_IDS = 16;

function loadIds(): string[] {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    return Array.isArray(saved?.ids) ? saved.ids.filter((id: unknown) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export const useItemNewsStore = defineStore('itemNews', {
  state: () => ({ ids: loadIds() }),
  actions: {
    /** An item just went on the hero: it's the newest now. Capped, as items sold before a look stay listed (useItemNews skips them). */
    add(itemId: string) {
      this.ids = [...this.ids.filter((id) => id !== itemId), itemId].slice(-MAX_IDS);
      storage.setItem(STORAGE_KEY, JSON.stringify({ ids: this.ids }));
    },
    /** The player has seen them all (left the Hero tab). */
    clear() {
      if (!this.ids.length) return;
      this.ids = [];
      storage.setItem(STORAGE_KEY, JSON.stringify({ ids: [] }));
    },
  },
});
