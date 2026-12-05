import { UNLOCK_LEVELS } from './constants/unlocks';
import type { Character } from './types';

/**
 * The Shop's gates: the tab itself (its Wares and Supplies sides), then its
 * Upgrades side, which opens with Item slots (`services`), and Looks. Reroll
 * and Overdrive (`skillwork`) and Enchant (`enchant`) open later inside the
 * Upgrades side.
 */
export type ShopGate = 'shop' | 'services' | 'skillwork' | 'looks' | 'enchant';

export const SHOP_GATES: readonly ShopGate[] = ['shop', 'services', 'skillwork', 'looks', 'enchant'];

const FLAG = {
  shop: 'shopUnlocked',
  services: 'servicesUnlocked',
  skillwork: 'skillworkUnlocked',
  looks: 'looksUnlocked',
  enchant: 'enchantUnlocked',
} as const;

type GateFlags = Pick<Character, (typeof FLAG)[ShopGate] | 'level'>;

/** Whether `gate` is open: unlocked once (kept through death and prestige), or at its level with the level-up popup up. */
export function shopGateOpen(character: GateFlags, gate: ShopGate): boolean {
  return character[FLAG[gate]] === true || character.level >= UNLOCK_LEVELS[gate];
}

/** Whether the level-up popup should announce `gate`: its level reached and the gate not yet opened. */
export function shopGatePending(character: GateFlags, gate: ShopGate): boolean {
  return character[FLAG[gate]] !== true && character.level >= UNLOCK_LEVELS[gate];
}

/** Opens for good every gate the character's level has reached (the level-up popup's Onward). The same character back if none was waiting. */
export function unlockShopGates(character: Character): Character {
  const due = SHOP_GATES.filter((gate) => shopGatePending(character, gate));
  if (due.length === 0) return character;
  return { ...character, ...Object.fromEntries(due.map((gate) => [FLAG[gate], true])) };
}

/** The gates a hero already used, whatever their level: an upgrade bought stays open. */
function usedGates(character: Character): Partial<Record<ShopGate, boolean>> {
  const bought = character.upgradesBought ?? {};
  return {
    skillwork: (bought.reroll ?? 0) + (bought.overdrive ?? 0) > 0,
    enchant: (bought.enchant ?? 0) > 0 || (character.doubledItemIds?.length ?? 0) > 0,
  };
}

/**
 * Settles the gates on a save from before them: the Shop was open from the
 * start, so every gate the hero's level (or best level, `highestLevel`) has
 * reached opens with no popup, and so does an upgrade the hero already bought.
 * The rest are sealed like a new hero's.
 */
export function migrateShopGates(character: Character, highestLevel: number): Character {
  if (SHOP_GATES.every((gate) => character[FLAG[gate]] !== undefined)) return character;
  const best = Math.max(character.level, highestLevel);
  const used = usedGates(character);
  return {
    ...character,
    ...Object.fromEntries(SHOP_GATES.map((gate) => [FLAG[gate], character[FLAG[gate]] ?? (used[gate] === true || best >= UNLOCK_LEVELS[gate])])),
  };
}
