import { applyResist, bossAttackAnchorHealth, bossExpReward, bossNumber, generateBoss, withBossNumber } from './boss';
import { activeBlind, activeSever, activeSunder, bloodlustActive, frenzyActive, reflectActive, resolveBreakpoints, spendPassedBreakpoints } from './bossSkills';
import type { FiredBossSkill } from './bossSkills';
import { createCharacter, heroClassFor, STARTER_ITEMS } from './character';
import type { HeroClass } from './character';
import { DIFFICULTY_WEIGHT } from './constants/difficulty';
import { bossGold, DEATH_SETBACK, REVIVE_GEMS } from './constants/economy';
import { TUNING } from './constants/tuning';
import { characterGold } from './gold';
import { checksOn, crowdingFactor, dailyCheckFactor, rerollAllDamageTypes, skillBaseDamage } from './habits';
import { activeHealBoost, addExpAndResolveLevelUps, critChanceBeforeBlind, effectiveCritChance, effectiveStat, expToNextLevel, itemStatMultiplier, statAtLevel } from './leveling';
import { bumpCritStreak, bumpSpellweave, critMultiplierFor, effectDamageMultiplier, effectUsedToday, hasItemEffect, isForcedCrit, stampEffectDay, stampPrism, starfallReady } from './itemEffects';
import { ITEM_CATALOG, itemBonusPercent, itemFlatBonus, rollItemDrops, rollScavengerDrop } from './items';
import type { ItemDef } from './items';
import { pickRandom, type Rng } from './rng';
import { bossKillHealPct, dodgeChancePct, healsCanCrit, HEAL_CRIT_MULTIPLIER, lastStandFactor, milestoneExpMultiplier, weeklyMightMultiplier } from './talents';
import { completeHabitStreak, rankBonus, rankMultiplier, resetHabitStreak, streakBonus } from './streaks';
import { daysBetweenDayKeys } from './time';
import type { Boss, BossSkillId, Character, DamageType, Difficulty, Habit, Period, Quest, WoundsStatusEffect } from './types';

const REVIVE_HEALTH_FRACTION = 0.5;

/** Maps a habit's damage type to the starter-stat field that drives it. */
export const DAMAGE_TYPE_STARTER_STAT: Record<DamageType, keyof Character['starterStats']> = {
  physical: 'physicalDamage',
  magic: 'magicDamage',
  healing: 'healing',
  trueDamage: 'trueDamage',
};

/**
 * A flat bonus multiplier for weekly habits — separate from (never folded
 * into) `baseDamage`, unlike the old periodRewardMultiplier it replaces, so
 * it can be surfaced to the player as its own line in the stats modal
 * rather than hidden inside the base number. Purely a reward bump for
 * weeklies, which are used a seventh as often.
 */
export function weeklyBonusMultiplier(period: Period): number {
  return period === 'weekly' ? TUNING.WEEKLY_BONUS_MULTIPLIER : 1;
}

/** A habit's permanent Special/Ult bonus multiplier, applied only on a first (non-Overdrive) use. */
export function levelRewardMultiplier(habit: Habit): number {
  if (habit.isSpecial) return TUNING.SPECIAL_MULTIPLIER;
  if (habit.isUlt) return TUNING.ULT_MULTIPLIER;
  return 1;
}

/**
 * How many of a habit's up-to-OVERDRIVE_MAX_EXTRA_USES extra activations
 * remain for the current period — 0 if it isn't Overdrive-capable at all.
 * Lazily compares against the stored period key rather than actively
 * resetting it, mirroring how `lastCompletedPeriodKey`/`lastCheckedPeriodKey`
 * are compared elsewhere in this engine.
 */
export function overdriveUsesRemaining(habit: Habit, currentPeriodKey: string): number {
  if (!habit.isOverdrive) return 0;
  const usedSoFar = habit.overdrivePeriodKey === currentPeriodKey ? habit.overdriveUsesThisPeriod ?? 0 : 0;
  return Math.max(0, TUNING.OVERDRIVE_MAX_EXTRA_USES - usedSoFar);
}

/** Display helper: the damage an Overdrive activation deals given the pre-bonus amount a normal use would deal. */
export function overdriveDamagePreview(baseAmountBeforeBonus: number): number {
  return baseAmountBeforeBonus * TUNING.OVERDRIVE_DAMAGE_FACTOR;
}

/** Bumps a habit's Overdrive-use counter for the current period, lazily resetting if the period rolled over. */
function bumpOverdriveUse(habit: Habit, currentPeriodKey: string): Habit {
  const usedSoFar = habit.overdrivePeriodKey === currentPeriodKey ? habit.overdriveUsesThisPeriod ?? 0 : 0;
  return { ...habit, overdrivePeriodKey: currentPeriodKey, overdriveUsesThisPeriod: usedSoFar + 1 };
}

/**
 * The player's active Wounds effect as of `currentDayKey`, or undefined if
 * none is active (never applied, or applied but its durationDays have
 * elapsed). Lazy — doesn't prune the stale entry from `character.statusEffects`
 * itself; it just gets overwritten the next time Wounds is (re-)applied (see
 * `missHabit`). Mirrors `overdriveUsesRemaining`'s "compare stored key to
 * current key" pattern above. `currentDayKey` must be `dailyPeriodKey(now)`,
 * never a weekly habit's period key — Wounds duration is always in days.
 */
export function activeWoundsEffect(character: Character, currentDayKey: string): WoundsStatusEffect | undefined {
  const wounds = character.statusEffects?.find((e): e is WoundsStatusEffect => e.type === 'wounds');
  if (!wounds) return undefined;
  return daysBetweenDayKeys(wounds.appliedDayKey, currentDayKey) < wounds.durationDays ? wounds : undefined;
}

/** Healing multiplier from any active Wounds effect and Healing boost — 1 (no-op) if neither. */
export function healingMultiplier(character: Character, currentDayKey: string): number {
  const wounds = activeWoundsEffect(character, currentDayKey)?.effectRate ?? 1;
  const boost = 1 + (activeHealBoost(character, currentDayKey)?.bonus ?? 0);
  return wounds * boost;
}

export type HabitDamageBreakdown = {
  /** The type's full stat × difficulty × crowding × the daily ceiling (see skillBaseDamage) — before items, streak, weekly bonus, or Special/Ult. */
  baseDamage: number;
  /** True when its base is cut: a healing skill past the second, or (with a day key) today's uses past FULL_POWER_CHECKS. */
  crowded: boolean;
  itemMultiplier: number;
  /** RANK_BONUS per rank (HEAL_RANK_BONUS for healing), e.g. 5 for +500%. */
  rankBonus: number;
  /** STREAK_BONUS per streak count (WEEKLY_STREAK_BONUS for a weekly), e.g. 1.12 for +112%. */
  streakBonus: number;
  /** 1 + rankBonus + streakBonus — see rankMultiplier. */
  rankMultiplier: number;
  /** WEEKLY_BONUS_MULTIPLIER for a weekly habit (times Weekly Might's share for damage), 1 (no-op) for a daily one — see `weeklyBonusMultiplier`. */
  weeklyMultiplier: number;
  bonusMultiplier: number;
  /** Conditional item effects right now (see effectDamageMultiplier) — 1 when none apply, or without a boss. */
  effectMultiplier: number;
  /** baseDamage * itemMultiplier * rankMultiplier * weeklyMultiplier * bonusMultiplier * effectMultiplier. */
  effectiveDamage: number;
};

/**
 * A preview breakdown of what completing `habit` right now would deal,
 * decomposed into the same factors `completeHabit` multiplies together —
 * used by the UI to show each multiplier alongside the final number rather
 * than just the final number. Uses `habit.streakCount` as-is (this is a
 * preview of the *current* state, not a simulation of the streak bump that
 * completing it would cause). Pass the boss and today's key to include
 * conditional item effects (Giantslayer, Moonwell, ...) and the daily
 * ceiling for the next use today; without them both are 1.
 */
export function habitDamageBreakdown(
  character: Character,
  habit: Habit,
  allHabits: Habit[],
  boss?: Boss,
  currentDayKey?: string,
): HabitDamageBreakdown {
  const statField = DAMAGE_TYPE_STARTER_STAT[habit.damageType];
  const rawStat = statAtLevel(character.starterStats[statField], character.level, statField) + itemFlatBonus(character, statField);
  const checkNumber = currentDayKey ? checksOn(character, currentDayKey) + 1 : 1;
  const baseDamage = skillBaseDamage(habit, allHabits, rawStat, checkNumber);
  const itemMultiplier = itemStatMultiplier(character, statField);
  const rankMult = rankMultiplier(habit);
  const weeklyMult = weeklyBonusMultiplier(habit.period) * weeklyMightMultiplier(character, habit);
  const bonusMultiplier = levelRewardMultiplier(habit);
  const effectMultiplier = boss && currentDayKey ? effectDamageMultiplier(character, habit, boss, currentDayKey) : 1;
  return {
    baseDamage,
    crowded: crowdingFactor(habit, allHabits) * dailyCheckFactor(checkNumber) < 1,
    itemMultiplier,
    rankBonus: rankBonus(habit),
    streakBonus: streakBonus(habit),
    rankMultiplier: rankMult,
    weeklyMultiplier: weeklyMult,
    bonusMultiplier,
    effectMultiplier,
    effectiveDamage: baseDamage * itemMultiplier * rankMult * weeklyMult * bonusMultiplier * effectMultiplier,
  };
}

/**
 * What a medium rank-0, streak-0 skill of `damageType` hits for right now:
 * the raw stat (level and flat items) × the item multiplier. No crit, no
 * Special/Ult, no crowding.
 */
export function expectedMediumDailyDamage(character: Character, damageType: DamageType): number {
  const statField = DAMAGE_TYPE_STARTER_STAT[damageType];
  const rawStat = statAtLevel(character.starterStats[statField], character.level, statField) + itemFlatBonus(character, statField);
  return rawStat * itemStatMultiplier(character, statField);
}

export type CombatResult = {
  character: Character;
  boss: Boss;
  updatedHabit: Habit;
  milestoneExp: number;
  damageDealt?: number;
  wasCrit?: boolean;
  // Surfaced (rather than left as internal-only locals) purely so callers —
  // namely the activity log — can report these sub-effects separately,
  // without recomputing this function's formulas themselves.
  lifestealHealed?: number;
  // Bloodcrystal Blade's heal on a crit — not lifesteal, so reported apart from it.
  critHealed?: number;
  // Blessed: a heal skill's crit doubled its healing. Kept apart from wasCrit, which counts damage crits (trials, the log).
  healCrit?: true;
  reflectedDamage?: number;
  // A boss skill this hit made fire (see resolveBreakpoints in bossSkills.ts).
  bossSkill?: FiredBossSkill;
  // Running boss skills whose effect changed this blow (Blind held a crit down, Sever stopped lifesteal,
  // Wounds cut a heal, Undying held the boss up); the log shows each as a note.
  skillNotes?: BossSkillId[];
};

/**
 * The boss resist stat actually used against an attack, after clamping the
 * character's armorPen/magicPen percent to TUNING.ARMOR_MAGIC_PEN_CAP_PCT
 * and reducing resistStat by that percent. Exported (and unit-tested)
 * separately from completeHabit because no current item combination in the
 * catalog sums past the cap, so an integration test alone could never
 * exercise the clamp actually engaging.
 */
export function effectiveResistAfterPen(resistStat: number, penPct: number): number {
  const cappedPenPct = Math.min(penPct, TUNING.ARMOR_MAGIC_PEN_CAP_PCT);
  return resistStat * (1 - cappedPenPct / 100);
}

/**
 * Resolves completing a habit: computes the habit's base damage/healing
 * (its type's full stat, see skillBaseDamage; `allHabits` is every owned
 * habit in store order, for crowding), applies the rank multiplier, bumps
 * the streak (ranking up at a milestone), and either heals the character
 * (healing type — boss untouched) or damages the boss (physical/magic
 * type — reduced by the boss's matching resist stat and, on
 * a crit roll, doubled). Healing habits never crit. A lifesteal item bonus
 * heals the character for a percent of the damage actually dealt (cut by
 * Wounds and raised by a Healing boost, like any heal; none while Severed), while the
 * boss's Reflect skill (while it runs) damages the character back for a percent
 * of that same damage — both computed off the same `dealt` amount, then netted
 * into a single health change. Any boss skill the hit knocks loose fires
 * afterward (see `resolveBreakpoints`) and comes back as `bossSkill`.
 * `currentDayKey` must be `dailyPeriodKey(now)` (never
 * `periodKeyFor(habit.period, now)`) — day-based effects (Wounds, Blind, the
 * boss skills) always run in days regardless of the habit's own period.
 */
export function completeHabit(
  character: Character,
  habit: Habit,
  allHabits: Habit[],
  boss: Boss,
  currentDayKey: string,
  rng: Rng,
  options: { isOverdriveUse?: boolean; markFactor?: number } = {},
): CombatResult {
  const result = resolveCompletion(character, habit, allHabits, boss, currentDayKey, rng, options);
  // The Practice Dummy falls to any check, whatever the roll or damage type (a heal too).
  if (boss.dummy) {
    return { ...result, boss: { ...result.boss, health: 0, playerHasHit: true }, damageDealt: Math.max(result.damageDealt ?? 0, boss.health) };
  }
  const skill = resolveBreakpoints(boss.health, result.boss, result.character, currentDayKey, rng);
  const skillNotes: BossSkillId[] = [...(result.skillNotes ?? []), ...(skill.undyingHeld ? (['undying'] as const) : [])];
  return { ...result, boss: skill.boss, character: skill.character, ...(skill.fired && { bossSkill: skill.fired }), ...(skillNotes.length > 0 && { skillNotes }) };
}

/** completeHabit's hit itself, before any boss skill fires. */
function resolveCompletion(
  character: Character,
  habit: Habit,
  allHabits: Habit[],
  boss: Boss,
  currentDayKey: string,
  rng: Rng,
  options: { isOverdriveUse?: boolean; markFactor?: number },
): CombatResult {
  const isOverdriveUse = options.isOverdriveUse ?? false;
  const statField = DAMAGE_TYPE_STARTER_STAT[habit.damageType];
  const rawStat = statAtLevel(character.starterStats[statField], character.level, statField) + itemFlatBonus(character, statField);
  // Every use today counts toward the daily ceiling (see dailyCheckFactor).
  const checkNumber = checksOn(character, currentDayKey) + 1;
  const baseDamage = skillBaseDamage(habit, allHabits, rawStat, checkNumber);
  const itemMultiplier = itemStatMultiplier(character, statField);
  // An Overdrive activation is an extra use of an already-checked-off habit:
  // it doesn't touch the streak or grant milestone EXP again, and never
  // gets the Special/Ult bonus — only OVERDRIVE_DAMAGE_FACTOR damage
  // (full damage with Dynamo Core).
  const streakResult = isOverdriveUse ? { habit, milestoneExp: 0 } : completeHabitStreak(habit);
  const updatedHabit = streakResult.habit;
  const milestoneExp =
    (hasItemEffect(character, 'banner') ? streakResult.milestoneExp * TUNING.ITEM_EFFECTS.BANNER_MILESTONE_MULTIPLIER : streakResult.milestoneExp) *
    milestoneExpMultiplier(character);
  // The rank and streak before this completion bumps them.
  const multiplier = rankMultiplier(habit);
  const weeklyMult = weeklyBonusMultiplier(habit.period) * weeklyMightMultiplier(character, habit);
  const bonusMultiplier = isOverdriveUse ? 1 : levelRewardMultiplier(habit);
  const overdriveFactor = isOverdriveUse && !hasItemEffect(character, 'dynamo') ? TUNING.OVERDRIVE_DAMAGE_FACTOR : 1;
  const effectMultiplier = effectDamageMultiplier(character, habit, boss, currentDayKey);
  // The Toll mark (see signatures/toll.ts): the day's marked habit hits, or heals, twice.
  const markFactor = options.markFactor ?? 1;
  const amount = baseDamage * itemMultiplier * multiplier * weeklyMult * bonusMultiplier * overdriveFactor * effectMultiplier * markFactor;
  // Counts a magic use toward Spellweave's stacks for the rest of today (no-op otherwise).
  const wovenCharacter = { ...bumpSpellweave(character, habit, currentDayKey), checksToday: { dayKey: currentDayKey, count: checkNumber } };

  if (habit.damageType === 'healing') {
    const maxHealth = effectiveStat(character, 'health');
    const mending =
      hasItemEffect(character, 'titans-mending') && character.currentHealth < maxHealth * TUNING.ITEM_EFFECTS.TITANS_MENDING_BELOW_PCT
        ? TUNING.ITEM_EFFECTS.TITANS_MENDING_MULTIPLIER
        : 1;
    // Blessed: a heal skill rolls a crit at the hero's crit chance (Blind stops it). Rolled only with the talent, so rng use is unchanged without it.
    const healRoll = healsCanCrit(character) ? rng() : undefined;
    const healCrit = healRoll !== undefined && healRoll < effectiveCritChance(character, currentDayKey);
    const healNotes: BossSkillId[] = [];
    if (healRoll !== undefined && !healCrit && activeBlind(character, currentDayKey) && healRoll < critChanceBeforeBlind(character, currentDayKey)) healNotes.push('blind');
    if (activeWoundsEffect(character, currentDayKey)) healNotes.push('wounds');
    const woundedAmount = amount * healingMultiplier(character, currentDayKey) * mending * (healCrit ? HEAL_CRIT_MULTIPLIER : 1);
    const healed = Math.min(character.currentHealth + woundedAmount, maxHealth);
    // Censer of Wrath: the heal (before the max-health cap, so it works at
    // full health) also hits the boss, as true damage — no crit, no resist.
    const censerDamage = hasItemEffect(character, 'censer-of-wrath') ? woundedAmount * TUNING.ITEM_EFFECTS.CENSER_DAMAGE_FRACTION : 0;
    // Wellspring Crown: whatever the heal overshoots max health by hits the
    // boss too, also as true damage (on top of Censer of Wrath's share).
    const overheal = Math.max(0, character.currentHealth + woundedAmount - maxHealth);
    const wellspringDamage = hasItemEffect(character, 'wellspring') ? overheal * TUNING.ITEM_EFFECTS.WELLSPRING_DAMAGE_FRACTION : 0;
    const bossDamage = censerDamage + wellspringDamage;
    const newBoss = bossDamage > 0 ? { ...boss, health: Math.max(0, boss.health - bossDamage) } : boss;
    return {
      character: { ...wovenCharacter, currentHealth: healed },
      boss: newBoss,
      updatedHabit,
      milestoneExp,
      damageDealt: bossDamage > 0 ? bossDamage : undefined,
      ...(healCrit && { healCrit: true as const }),
      ...(healNotes.length > 0 && { skillNotes: healNotes }),
    };
  }

  // Rolled unconditionally (before any forced crit) so rng() consumption stays
  // independent of which effects are equipped.
  const critRoll = rng();
  const rolledCrit = critRoll < effectiveCritChance(character, currentDayKey);
  const starfall = starfallReady(character, habit, currentDayKey);
  const wasCrit = rolledCrit || isForcedCrit(character, habit, boss, currentDayKey);
  const critAmount = wasCrit ? amount * critMultiplierFor(character, habit) : amount;
  // True damage ignores armor/magicResist entirely — it's not physical or
  // magic, so neither mitigation stat (nor armorPen/magicPen) applies to it.
  // Hunter's Eye crits ignore them too.
  let dealt = critAmount;
  if (habit.damageType !== 'trueDamage' && !(wasCrit && hasItemEffect(character, 'hunters-eye'))) {
    const resistStat = habit.damageType === 'physical' ? boss.armor : boss.magicResist;
    const penStat = habit.damageType === 'physical' ? 'armorPen' : 'magicPen';
    const effectiveResistStat = effectiveResistAfterPen(resistStat, itemBonusPercent(character, penStat));
    dealt = applyResist(critAmount, effectiveResistStat);
  }
  const newBoss: Boss = {
    ...boss,
    health: Math.max(0, boss.health - dealt),
    playerHasHit: true,
    ...(dealt > boss.health && { overkill: dealt - boss.health }),
  };

  // Sever (a boss skill) stops item lifesteal; Bloodcrystal's crit heal isn't lifesteal and still lands.
  const severed = !!activeSever(character, currentDayKey);
  const lifestealPct = severed ? 0 : itemBonusPercent(character, 'lifesteal');
  const maxHealth = effectiveStat(character, 'health');
  const bloodthornHeal = wasCrit && hasItemEffect(character, 'bloodthorn') ? maxHealth * (TUNING.ITEM_EFFECTS.BLOODTHORN_CRIT_HEAL_PCT / 100) : 0;
  // Both heals are cut by Wounds and raised by a Healing boost.
  const healMultiplier = healingMultiplier(character, currentDayKey);
  const lifestealHealed = dealt * (lifestealPct / 100) * healMultiplier;
  const critHealed = bloodthornHeal * healMultiplier;
  const healed = lifestealHealed + critHealed;
  // Null Mirror resists Reflect when it fires (see bossSkills.ts); this also
  // covers a Reflect that fired before the mirror was equipped.
  const reflected =
    hasItemEffect(character, 'null-mirror') || !reflectActive(boss, currentDayKey) ? 0 : dealt * (TUNING.BOSS_SKILLS.REFLECT_PCT / 100);
  const netHealthChange = healed - reflected;
  // Running skills that changed this blow: a crit Blind held down, lifesteal Sever stopped, a heal Wounds cut.
  const skillNotes: BossSkillId[] = [];
  if (!rolledCrit && activeBlind(character, currentDayKey) && critRoll < critChanceBeforeBlind(character, currentDayKey)) skillNotes.push('blind');
  if (severed && dealt > 0 && itemBonusPercent(character, 'lifesteal') > 0) skillNotes.push('sever');
  if (healed > 0 && activeWoundsEffect(character, currentDayKey)) skillNotes.push('wounds');
  const newHealth = Math.min(Math.max(character.currentHealth + netHealthChange, 0), maxHealth);
  const stampedCharacter = stampPrism(starfall ? stampEffectDay(wovenCharacter, 'starfall', currentDayKey) : wovenCharacter, habit, currentDayKey);
  // A crit raises Void Longbow's crit chance for the rest of today's hits, not this one.
  const streakCharacter = wasCrit ? bumpCritStreak(stampedCharacter, currentDayKey) : stampedCharacter;
  const newCharacter = netHealthChange !== 0 ? { ...streakCharacter, currentHealth: newHealth } : streakCharacter;

  return {
    character: newCharacter,
    boss: newBoss,
    updatedHabit,
    milestoneExp,
    damageDealt: dealt,
    wasCrit,
    lifestealHealed: lifestealHealed > 0 ? lifestealHealed : undefined,
    critHealed: critHealed > 0 ? critHealed : undefined,
    reflectedDamage: reflected > 0 ? reflected : undefined,
    ...(skillNotes.length > 0 && { skillNotes }),
  };
}

/**
 * Resolves an Overdrive activation of a habit already checked off this
 * period: same combat resolution as `completeHabit` (crit/lifesteal/reflect
 * all still apply) but at OVERDRIVE_DAMAGE_FACTOR damage via its
 * `isOverdriveUse` option, then bumps the habit's Overdrive-use counter for
 * `overdrivePeriodKey`. Callers are responsible for checking
 * `overdriveUsesRemaining` beforehand — this doesn't guard against over-use
 * itself. `currentDayKey` and `overdrivePeriodKey` are genuinely different
 * keys — the former is always daily (for Wounds, see `completeHabit`), the
 * latter matches the habit's own daily/weekly period (for the overdrive-use
 * counter) — so they're kept as distinctly-named params rather than one.
 */
export function overdriveHabit(
  character: Character,
  habit: Habit,
  allHabits: Habit[],
  boss: Boss,
  currentDayKey: string,
  overdrivePeriodKey: string,
  rng: Rng,
): CombatResult {
  const result = completeHabit(character, habit, allHabits, boss, currentDayKey, rng, { isOverdriveUse: true });
  return { ...result, updatedHabit: bumpOverdriveUse(result.updatedHabit, overdrivePeriodKey) };
}

/**
 * The actual damage a boss's raw physicalAttack/magicAttack stat deals on a
 * missed *medium* daily habit — MISS_DAMAGE_FACTOR baked in, with the
 * difficulty weight canceling out to 1 (medium's weight/1.5 == 1). The raw
 * stat alone overstates what actually lands (see `missHabit` for the full
 * formula), so the UI shows this instead: an easy miss deals ~0.67x this,
 * a hard miss ~1.33x, and any crit doubles it.
 */
export function bossMissDamage(attackStat: number): number {
  return attackStat * TUNING.MISS_DAMAGE_FACTOR;
}

/** What one boss attack on the player did — shared by a missed habit and a missed quest. */
type BossStrike = {
  character: Character;
  boss: Boss;
  wasCrit: boolean;
  // Which of the boss's two attacks the roll below picked — surfaced
  // for the activity log so a boss hit reads as physical or magic.
  attackType: 'physical' | 'magic';
  // Capped at the boss's maxHealth, so this is the actual health gained,
  // not the raw `damage * lifestealPct` — surfaced for the activity log.
  bossLifestealHealed?: number;
  // Unbroken: the hit was dodged. The streak still resets and it counts as a miss everywhere else.
  dodged?: true;
  // Sunder was running and the hero had resist for it to halve (shown in the log).
  skillNotes?: BossSkillId[];
};

/**
 * One boss attack on the player: a coin-flip between the boss's physical and
 * magic attack (not their average — the boss "attacks" with one or the
 * other), scaled by `difficulty`, doubled on a crit
 * roll (using the boss's crit chance), then cut by the player's armor or
 * magic resist. The boss's own lifesteal% (if any) heals it for a percent of
 * that same damage, capped at its max health. Boss hits never apply
 * Wounds: that's a boss skill now (see bossSkills.ts). Each hit already
 * landed today softens this one by MISS_DAMAGE_FALLOFF, never below
 * MISS_DAMAGE_FLOOR (a dodge doesn't count). `currentDayKey` must be `dailyPeriodKey(now)`.
 * `hitCountDayKey` files the hit under another day's count (the recap's hits
 * belong to yesterday), so today's count starts fresh.
 */
function bossStrike(
  character: Character,
  boss: Boss,
  difficulty: Difficulty,
  currentDayKey: string,
  rng: Rng,
  hitCountDayKey: string = currentDayKey,
  markFactor = 1,
): BossStrike {
  const attackType: 'physical' | 'magic' = rng() < (boss.physicalShare ?? 0.5) ? 'physical' : 'magic';
  const attack = attackType === 'physical' ? boss.physicalAttack : boss.magicAttack;
  // Rolled every miss (so the rng sequence is stable), but only a Frenzied boss can crit.
  const critRoll = rng();
  const wasCrit = frenzyActive(boss, currentDayKey) && critRoll < TUNING.BOSS_SKILLS.FRENZY_CRIT_CHANCE;
  // Unbroken: rolled every strike too. A dodged hit does nothing: no damage, no boss lifesteal or Bloodlust heal, Dawnguard Helm kept, hero not flagged as hurt.
  const dodgeRoll = rng();
  if (dodgeRoll * 100 < dodgeChancePct(character)) return { character, boss, wasCrit: false, attackType, dodged: true };
  // Each boss hit already landed today softens this one (MISS_DAMAGE_FALLOFF), down to MISS_DAMAGE_FLOOR.
  const hitsToday = character.bossHitsToday?.dayKey === hitCountDayKey ? character.bossHitsToday.count : 0;
  const damage =
    attack * TUNING.MISS_DAMAGE_FACTOR * (DIFFICULTY_WEIGHT[difficulty] / 1.5) *
    (wasCrit ? TUNING.CRIT_MULTIPLIER : 1) * Math.max(TUNING.MISS_DAMAGE_FLOOR, TUNING.MISS_DAMAGE_FALLOFF ** hitsToday) * markFactor;
  // Sunder (a boss skill) halves the player's armor and magic resist.
  const sunderFactor = activeSunder(character, currentDayKey) ? TUNING.BOSS_SKILLS.SUNDER_FACTOR : 1;
  const fullResistStat = attackType === 'physical' ? itemFlatBonus(character, 'armor') : itemFlatBonus(character, 'magicResist');
  const playerResistStat = fullResistStat * sunderFactor;
  // Dawnguard Helm: the first hit each day is softened.
  const dawnguard = hasItemEffect(character, 'dawnguard') && !effectUsedToday(character, 'dawnguard', currentDayKey);
  // Last Stand softens a hit that lands while the hero is already low.
  const lastStand = lastStandFactor(character, effectiveStat(character, 'health'));
  const mitigatedDamage = applyResist(damage, playerResistStat) * (dawnguard ? TUNING.ITEM_EFFECTS.DAWNGUARD_FACTOR : 1) * lastStand;
  const newHealth = Math.max(0, character.currentHealth - mitigatedDamage);
  // Bloodbound Carapace (bosses can't heal) blocks both the boss's lifesteal
  // and Bloodlust's flat heal, which the log and popup show as lifesteal too.
  // It resists Bloodlust and Mend when they fire (see bossSkills.ts); the
  // Bloodlust check here covers one that fired before it was equipped.
  const bloodbound = hasItemEffect(character, 'bloodbound');
  const bossLifestealPct = bloodbound ? 0 : boss.lifestealPct;
  const bloodlustHeal =
    !bloodbound && bloodlustActive(boss, currentDayKey) ? boss.maxHealth * (TUNING.BOSS_SKILLS.BLOODLUST_HEAL_PCT / 100) : 0;
  const healedBoss = Math.min(boss.maxHealth, boss.health + mitigatedDamage * bossLifestealPct + bloodlustHeal);
  const bossLifestealHealed = healedBoss - boss.health;
  const newBoss: Boss = { ...boss, health: healedBoss, hurtPlayer: true };

  const hitCharacter = dawnguard ? stampEffectDay(character, 'dawnguard', currentDayKey) : character;

  return {
    character: {
      ...hitCharacter,
      currentHealth: newHealth,
      // A later day's count stays: a recap hit never wipes today's.
      bossHitsToday: character.bossHitsToday && character.bossHitsToday.dayKey > hitCountDayKey
        ? character.bossHitsToday
        : { dayKey: hitCountDayKey, count: hitsToday + 1 },
    },
    boss: newBoss,
    wasCrit,
    attackType,
    bossLifestealHealed: bossLifestealHealed > 0 ? bossLifestealHealed : undefined,
    ...(sunderFactor < 1 && fullResistStat > 0 && { skillNotes: ['sunder' as const] }),
  };
}

/**
 * Resolves missing a habit: resets its streak and hits the character with a
 * boss attack (see `bossStrike`) — a missed weekly hits exactly as hard as
 * a missed daily of the same difficulty. `markFactor` is Toll's 2x on the
 * day's marked habit (see dealtFactor and takenFactor in signatures).
 */
export function missHabit(
  character: Character,
  habit: Habit,
  boss: Boss,
  currentDayKey: string,
  rng: Rng,
  hitCountDayKey?: string,
  markFactor = 1,
): BossStrike & { updatedHabit: Habit } {
  const strike = bossStrike(character, boss, habit.difficulty, currentDayKey, rng, hitCountDayKey, markFactor);
  return { ...strike, updatedHabit: resetHabitStreak(habit) };
}

/**
 * Resolves missing a quest's due date: hits the character exactly as a missed
 * daily of the same difficulty would (armor, magic resist, crit, lifesteal).
 * The quest itself isn't touched here — the caller flags it overdue.
 */
export function missQuest(character: Character, quest: Quest, boss: Boss, currentDayKey: string, rng: Rng): BossStrike {
  return bossStrike(character, boss, quest.difficulty, currentDayKey, rng);
}

/**
 * Whether a fallen hero can revive for gems (docs/ideas/2026-11-13-shop-economy.md §3):
 * `standing` while the rounded health is above 0, else `buy` or `short`. Open
 * on every fall, as long as the gems cover it.
 */
export function reviveState(character: Character, gems: number): 'buy' | 'short' | 'standing' {
  // Rounded, matching the rounded "is dead" check that raised the death screen.
  if (Math.round(character.currentHealth) > 0) return 'standing';
  return gems >= REVIVE_GEMS ? 'buy' : 'short';
}

/**
 * Revives a fallen hero at half max health against the same boss, keeping
 * everything else. Null unless reviveState reads `buy`. The caller spends
 * `gemsSpent` from the account.
 */
export function reviveForGems(character: Character, gems: number): { character: Character; gemsSpent: number } | null {
  if (reviveState(character, gems) !== 'buy') return null;
  return {
    character: { ...character, fallItemId: undefined, currentHealth: effectiveStat(character, 'health') * REVIVE_HEALTH_FRACTION },
    gemsSpent: REVIVE_GEMS,
  };
}

/** What a death would take from `character`: levels (never below 1), carried gold, and equipped items. */
export function deathToll(character: Character): { levels: number; gold: number; items: number } {
  return {
    levels: Math.max(0, Math.min(DEATH_SETBACK.levels, character.level - 1)),
    gold: Math.floor((characterGold(character) * DEATH_SETBACK.goldPct) / 100),
    items: Math.min(DEATH_SETBACK.items, character.equippedItemIds.length),
  };
}

/**
 * Picks the worn item a fall will take (Character.fallItemId), at the moment
 * of the fall, so the death screen can name it before the player chooses. A
 * pick still worn stands, so a reload names the same item. No-op for a hero
 * still standing or with nothing worn.
 */
export function markFallItem(character: Character, rng: Rng): Character {
  if (Math.round(character.currentHealth) > 0 || deathToll(character).items === 0) return character;
  if (character.fallItemId && character.equippedItemIds.includes(character.fallItemId)) return character;
  return { ...character, fallItemId: pickRandom(character.equippedItemIds, rng) };
}

/**
 * No-op unless the boss's health has reached 0. When it has, grants the
 * boss's EXP reward (resolving any resulting level-ups), rolls this
 * character's item drop for this kill, and spawns the next boss — carrying
 * this run's hidden difficulty modifier (`boss.difficultyModifier`) forward
 * onto it, so it stays constant for the whole run rather than re-rolling
 * every boss.
 *
 * Checks the *rounded* health, not the raw float: damage math can leave a
 * tiny positive remainder (e.g. 0.3) that the health bar already displays
 * rounded down to 0 — without this, the boss would visually read "dead"
 * but not actually be defeated until one more hit.
 */
export function resolveBossDefeatIfDead(
  character: Character,
  boss: Boss,
  rng: Rng,
  currentDayKey?: string,
): {
  character: Character;
  boss: Boss;
  defeated: boolean;
  levelsGained: number;
  itemsDropped: ItemDef[];
  itemHealed?: number;
  /** Health the Second Wind talent restored (Soul Lantern's is itemHealed). */
  talentHealed?: number;
  /** The pre-item EXP the kill granted at the slayer's level; 0 when the boss isn't dead. */
  expReward: number;
  /** Gold the kill paid (bossGold); 0 when the boss isn't dead. */
  goldReward: number;
} {
  if (Math.round(boss.health) > 0) {
    return { character, boss, defeated: false, levelsGained: 0, itemsDropped: [], expReward: 0, goldReward: 0 };
  }
  // The Practice Dummy pays exactly the EXP left to the next level, and nothing
  // else (no gold, drops or on-kill heals); boss #1 rises after it.
  if (boss.dummy) {
    const expReward = Math.max(0, expToNextLevel(character.level) - character.exp);
    const { character: leveled, levelsGained } = addExpAndResolveLevelUps(character, expReward, currentDayKey);
    const next = generateBoss(1, rng, undefined, bossAttackAnchorHealth(1, leveled.starterStats.health, leveled.level));
    return { character: leveled, boss: next, defeated: true, levelsGained, itemsDropped: [], expReward, goldReward: 0 };
  }
  // Rolled before the drops, which read the leveled character.
  const expReward = bossExpReward(character.level, rng);
  const { character: leveled, levelsGained } = addExpAndResolveLevelUps(character, expReward, currentDayKey);
  // Soul Lantern: each fallen boss restores health (capped at max).
  const maxHealth = effectiveStat(leveled, 'health');
  const lanternHealth = hasItemEffect(leveled, 'soul-lantern')
    ? Math.min(leveled.currentHealth + maxHealth * (TUNING.ITEM_EFFECTS.SOUL_LANTERN_HEAL_PCT / 100), maxHealth)
    : leveled.currentHealth;
  const itemHealed = lanternHealth - leveled.currentHealth;
  // Second Wind heals on top of the Lantern, still capped at max.
  const windHealth = Math.min(lanternHealth + maxHealth * (bossKillHealPct(leveled) / 100), maxHealth);
  const talentHealed = windHealth - lanternHealth;
  const dropped = rollItemDrops(leveled, rng);
  // Scavenger: one more roll for one extra item, past the usual cap.
  const itemsDropped = [...dropped, ...rollScavengerDrop(leveled, dropped, rng)];
  const goldReward = bossGold(boss.index);
  const withItems: Character = {
    ...leveled,
    currentHealth: windHealth,
    gold: characterGold(leveled) + goldReward,
    ownedItemIds: [...leveled.ownedItemIds, ...itemsDropped.map((item) => item.id)],
  };
  // Base (pre-item) health anchors the next boss's attack — see
  // bossAttackAnchorHealth — so equipping health items doesn't just chase
  // the cap upward and cancel itself out.
  const baseMaxHealth = bossAttackAnchorHealth(boss.index + 1, withItems.starterStats.health, withItems.level);
  const generated = withBossNumber(generateBoss(boss.index + 1, rng, boss.difficultyModifier, baseMaxHealth, boss), bossNumber(boss) + 1);
  // Echoing Scythe: the killing blow's overkill carries into the next boss —
  // that boss only, and never down past 1 health, so kills can't chain.
  const carried = hasItemEffect(withItems, 'echoing-blade') ? Math.min(boss.overkill ?? 0, generated.health - 1) : 0;
  // Breakpoints the carry passes are spent without firing.
  const nextBoss = carried > 0 ? spendPassedBreakpoints({ ...generated, health: generated.health - carried }) : generated;
  return { character: withItems, boss: nextBoss, defeated: true, levelsGained, itemsDropped, expReward, goldReward, ...(itemHealed > 0 && { itemHealed }), ...(talentHealed > 0 && { talentHealed }) };
}

/**
 * The hero's half of a death (DEATH_SETBACK, see deathToll): one level back
 * (never below 1, EXP to 0), a tenth of the carried gold, and one equipped
 * item (the one markFallItem marked, else a random one: the only rng() draw),
 * then risen at full health. A lost relic leaves earnedRelicIds. Shared by
 * the road death and a dungeon's (see resolveDungeonDeath).
 */
export function applyDeathSetback(character: Character, rng: Rng): { character: Character; lostItem?: ItemDef } {
  const toll = deathToll(character);
  // The item marked at the fall (markFallItem), or one picked now if none was.
  const marked = character.fallItemId && character.equippedItemIds.includes(character.fallItemId) ? character.fallItemId : undefined;
  const lostId = toll.items > 0 ? (marked ?? pickRandom(character.equippedItemIds, rng)) : undefined;
  const lostItem = lostId ? ITEM_CATALOG.find((item) => item.id === lostId) : undefined;
  const without = (ids: string[] | undefined) => (lostId && ids?.includes(lostId) ? ids.filter((id) => id !== lostId) : ids);
  const setback: Character = {
    ...character,
    level: character.level - toll.levels,
    exp: 0,
    gold: characterGold(character) - toll.gold,
    ownedItemIds: without(character.ownedItemIds)!,
    equippedItemIds: without(character.equippedItemIds)!,
    doubledItemIds: without(character.doubledItemIds),
    earnedRelicIds: without(character.earnedRelicIds),
    deaths: (character.deaths ?? 0) + 1,
    fallItemId: undefined,
  };
  return { character: { ...setback, currentHealth: effectiveStat(setback, 'health') }, ...(lostItem && { lostItem }) };
}

/**
 * No-op unless the character's health has reached 0. When it has, the hero
 * takes the death setback (DEATH_SETBACK, see deathToll): one level back
 * (never below 1, EXP to 0), a tenth of the carried gold, and one equipped
 * item (the one markFallItem marked at the fall, else a random one). Everything else in the run stays: talents, items, slots,
 * enchants, habits and their streaks. The hero rises at full health at the new
 * level. The next boss is a new one, three bosses back in power (never below
 * 1) but shown as the same number, so the gap stays until prestige and each
 * death widens it. A lost relic leaves earnedRelicIds, so it can be bought
 * again. Rng order: the lost item (when none was marked), then the boss.
 */
export function resolvePlayerDeathIfDead(
  character: Character,
  boss: Boss,
  rng: Rng,
): { character: Character; boss: Boss; died: boolean; lostItem?: ItemDef } {
  // Rounded, matching the rounded "is dead" check that triggered the death
  // screen in the first place (see useCombatActions.ts) — otherwise a tiny
  // positive health remainder would make `restart()` dismiss the death
  // screen without actually taking the setback.
  if (Math.round(character.currentHealth) > 0) return { character, boss, died: false };
  const { character: risen, lostItem } = applyDeathSetback(character, rng);
  const power = Math.max(1, boss.index - DEATH_SETBACK.bossPower);
  const next = generateBoss(power, rng, boss.difficultyModifier, bossAttackAnchorHealth(power, risen.starterStats.health, risen.level), boss);
  return { character: risen, boss: withBossNumber(next, bossNumber(boss)), died: true, ...(lostItem && { lostItem }) };
}

/**
 * Gives a new run the hero picked on the new-hero screen. Picking the hero the
 * run was rolled as keeps everything; another hero re-rolls the physical/magic
 * split and true damage for it, and the skills' damage types too (a ranger
 * rolls true damage more often). Health and healing keep their roll, so boss 1,
 * made against this health, still fits. The hero starts with one of its
 * STARTER_ITEMS equipped. No-op unless the run is waiting on a pick (Character.heroPending).
 */
export function chooseHero(
  character: Character,
  habits: Habit[],
  heroClass: HeroClass,
  rng: Rng,
): { character: Character; habits: Habit[] } {
  if (!character.heroPending) return { character, habits };
  const starter = [pickRandom(STARTER_ITEMS[heroClass], rng)];
  const picked = { ...character, heroPending: false, ownedItemIds: starter, equippedItemIds: starter };
  if (heroClassFor(character) === heroClass) return { character: picked, habits };
  const { physicalDamage, magicDamage, trueDamage } = createCharacter(rng, heroClass).starterStats;
  return {
    character: { ...picked, starterStats: { ...character.starterStats, physicalDamage, magicDamage, trueDamage } },
    habits: rerollAllDamageTypes(habits, rng, heroClass),
  };
}
