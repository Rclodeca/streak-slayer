// What the shop's "new" dots have been cleared for (see useShopNews): the week
// (its Monday) whose four the player last saw on Wares (an old saved itemsDay
// is ignored, so the dot shows once), the day they first opened
// Services (empty until then; the side has no rotation any more), and whether
// they have opened Looks. A UI setting, not
// game state: it lives in its own localStorage key (like hintStore's) so a
// death reset or a SaveState schema bump never lights a dot again.

import { defineStore } from 'pinia';
import { storage } from './storage';

export const STORAGE_KEY = 'streak-slayer:shop-seen:v1';

interface Seen {
  itemsWeek: string;
  servicesStart: string;
  looks: boolean;
}

function loadSeen(): Seen | null {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    if (!saved || typeof saved !== 'object') return null;
    return {
      itemsWeek: typeof saved.itemsWeek === 'string' ? saved.itemsWeek : '',
      servicesStart: typeof saved.servicesStart === 'string' ? saved.servicesStart : '',
      looks: saved.looks === true,
    };
  } catch {
    return null;
  }
}

export const useShopSeenStore = defineStore('shopSeen', {
  state: () => ({ seen: loadSeen() ?? { itemsWeek: '', servicesStart: '', looks: false } }),
  actions: {
    /**
     * Called once on load. With nothing saved yet, a save that already has
     * habits belongs to a player from before these dots, who knows Looks: it
     * starts seen. A brand-new player gets its dot, once.
     */
    settle(hasHabits: boolean) {
      if (loadSeen()) return;
      this.seen.looks = hasHabits;
      this.persist();
    },
    seeItems(weekKey: string) {
      if (this.seen.itemsWeek === weekKey) return;
      this.seen.itemsWeek = weekKey;
      this.persist();
    },
    seeServices(startKey: string) {
      if (this.seen.servicesStart === startKey) return;
      this.seen.servicesStart = startKey;
      this.persist();
    },
    seeLooks() {
      if (this.seen.looks) return;
      this.seen.looks = true;
      this.persist();
    },
    persist() {
      storage.setItem(STORAGE_KEY, JSON.stringify(this.seen));
    },
  },
});
