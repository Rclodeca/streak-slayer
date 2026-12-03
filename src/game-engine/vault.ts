// The Gold Pouches, small and large (docs/ideas/2026-11-13-shop-economy.md §3):
// gems for gold at a poor rate, each once a day, for this run: each pouch's
// day lives on Character, so a prestige resets them. Gems live on the account, so every rule
// takes the balance and returns what to spend; composables/useVault.ts runs
// them against the stores.

import { GOLD_POUCHES, pouchGold } from './constants/economy';
import type { PouchSize } from './constants/economy';
import { characterGold } from './gold';
import { standing } from './shop';
import type { Character } from './types';

/** A `size` Gold Pouch's row on `dayKey`: its gem price, the gold it pays, and whether it can be bought or was bought today. */
export function pouchState(
  character: Character,
  size: PouchSize,
  gems: number,
  bossIndex: number,
  dayKey: string,
): { gems: number; gold: number; status: 'buy' | 'short' | 'cooldown' } {
  const row = { gems: GOLD_POUCHES[size].gems, gold: pouchGold(size, bossIndex) };
  if (character.pouchDayKeys?.[size] === dayKey) return { ...row, status: 'cooldown' };
  return { ...row, status: gems >= row.gems ? 'buy' : 'short' };
}

/** Buys a `size` Gold Pouch: adds its gold and marks today for that size. The caller spends `gemsSpent`. Null unless its row reads `buy`. */
export function buyPouch(
  character: Character,
  size: PouchSize,
  gems: number,
  bossIndex: number,
  dayKey: string,
): { character: Character; gold: number; gemsSpent: number } | null {
  const state = pouchState(character, size, gems, bossIndex, dayKey);
  if (state.status !== 'buy' || !standing(character)) return null;
  return {
    character: { ...character, gold: characterGold(character) + state.gold, pouchDayKeys: { ...character.pouchDayKeys, [size]: dayKey } },
    gold: state.gold,
    gemsSpent: state.gems,
  };
}
