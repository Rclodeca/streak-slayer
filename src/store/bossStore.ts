// Thin Pinia wrapper around the boss slice of game state. No formulas or
// randomization live here — everything delegates into `game-engine`.

import { defineStore } from 'pinia';
import { createRng, generateBoss, makePracticeDummy, resolveBossDefeatIfDead } from '../game-engine';
import type { Boss, Character, Rng } from '../game-engine';

export const useBossStore = defineStore('boss', {
  state: () => ({
    boss: generateBoss(1, createRng()) as Boss,
  }),
  actions: {
    /** Hydrates from a save slice, or starts a fresh save on the Practice Dummy. */
    initFromSave(saved: Boss | null) {
      this.boss = saved ?? makePracticeDummy();
    },

    /** Replaces the boss wholesale, e.g. after combat/defeat resolution elsewhere. */
    setBoss(boss: Boss) {
      this.boss = boss;
    },

    /** No-op unless the boss is dead; otherwise spawns the next boss. `currentDayKey` lets an EXP boost count. */
    resolveBossDefeatIfDead(character: Character, rng: Rng, currentDayKey?: string) {
      const result = resolveBossDefeatIfDead(character, this.boss, rng, currentDayKey);
      this.boss = result.boss;
      return result;
    },
  },
});
