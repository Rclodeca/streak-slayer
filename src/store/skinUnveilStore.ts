// The looks bought or worn since their place was last on screen (see useSkinUnveil):
// each slot's newest, with the art it replaced, so the place can play it in
// when it next comes up. A UI setting, not game state: it lives in its own
// localStorage key (like itemNewsStore's) so a SaveState schema bump never replays one.

import { defineStore } from 'pinia';
import type { SkinSlot } from '../game-engine';
import { storage } from './storage';

export const STORAGE_KEY = 'streak-slayer:skin-unveil:v1';

export interface PendingUnveil {
  /** The skin put on (null: the slot's default). */
  skinId: string | null;
  /** The art (a sprite path) it replaced. */
  from: string;
  /** Bought (the place hangs its name up too), or only worn. */
  bought: boolean;
}

type Pending = Partial<Record<SkinSlot, PendingUnveil>>;

function loadPending(): Pending {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

export const useSkinUnveilStore = defineStore('skinUnveil', {
  state: () => ({ pending: loadPending() }),
  actions: {
    /** A look just went on in `slot`: it replaces any still waiting there. */
    queue(slot: SkinSlot, unveil: PendingUnveil) {
      this.pending = { ...this.pending, [slot]: unveil };
      storage.setItem(STORAGE_KEY, JSON.stringify(this.pending));
    },
    /** Takes `slot`'s waiting look off the queue, or null if none waits. */
    take(slot: SkinSlot): PendingUnveil | null {
      const unveil = this.pending[slot];
      if (!unveil) return null;
      const { [slot]: _taken, ...rest } = this.pending;
      this.pending = rest;
      storage.setItem(STORAGE_KEY, JSON.stringify(this.pending));
      return unveil;
    },
  },
});
