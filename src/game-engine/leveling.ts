import { activeBlind } from './bossSkills';
import { TUNING } from './constants/tuning';
import { isDueOn } from './habits';
import { hasItemEffect, itemBonusPercent } from './items';
import { effectiveStat, itemStatMultiplier, statAtLevel } from './stats';
import { levelUpHealBonusPct } from './talents';
import { daysBetweenDayKeys } from './time';
import type { Character, CritBoostStatusEffect, ExpBoostStatusEffect, Habit, HealBoostStatusEffect } from './types';

export { effectiveStat, itemStatMultiplier, statAtLevel };

/** An old level on the curve before 2026-11-18, as a level on today's (TUNING.ONE_TIME_EXP_CURVE_LEVEL_FACTOR). */
export function expCurveLevel(level: number): number {
  return Math.max(1, Math.round(1 + (level - 1) * TUNING.ONE_TIME_EXP_CURVE_LEVEL_FACTOR));
}

export function expToNextLevel(level: number): number {
  if (level < 5) return 25 * level;
  if (level === 5) return 150;
  return Math.round((level ** 2 * 0.25 + 10 * level + 139.75) / 10) * 10;
}

// Safety valve for the level-up loop below. Kill EXP now follows the
// player's level (see bossExpReward), so no single grant should ever buy
// more than a level or two; the cap is only defense in depth against a
// runaway grant walking the loop one level at a time forever.
const MAX_LEVEL_UPS_PER_GRANT = 2000;

/**
 * Grants EXP (scaled by an equipped expGain bonus and, given `currentDayKey`,
 * an active EXP boost) and resolves any
 * resulting level-ups. Each level gained also heals the character
 * TUNING.LEVEL_UP_HEAL_PCT% of max health (at the new level) — lifesteal is
 * deliberately NOT a factor here: it only heals off damage actually dealt to
 * a boss (see `completeHabit`), and a level-up isn't damage dealt. A
 * lifesteal-equipped boss kill still heals you, via that same completeHabit
 * path, for the hit that brought the boss to 0 — this heal is independent of
 * that.
 */
export function addExpAndResolveLevelUps(
  character: Character,
  expGained: number,
  currentDayKey?: string,
): { character: Character; levelsGained: number } {
  let { level, exp } = character;
  const boost = currentDayKey ? (activeExpBoost(character, currentDayKey)?.bonus ?? 0) : 0;
  exp += expGained * (1 + itemBonusPercent(character, 'expGain') / 100 + boost);
  let levelsGained = 0;
  while (exp >= expToNextLevel(level) && levelsGained < MAX_LEVEL_UPS_PER_GRANT) {
    exp -= expToNextLevel(level);
    level += 1;
    levelsGained += 1;
  }

  let currentHealth = character.currentHealth;
  if (levelsGained > 0) {
    const maxHealth = effectiveStat({ ...character, level }, 'health');
    // Sage's Codex and the Renewal talents each add to the base per-level heal.
    const codexPct = hasItemEffect(character, 'sages-insight') ? TUNING.ITEM_EFFECTS.SAGES_INSIGHT_LEVEL_UP_HEAL_PCT : 0;
    const healPct = TUNING.LEVEL_UP_HEAL_PCT + codexPct + levelUpHealBonusPct(character);
    currentHealth = Math.min(currentHealth + maxHealth * (healPct / 100) * levelsGained, maxHealth);
  }

  const talentPoints = levelsGained > 0 ? (character.talentPoints ?? 0) + levelsGained : character.talentPoints;
  return { character: { ...character, level, exp, currentHealth, ...(talentPoints !== undefined && { talentPoints }) }, levelsGained };
}

/**
 * EXP for completing a skill: a weekly takes its share of WEEKLY_SKILL_LEVEL_SHARE
 * of a level, split across every weekly; a daily its share of
 * DAILY_SKILL_LEVEL_SHARE, split across the dailies due on `date` plus itself
 * (so a skill resolved on a rest day never divides by zero). Good and bad
 * skills count alike.
 */
export function skillCompletionExp(level: number, habit: Habit, habits: Habit[], date: Date): number {
  if (habit.period === 'weekly') {
    const weeklies = habits.filter((h) => h.period === 'weekly').length;
    return (expToNextLevel(level) * TUNING.WEEKLY_SKILL_LEVEL_SHARE) / Math.max(1, weeklies);
  }
  const dailies = habits.filter((h) => h.period === 'daily' && (isDueOn(h, date) || h.id === habit.id)).length;
  return (expToNextLevel(level) * TUNING.DAILY_SKILL_LEVEL_SHARE) / Math.max(1, dailies);
}

/**
 * The character with currentHealth capped at its (item-adjusted) max health —
 * equipping a drawback, dropping a health item, or a catalog rebalance can
 * leave it above. The same character when it's already within max.
 */
export function clampHealthToMax(character: Character): Character {
  const maxHealth = effectiveStat(character, 'health');
  return character.currentHealth > maxHealth ? { ...character, currentHealth: maxHealth } : character;
}

/**
 * The character's crit chance (0-1) after equipped-item bonuses, topping out
 * at 100% (every hit crits). Pass `currentDayKey` to include an active Crit
 * boost and Void Longbow's crits today.
 */
export function effectiveCritChance(character: Character, currentDayKey?: string): number {
  // Blind (a boss skill) stops rolled crits; forced ones (isForcedCrit) still land.
  if (currentDayKey && activeBlind(character, currentDayKey)) return 0;
  return critChanceBeforeBlind(character, currentDayKey);
}

/** The crit chance Blind is holding down: what effectiveCritChance returns without it. */
export function critChanceBeforeBlind(character: Character, currentDayKey?: string): number {
  const boost = currentDayKey ? (activeCritBoost(character, currentDayKey)?.bonus ?? 0) : 0;
  const streak = currentDayKey ? critStreakStacks(character, currentDayKey) * TUNING.ITEM_EFFECTS.CRIT_STREAK_PER_CRIT : 0;
  const raw = character.critChance + itemBonusPercent(character, 'critChance') / 100 + boost + streak;
  return Math.min(raw, 1);
}

/**
 * Void Longbow stacks for a hit now: crits already landed today, capped; 0
 * when it isn't equipped. Lives here rather than in itemEffects.ts because
 * itemEffects imports this module. bumpCritStreak counts the crits.
 */
export function critStreakStacks(character: Character, currentDayKey: string): number {
  const streak = character.critStreak;
  if (!streak || streak.dayKey !== currentDayKey || !hasItemEffect(character, 'crit-streak')) return 0;
  return Math.min(streak.count, TUNING.ITEM_EFFECTS.CRIT_STREAK_MAX_STACKS);
}

/**
 * The character's active Crit boost as of `currentDayKey` (`dailyPeriodKey(now)`),
 * or undefined once it has expired. Lazy like activeWoundsEffect — the stale
 * entry stays in `statusEffects` until it's overwritten.
 */
export function activeCritBoost(character: Character, currentDayKey: string): CritBoostStatusEffect | undefined {
  return activeTimedBoost<CritBoostStatusEffect>(character, 'critBoost', currentDayKey);
}

/** The character's active Healing boost as of `currentDayKey`, or undefined once expired. */
export function activeHealBoost(character: Character, currentDayKey: string): HealBoostStatusEffect | undefined {
  return activeTimedBoost<HealBoostStatusEffect>(character, 'healBoost', currentDayKey);
}

/** The character's active EXP boost as of `currentDayKey`, or undefined once expired. */
export function activeExpBoost(character: Character, currentDayKey: string): ExpBoostStatusEffect | undefined {
  return activeTimedBoost<ExpBoostStatusEffect>(character, 'expBoost', currentDayKey);
}

/** Grants (or refreshes) the temporary EXP boost, replacing any existing one: the Small EXP Potion's by default, or the Large one's. */
export function applyExpBoost(character: Character, dayKey: string, bonus: number = TUNING.EXP_BOOST_BONUS, durationDays: number = TUNING.EXP_BOOST_DAYS): Character {
  const boost: ExpBoostStatusEffect = { type: 'expBoost', appliedDayKey: dayKey, durationDays, bonus };
  return { ...character, statusEffects: [...(character.statusEffects ?? []).filter((e) => e.type !== 'expBoost'), boost] };
}

/** Grants (or refreshes) the temporary Crit boost, replacing any existing one. */
export function applyCritBoostEffect(character: Character, dayKey: string): Character {
  const boost: CritBoostStatusEffect = {
    type: 'critBoost',
    appliedDayKey: dayKey,
    durationDays: TUNING.CRIT_BOOST_DAYS,
    bonus: TUNING.CRIT_BOOST_BONUS,
  };
  return { ...character, statusEffects: [...(character.statusEffects ?? []).filter((e) => e.type !== 'critBoost'), boost] };
}

/** Grants (or refreshes) the temporary Healing boost, replacing any existing one. */
export function applyHealBoostEffect(character: Character, dayKey: string): Character {
  const boost: HealBoostStatusEffect = {
    type: 'healBoost',
    appliedDayKey: dayKey,
    durationDays: TUNING.HEAL_BOOST_DAYS,
    bonus: TUNING.HEAL_BOOST_BONUS,
  };
  return { ...character, statusEffects: [...(character.statusEffects ?? []).filter((e) => e.type !== 'healBoost'), boost] };
}

function activeTimedBoost<T extends CritBoostStatusEffect | HealBoostStatusEffect | ExpBoostStatusEffect>(
  character: Character,
  type: T['type'],
  currentDayKey: string,
): T | undefined {
  const boost = character.statusEffects?.find((e): e is T => e.type === type);
  if (!boost) return undefined;
  return daysBetweenDayKeys(boost.appliedDayKey, currentDayKey) < boost.durationDays ? boost : undefined;
}
