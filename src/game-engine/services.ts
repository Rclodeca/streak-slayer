// The shop's Upgrades (the economy rework, §8): more item slots, a skill's
// damage-type reroll, Overdrive and enchanting an item. Each is bought with
// gold and used at once on a target the player picks. Each opens at its own
// level (SERVICE_GATE); once open it stays open. Each climbs a fixed price ladder (constants/economy.ts): the nth buy
// this run takes the nth step, counted on the character (slotUpgrades,
// upgradesBought), so a death keeps the count and a prestige starts it over.
// Pure; composables/useServices.ts runs them against the stores.

import { servicePrice, slotPrice } from './constants/economy';
import { heroClassFor } from './character';
import { characterGold } from './gold';
import { healingAllowed, rerollDamageType } from './habits';
import { doublableItems, equippedDoubledItemIds, maxEquipSlots, slotUpgradesOf } from './items';
import type { ItemDef } from './items';
import { TUNING } from './constants/tuning';
import type { Rng } from './rng';
import { standing } from './shop';
import { shopGateOpen } from './shopUnlocks';
import type { ShopGate } from './shopUnlocks';
import type { Character, Habit } from './types';

export type ServiceId = 'reroll' | 'overdrive' | 'enchant' | 'slot';

/** The upgrades, in the order the shop lists them. Each one's seal is public/sprites/services/<id>.png (npm run service-art) and its card's scene <id>-scene.png. */
export const SERVICE_DEFS: readonly { id: ServiceId; name: string; effect: string }[] = [
  { id: 'slot', name: 'Item slots', effect: 'Increase item slots by one.' },
  { id: 'overdrive', name: 'Overdrive', effect: `One habit can be used ${TUNING.OVERDRIVE_MAX_EXTRA_USES} extra times a period.` },
  { id: 'reroll', name: 'Reroll', effect: "Reroll one habit's damage type." },
  { id: 'enchant', name: 'Enchant', effect: "Greatly increase one item's power." },
];

/** The gate each upgrade opens with (see shopUnlocks.ts). */
export const SERVICE_GATE: Record<ServiceId, ShopGate> = { slot: 'services', reroll: 'skillwork', overdrive: 'skillwork', enchant: 'enchant' };

/** Every skill can be rerolled. */
export function rerollTargets(habits: Habit[]): Habit[] {
  return habits;
}

/** Good skills that don't have Overdrive yet. */
export function overdriveTargets(habits: Habit[]): Habit[] {
  return habits.filter((habit) => !habit.isBad && !habit.isOverdrive);
}

/** Worn items with bonuses that aren't enchanted yet. */
export function enchantTargets(character: Character): ItemDef[] {
  return doublableItems(character);
}

/** Whether `id` has anything to work on: a slot step left, or a target to pick. */
function usable(character: Character, habits: Habit[], id: ServiceId): boolean {
  if (id === 'slot') return slotPrice(slotUpgradesOf(character)) !== null;
  const targets = id === 'reroll' ? rerollTargets(habits) : id === 'overdrive' ? overdriveTargets(habits) : enchantTargets(character);
  return targets.length > 0;
}

/** Upgrades whose price climbs with each buy this run (the slot's climbs with `slotUpgrades`). */
export type LadderUpgradeId = Exclude<ServiceId, 'slot'>;

/** How many of `id` the hero has bought this run: never lowered by a swap, a death or a deleted skill, back to 0 at prestige (a fresh character). */
export function upgradesBoughtOf(character: Pick<Character, 'upgradesBought'>, id: LadderUpgradeId): number {
  return character.upgradesBought?.[id] ?? 0;
}

/** What sets `id`'s price: the slot steps bought, or that upgrade's buys this run. */
function boughtOf(character: Character, id: ServiceId): number {
  return id === 'slot' ? slotUpgradesOf(character) : upgradesBoughtOf(character, id);
}

/**
 * What a service's card shows: buyable, too dear, nothing to pick a target
 * from (`none`), every slot step bought (`maxed`, slot only) or not open yet
 * (`sealed`). `bought` is what sets the price (see boughtOf).
 */
export function serviceState(
  character: Character,
  habits: Habit[],
  id: ServiceId,
): { price: number; status: 'buy' | 'short' | 'none' | 'maxed' | 'sealed'; bought: number } {
  const bought = boughtOf(character, id);
  const price = id === 'slot' ? slotPrice(bought) : servicePrice(id, bought);
  if (price === null) return { price: 0, status: 'maxed', bought };
  if (!shopGateOpen(character, SERVICE_GATE[id])) return { price, status: 'sealed', bought };
  if (id !== 'slot' && !usable(character, habits, id)) return { price, status: 'none', bought };
  return { price, status: characterGold(character) >= price ? 'buy' : 'short', bought };
}

/** The character with `price` taken off its gold, the buy counted on its ladder (the slot counts in `slotUpgrades`). */
function pay(character: Character, id: ServiceId, price: number): Character {
  const paid = { ...character, gold: characterGold(character) - price };
  if (id === 'slot') return paid;
  return { ...paid, upgradesBought: { ...character.upgradesBought, [id]: upgradesBoughtOf(character, id) + 1 } };
}

/** Whether `id` can be bought now at all: the hero stands and it reads `buy`. */
function open(character: Character, habits: Habit[], id: ServiceId): { price: number } | null {
  const { price, status } = serviceState(character, habits, id);
  return status === 'buy' && standing(character) ? { price } : null;
}

/** Pays for and applies a reroll of `habitId`'s damage type, kept off healing past the cap. Null if it can't be bought. */
export function buyReroll(
  character: Character,
  habits: Habit[],
  habitId: string,
  rng: Rng,
): { character: Character; habits: Habit[]; habit: Habit } | null {
  const target = rerollTargets(habits).find((habit) => habit.id === habitId);
  const sale = target && open(character, habits, 'reroll');
  if (!target || !sale) return null;
  const excludeHealing = !healingAllowed(habits.filter((habit) => habit.id !== habitId), habits.length);
  const habit = rerollDamageType(target, rng, true, excludeHealing, heroClassFor(character));
  return { character: pay(character, 'reroll', sale.price), habits: habits.map((h) => (h.id === habitId ? habit : h)), habit };
}

/** Pays for and gives `habitId` Overdrive. Null if it can't be bought. */
export function buyOverdrive(
  character: Character,
  habits: Habit[],
  habitId: string,
): { character: Character; habits: Habit[]; habit: Habit } | null {
  const target = overdriveTargets(habits).find((habit) => habit.id === habitId);
  const sale = target && open(character, habits, 'overdrive');
  if (!target || !sale) return null;
  const habit = { ...target, isOverdrive: true };
  return { character: pay(character, 'overdrive', sale.price), habits: habits.map((h) => (h.id === habitId ? habit : h)), habit };
}

/** Pays for and enchants the worn item `itemId`. Null if it can't be bought. */
export function buyEnchant(character: Character, itemId: string): { character: Character; item: ItemDef } | null {
  const item = enchantTargets(character).find((candidate) => candidate.id === itemId);
  const sale = item && open(character, [], 'enchant');
  if (!item || !sale) return null;
  const paid = pay(character, 'enchant', sale.price);
  return { character: { ...paid, doubledItemIds: [...equippedDoubledItemIds(character), item.id] }, item };
}

/** Pays for one more slot. `slots` is the new cap. Null if it can't be bought. */
export function buySlot(character: Character): { character: Character; slots: number } | null {
  const sale = open(character, [], 'slot');
  if (!sale) return null;
  const bought = { ...pay(character, 'slot', sale.price), slotUpgrades: slotUpgradesOf(character) + 1 };
  return { character: bought, slots: maxEquipSlots(bought) };
}
