// The Supplies side's potions (the economy rework, stage 2): one of each every
// POTION_STOCK_DAYS days, used at once, the EXP ones for gems and the rest for
// gold. The window lives on Character.potions: a death keeps it (the hero
// carries over), a prestige's fresh hero starts with every potion back. Pure;
// composables/useShop.ts runs it against the stores.

import { activeBlind, activeSever, activeSunder } from './bossSkills';
import { activeWoundsEffect } from './combat';
import { GEM_POTION_PRICES, POTION_STOCK_DAYS, tonicPrice } from './constants/economy';
import { TUNING } from './constants/tuning';
import { formatCompact } from './format';
import { characterGold } from './gold';
import { activeCritBoost, activeExpBoost, activeHealBoost, applyCritBoostEffect, applyExpBoost, applyHealBoostEffect, effectiveStat } from './leveling';
import { standing } from './shop';
import { heroPoisoned } from './signatures/venom';
import { daysBetweenDayKeys, windowStartKey } from './time';
import type { Character, StatusEffect, TonicId } from './types';

const pct = (bonus: number) => Math.round(bonus * 100);

/** The potions, one of each in stock per POTION_STOCK_DAYS-day window. `art` is the sprite under public/sprites/. */
export const TONIC_DEFS: readonly { id: TonicId; name: string; effect: string; art: string }[] = [
  { id: 'draught', name: 'Health Potion', effect: `Heal ${TUNING.DRAUGHT_HEAL_PCT}% of max HP.`, art: 'potions/health' },
  { id: 'crit', name: 'Crit Potion', effect: `+${pct(TUNING.CRIT_BOOST_BONUS)}% crit chance for ${TUNING.CRIT_BOOST_DAYS} days.`, art: 'potions/crit' },
  { id: 'heal', name: 'Mending Potion', effect: `+${pct(TUNING.HEAL_BOOST_BONUS)}% healing for ${TUNING.HEAL_BOOST_DAYS} days.`, art: 'potions/mending' },
  { id: 'antidote', name: 'Antidote', effect: 'Clears all negative status effects.', art: 'potions/antidote' },
  { id: 'exp', name: 'Small EXP Potion', effect: `+${pct(TUNING.EXP_BOOST_BONUS)}% EXP for ${TUNING.EXP_BOOST_DAYS} days.`, art: 'potions/exp' },
  { id: 'double-exp', name: 'Large EXP Potion', effect: `+${pct(TUNING.DOUBLE_EXP_BONUS)}% EXP for ${TUNING.DOUBLE_EXP_DAYS} days.`, art: 'potions/exp-large' },
];

/** A potion's effect line: the Health Potion names its heal in HP, so its rising price reads as a bigger potion. */
export function tonicEffect(character: Character, id: TonicId): string {
  const def = TONIC_DEFS.find((d) => d.id === id)!;
  if (id !== 'draught') return def.effect;
  return `Heal ${formatCompact((effectiveStat(character, 'health') * TUNING.DRAUGHT_HEAL_PCT) / 100)} HP.`;
}

/**
 * The two EXP potions share one boost: the one running is the row whose bonus
 * it carries, so the other stays buyable and replaces it. Any bonus but the
 * Small EXP Potion's is the Large one, so a +100% one from before it was weakened still is.
 */
const isDouble = (bonus: number) => bonus !== TUNING.EXP_BOOST_BONUS;
const BOOSTS = {
  crit: activeCritBoost,
  heal: activeHealBoost,
  exp: (character: Character, dayKey: string) => {
    const boost = activeExpBoost(character, dayKey);
    return boost && !isDouble(boost.bonus) ? boost : undefined;
  },
  'double-exp': (character: Character, dayKey: string) => {
    const boost = activeExpBoost(character, dayKey);
    return boost && isDouble(boost.bonus) ? boost : undefined;
  },
} as const;

const isGemPotion = (id: TonicId): id is keyof typeof GEM_POTION_PRICES => id in GEM_POTION_PRICES;

/** The boss curses the Antidote clears from `statusEffects`, each with its name and running check; the potions' boosts there stay. */
const CURSES: readonly { type: StatusEffect['type']; name: string; active: (character: Character, dayKey: string) => unknown }[] = [
  { type: 'wounds', name: 'Wounds', active: activeWoundsEffect },
  { type: 'blind', name: 'Blind', active: activeBlind },
  { type: 'sever', name: 'Sever', active: activeSever },
  { type: 'sunder', name: 'Sunder', active: activeSunder },
];

/** What harmful is on the hero on `dayKey`, by name: Venom's poison first, then each curse still running (they lapse lazily). */
export function heroAfflictions(character: Character, dayKey: string): string[] {
  return [...(heroPoisoned(character) ? ['poison'] : []), ...CURSES.filter((c) => c.active(character, dayKey) !== undefined).map((c) => c.name)];
}

/** Whether anything harmful is on the hero on `dayKey`. */
export function heroAfflicted(character: Character, dayKey: string): boolean {
  return heroAfflictions(character, dayKey).length > 0;
}

/** The Antidote's cure: every curse and the poison gone, the boosts kept. */
export function cureAfflictions(character: Character): Character {
  const cured = { ...character, statusEffects: (character.statusEffects ?? []).filter((e) => !CURSES.some((c) => c.type === e.type)) };
  delete cured.poison;
  return cured;
}

/** The first day of `dayKey`'s potion window. */
export function potionWindowKey(dayKey: string): string {
  return windowStartKey(dayKey, POTION_STOCK_DAYS);
}

/** The potions bought out of `dayKey`'s window: none once the window has turned. */
function potionsSold(character: Character, dayKey: string): TonicId[] {
  return character.potions?.key === potionWindowKey(dayKey) ? character.potions.sold : [];
}

/**
 * What a potion's row shows on `dayKey`: buyable, too dear, bought out of this
 * window (`out`, until the window turns), its boost still running
 * (`active`), the hero at full health (`full`, Health Potion only), or
 * nothing harmful on the hero (`clean`, Antidote only). `daysLeft` counts the
 * running boost. The EXP potions are priced in the account's `gems`, the rest
 * in the hero's gold at boss `bossIndex`.
 */
export function tonicState(
  character: Character,
  id: TonicId,
  dayKey: string,
  gems: number,
  bossIndex: number,
): { price: number; currency: 'gold' | 'gems'; status: 'buy' | 'short' | 'out' | 'active' | 'full' | 'clean'; daysLeft: number } {
  const inGems = isGemPotion(id);
  const price = inGems ? GEM_POTION_PRICES[id] : tonicPrice(id, bossIndex);
  const currency = inGems ? 'gems' : 'gold';
  const afford = (inGems ? gems : characterGold(character)) >= price ? 'buy' : 'short';
  if (potionsSold(character, dayKey).includes(id)) return { price, currency, status: 'out', daysLeft: 0 };
  if (id === 'draught') {
    if (character.currentHealth >= effectiveStat(character, 'health')) return { price, currency, status: 'full', daysLeft: 0 };
    return { price, currency, status: afford, daysLeft: 0 };
  }
  if (id === 'antidote') return { price, currency, status: heroAfflicted(character, dayKey) ? afford : 'clean', daysLeft: 0 };
  const boost = BOOSTS[id](character, dayKey);
  if (boost) return { price, currency, status: 'active', daysLeft: boost.durationDays - daysBetweenDayKeys(boost.appliedDayKey, dayKey) };
  return { price, currency, status: afford, daysLeft: 0 };
}

/**
 * Buys and uses a potion at once, taking it out of the window's stock. Null
 * unless its row reads `buy`, or for a fallen hero. `healed` is what the
 * Health Potion restored, `cured` what the Antidote cleared (heroAfflictions);
 * the caller spends `gemsSpent` (an EXP potion's).
 */
export function buyTonic(
  character: Character,
  id: TonicId,
  dayKey: string,
  gems: number,
  bossIndex: number,
): { character: Character; healed?: number; cured?: string[]; gemsSpent: number } | null {
  const { price, currency, status } = tonicState(character, id, dayKey, gems, bossIndex);
  if (status !== 'buy' || !standing(character)) return null;
  const potions = { key: potionWindowKey(dayKey), sold: [...potionsSold(character, dayKey), id] };
  const gemsSpent = currency === 'gems' ? price : 0;
  const paid = { ...character, gold: characterGold(character) - (gemsSpent ? 0 : price), potions };
  if (id === 'draught') {
    const max = effectiveStat(paid, 'health');
    const currentHealth = Math.min(paid.currentHealth + max * (TUNING.DRAUGHT_HEAL_PCT / 100), max);
    return { character: { ...paid, currentHealth }, healed: currentHealth - paid.currentHealth, gemsSpent };
  }
  if (id === 'antidote') return { character: cureAfflictions(paid), cured: heroAfflictions(paid, dayKey), gemsSpent };
  if (id === 'crit') return { character: applyCritBoostEffect(paid, dayKey), gemsSpent };
  if (id === 'heal') return { character: applyHealBoostEffect(paid, dayKey), gemsSpent };
  if (id === 'double-exp') return { character: applyExpBoost(paid, dayKey, TUNING.DOUBLE_EXP_BONUS, TUNING.DOUBLE_EXP_DAYS), gemsSpent };
  return { character: applyExpBoost(paid, dayKey), gemsSpent };
}
