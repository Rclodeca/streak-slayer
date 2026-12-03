// Thin Pinia wrapper around the account slice (gems, highest level, skins, prestige), which
// outlives every run. Saved inside the main save (see plugins/saveState.ts).

import { defineStore } from 'pinia';
import { addGems, buySkin, claimPurse, createAccount, discardUnknownAccountItems, MAX_PRESTIGE, payStartingGems, prestigeAccount, recordFound, recordLevel, restockWeek, stockWeek, renameTaskGroup, settlePerfectWeek, spendGems, wearSkin } from '../game-engine';
import type { Account, Character, Habit, MissSpan, Rng, SkinDef, SkinSlot, TaskGroup, WeeklyStock } from '../game-engine';

export const useAccountStore = defineStore('account', {
  state: () => ({
    account: createAccount(),
  }),
  actions: {
    /** Hydrates from a save slice. A save from before accounts starts like a new one and is paid, once, every milestone up to `seedLevel` (its best level so far); one from before the starting gems is paid them once. Items the game no longer has are dropped. */
    initFromSave(saved: Account | null, seedLevel: number) {
      this.account = saved ? discardUnknownAccountItems(payStartingGems(saved)) : recordLevel(createAccount(), seedLevel).account;
    },

    /** Pays any level milestones `level` newly reaches; returns the gems paid. */
    recordLevel(level: number): number {
      const { account, gemsPaid } = recordLevel(this.account, level);
      if (account !== this.account) this.account = account;
      return gemsPaid;
    },

    /** Records every item in `itemIds` the account hasn't found yet. */
    recordFound(itemIds: readonly string[]) {
      const account = recordFound(this.account, itemIds);
      if (account !== this.account) this.account = account;
    },

    /** Draws this week's four for `character` unless the account already holds the week of `dayKey` (see stockWeek). */
    stockWeek(character: Character, dayKey: string, rng: Rng) {
      const account = stockWeek(this.account, character, dayKey, rng);
      if (account !== this.account) this.account = account;
    },

    /** Spends the restock's gems and redraws the week's four; false (nothing spent) unless the key reads buy (see restockWeek). */
    restockWeek(character: Character, dayKey: string, rng: Rng): boolean {
      const account = restockWeek(this.account, character, dayKey, rng);
      if (!account) return false;
      this.account = account;
      return true;
    },

    /** Replaces the week's stock (a ware bought). */
    setWeeklyStock(stock: WeeklyStock) {
      this.account = { ...this.account, weeklyStock: stock };
    },

    /** Settles the perfect week on a rollover in `nowWeekKey` (see settlePerfectWeek); returns the gems paid. */
    settlePerfectWeek(nowWeekKey: string, misses: MissSpan[], habits: Habit[]): number {
      const { account, gemsPaid } = settlePerfectWeek(this.account, nowWeekKey, misses, habits);
      if (account !== this.account) this.account = account;
      return gemsPaid;
    },

    /** Adds `gems` (a claimed trial). */
    addGems(gems: number) {
      this.account = addGems(this.account, gems);
    },

    /** Spends `gems`; false (and nothing spent) when the account holds too few. */
    spendGems(gems: number): boolean {
      const spent = spendGems(this.account, gems);
      if (!spent) return false;
      this.account = spent;
      return true;
    },

    /** Takes the next prestige rank: its gems and its special (see prestigeAccount). No-op past V. */
    prestige() {
      const next = prestigeAccount(this.account);
      if (next !== this.account) this.account = next;
    },

    /** Buys a skin and wears it; the skin, or null (nothing spent) if it can't be bought. */
    buySkin(skinId: string): SkinDef | null {
      const result = buySkin(this.account, skinId);
      if (!result) return null;
      this.account = result.account;
      return result.skin;
    },

    /** Marks the daily purse claimed on `dayKey`; false (nothing marked) if it already was. */
    claimPurse(dayKey: string): boolean {
      const claimed = claimPurse(this.account, dayKey);
      if (!claimed) return false;
      this.account = claimed;
      return true;
    },

    /** Sets the prestige rank (for now only the testing button; prestiging itself comes later). */
    setPrestige(rank: number) {
      this.account = { ...this.account, prestige: Math.max(0, Math.min(MAX_PRESTIGE, rank)) };
    },

    /** Renames a task group slot; a blank name puts its default back. */
    renameTaskGroup(group: TaskGroup, name: string) {
      this.account = renameTaskGroup(this.account, group, name);
    },

    /** Wears an owned skin in `slot`, or the default with null; false if it isn't owned or doesn't fit the slot. */
    wearSkin(slot: SkinSlot, skinId: string | null): boolean {
      const worn = wearSkin(this.account, slot, skinId);
      if (!worn) return false;
      this.account = worn;
      return true;
    },
  },
});
