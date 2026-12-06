import { DIFFICULTY_WEIGHT } from './constants/difficulty';
import { TUNING } from './constants/tuning';
import type { HeroClass } from './character';
import { pickWeighted, type Rng } from './rng';
import { dailyPeriodKey, dayOfWeekIndex, periodKeyFor, weekDayKeys } from './time';
import type { Character, DamageType, Difficulty, Habit, Period } from './types';

/**
 * What a brand-new player's first habit can roll: healing has nothing to heal
 * at full HP and no way to hurt the boss. Keeps the tuned odds among the rest.
 */
const FIRST_HABIT_DAMAGE_TYPES: readonly DamageType[] = ['physical', 'magic', 'trueDamage'];

/** The damage type roll odds for `heroClass`: a warrior rolls more physical, a cleric more magic, a ranger more true damage. */
function classDamageTypeWeights(heroClass?: HeroClass): Record<DamageType, number> {
  if (heroClass === 'warrior') return TUNING.WARRIOR_HABIT_DAMAGE_TYPE_WEIGHTS;
  if (heroClass === 'cleric') return TUNING.CLERIC_HABIT_DAMAGE_TYPE_WEIGHTS;
  if (heroClass === 'ranger') return TUNING.RANGER_HABIT_DAMAGE_TYPE_WEIGHTS;
  return TUNING.HABIT_DAMAGE_TYPE_WEIGHTS;
}

function damageTypeWeights(isFirstHabit: boolean, excludeHealing: boolean, heroClass?: HeroClass): Record<string, number> {
  const classWeights = classDamageTypeWeights(heroClass);
  const weights: Record<string, number> = isFirstHabit
    ? Object.fromEntries(FIRST_HABIT_DAMAGE_TYPES.map((type) => [type, classWeights[type]]))
    : { ...classWeights };
  if (excludeHealing) delete weights.healing;
  return weights;
}

/**
 * Whether one more healing skill fits: the healing skills among
 * `otherHabits` are fewer than HEAL_SKILL_CAP_SHARE of `skillCount` (rounded
 * up). Checked on new rolls only; healing skills over the cap are never
 * touched outside a reroll.
 */
export function healingAllowed(otherHabits: Habit[], skillCount: number): boolean {
  const healing = otherHabits.filter((h) => h.damageType === 'healing').length;
  return healing < Math.ceil(skillCount * TUNING.HEAL_SKILL_CAP_SHARE);
}

/**
 * Whether the next skill rolled must be healing: there are already
 * GUARANTEED_HEAL_SKILL - 1 `otherHabits` (daily or weekly) and none of
 * them heals.
 */
export function healingRequired(otherHabits: Habit[]): boolean {
  return otherHabits.length >= TUNING.GUARANTEED_HEAL_SKILL - 1 && !otherHabits.some((h) => h.damageType === 'healing');
}

/**
 * The type the next skill must roll so one of a hero's first two skills is
 * its preferred type: there is exactly one skill in `otherHabits` and it
 * isn't that type. Undefined otherwise, or with no `heroClass`.
 */
export function preferredRequired(otherHabits: Habit[], heroClass?: HeroClass): DamageType | undefined {
  if (!heroClass || otherHabits.length !== 1) return undefined;
  const preferred = TUNING.CLASS_PREFERRED_DAMAGE_TYPE[heroClass] as DamageType;
  return otherHabits[0].damageType === preferred ? undefined : preferred;
}

/**
 * `isFirstHabit` limits the damage type to physical, magic or true damage; pass it only
 * when the player has no habits yet. `excludeHealing` keeps it off healing
 * (see healingAllowed) and `forceHealing` makes it healing (see
 * healingRequired). `forceType` makes it that type (see preferredRequired).
 * `heroClass` picks the roll odds (see classDamageTypeWeights).
 */
export function createHabit(
  name: string,
  period: Period,
  difficulty: Difficulty,
  isBad: boolean,
  rng: Rng,
  days?: number[],
  isFirstHabit = false,
  excludeHealing = false,
  heroClass?: HeroClass,
  forceHealing = false,
  forceType?: DamageType,
): Habit {
  const dueDays = period === 'daily' ? normalizeDays(days) : undefined;
  return {
    id: crypto.randomUUID(),
    name,
    period,
    difficulty,
    damageType: forceHealing ? 'healing' : forceType ?? pickWeighted<DamageType>(damageTypeWeights(isFirstHabit, excludeHealing, heroClass), rng),
    isBad,
    streakCount: 0,
    rank: 0,
    lastCompletedPeriodKey: null,
    lastCheckedPeriodKey: null,
    ...(dueDays && { days: dueDays }),
  };
}

/** Sorted, deduped weekdays (0-6); undefined for none or all seven, i.e. a plain daily. */
export function normalizeDays(days: number[] | undefined): number[] | undefined {
  const unique = [...new Set(days ?? [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort((a, b) => a - b);
  return unique.length === 0 || unique.length === 7 ? undefined : unique;
}

/** Whether a streak freeze covers `habit` on `date`: its day for a daily, its whole week for a weekly. */
export function isFrozenOn(habit: Habit, date: Date): boolean {
  const frozen = habit.frozenDayKeys;
  if (!frozen?.length) return false;
  if (habit.period === 'daily') return frozen.includes(dailyPeriodKey(date));
  return weekDayKeys(date).every((key) => frozen.includes(key));
}

/** Whether `habit` can be used on `date`'s day: false on a set-day daily's rest days, and while a streak freeze covers it. */
export function isDueOn(habit: Habit, date: Date): boolean {
  if (isFrozenOn(habit, date)) return false;
  if (habit.period !== 'daily' || !habit.days) return true;
  return habit.days.includes(dayOfWeekIndex(date));
}

/** The first weekday after `today` (wrapping, so possibly `today` itself a week on) that is in `days`. */
export function nextDueDay(days: number[], today: number): number {
  for (let offset = 1; offset <= 7; offset++) {
    const day = (today + offset) % 7;
    if (days.includes(day)) return day;
  }
  return today;
}

/**
 * Re-rolls a habit's damage type; with `excludeCurrent`, the result is
 * guaranteed to differ from the current type, with `excludeHealing` it's
 * never healing, with `forceHealing` it's always healing, and with
 * `forceType` it's always that type. `heroClass` picks the roll odds.
 */
export function rerollDamageType(
  habit: Habit,
  rng: Rng,
  excludeCurrent = false,
  excludeHealing = false,
  heroClass?: HeroClass,
  forceHealing = false,
  forceType?: DamageType,
): Habit {
  if (forceHealing) return { ...habit, damageType: 'healing' };
  if (forceType) return { ...habit, damageType: forceType };
  const weights: Record<string, number> = { ...classDamageTypeWeights(heroClass) };
  if (excludeCurrent) delete weights[habit.damageType];
  if (excludeHealing) delete weights.healing;
  return {
    ...habit,
    damageType: pickWeighted<DamageType>(weights, rng),
  };
}

/**
 * Re-rolls every habit's damage type in order (a run reset) at `heroClass`'s
 * odds, keeping healing out once the habits rerolled so far fill the cap for
 * `habits.length`, and forcing it on the GUARANTEED_HEAL_SKILL-th if none
 * before it healed, and the second skill is forced to the hero's preferred type
 * when the first isn't (see preferredRequired). Order, ranks and streaks are kept.
 */
export function rerollAllDamageTypes(habits: Habit[], rng: Rng, heroClass?: HeroClass): Habit[] {
  const rerolled: Habit[] = [];
  for (const habit of habits) {
    rerolled.push(rerollDamageType(habit, rng, false, !healingAllowed(rerolled, habits.length), heroClass, healingRequired(rerolled), preferredRequired(rerolled, heroClass)));
  }
  return rerolled;
}

const VALID_DAMAGE_TYPES = new Set<string>(Object.keys(TUNING.HABIT_DAMAGE_TYPE_WEIGHTS));

/** Re-rolls a saved habit whose damage type no longer exists (the removed expGain type); otherwise returns it untouched. */
export function migrateHabitDamageType(habit: Habit, rng: Rng): Habit {
  return VALID_DAMAGE_TYPES.has(habit.damageType) ? habit : rerollDamageType(habit, rng);
}

/** A skill can't be removed on the day it was added (no add-and-delete to dodge a crowded slot). Older saves without the stamp never lock. */
export function removalLocked(habit: Habit, currentDayKey: string): boolean {
  return habit.createdDayKey === currentDayKey;
}

/**
 * A skill's cadence and difficulty can still change on the day it was added,
 * until its first check (no streak to carry across periods) and until a
 * freeze is bought on it (freezes are priced by the period).
 */
export function setupEditable(habit: Habit, currentDayKey: string): boolean {
  return habit.createdDayKey === currentDayKey && habit.lastCompletedPeriodKey === null && !habit.frozenDayKeys?.length;
}

/** What the edit form saves; `days` only applies to a daily. */
export interface HabitEdits {
  name: string;
  period: Period;
  difficulty: Difficulty;
  days?: number[];
}

/**
 * Applies the edit form: the name (blank keeps the old one) and a daily's days
 * any time, the period and difficulty only while `setupEditable`. A new period
 * is stamped like a new habit so the next rollover doesn't count a miss, and
 * drops a Special or Ult the period can't hold (grantLevelRewards can hand it
 * out again). The damage type never changes.
 */
export function applyHabitEdits(habit: Habit, edits: HabitEdits, now: Date): Habit {
  const open = setupEditable(habit, dailyPeriodKey(now));
  const period = open ? edits.period : habit.period;
  const edited: Habit = {
    ...habit,
    name: edits.name.trim() || habit.name,
    period,
    difficulty: open ? edits.difficulty : habit.difficulty,
    days: period === 'daily' ? normalizeDays(edits.days) : undefined,
  };
  if (!edited.days) delete edited.days;
  if (period !== habit.period) {
    edited.lastCheckedPeriodKey = periodKeyFor(period, now);
    if (period === 'weekly') edited.isSpecial = false;
    else edited.isUlt = false;
  }
  return edited;
}

/** Strips the level-triggered Special/Ult/Overdrive bonuses on a run reset (see `resolvePlayerDeathIfDead`). */
export function resetLevelRewards(habit: Habit): Habit {
  return {
    ...habit,
    isSpecial: false,
    isUlt: false,
    isOverdrive: false,
    overdrivePeriodKey: null,
    overdriveUsesThisPeriod: 0,
  };
}

/** A skill's difficulty weight around medium: easy ×2/3, medium ×1, hard ×4/3. */
export function difficultyFactor(difficulty: Difficulty): number {
  return DIFFICULTY_WEIGHT[difficulty] / DIFFICULTY_WEIGHT.medium;
}

/**
 * Healing crowds on its own: a healing skill past the FULL_POWER_HEAL_SKILLS
 * oldest healing ones heals at CROWDED_HEAL_SKILL_FACTOR. Every other skill
 * is 1. A habit not in `allHabits` counts as the next one added.
 */
export function crowdingFactor(habit: Habit, allHabits: Habit[]): number {
  if (habit.damageType !== 'healing') return 1;
  const found = allHabits.findIndex((h) => h.id === habit.id);
  const index = found === -1 ? allHabits.length : found;
  const olderHeals = allHabits.slice(0, index).filter((h) => h.damageType === 'healing').length;
  return olderHeals >= TUNING.FULL_POWER_HEAL_SKILLS ? TUNING.CROWDED_HEAL_SKILL_FACTOR : 1;
}

/** How many skill uses already landed on `dayKey` (see Character.checksToday). */
export function checksOn(character: Character, dayKey: string): number {
  return character.checksToday?.dayKey === dayKey ? character.checksToday.count : 0;
}

/**
 * The daily ceiling: the day's first FULL_POWER_CHECKS skill uses hit in
 * full, the next ones fade evenly down to the LAST_PAID_CHECK-th, and every
 * use past it hits for 0. `checkNumber` counts from 1.
 */
export function dailyCheckFactor(checkNumber: number): number {
  if (checkNumber <= TUNING.FULL_POWER_CHECKS) return 1;
  const fadeSteps = TUNING.LAST_PAID_CHECK + 1 - TUNING.FULL_POWER_CHECKS;
  return Math.max(0, (TUNING.LAST_PAID_CHECK + 1 - checkNumber) / fadeSteps);
}

/** Whether the `checkNumber`-th skill use of the day still pays EXP: none past LAST_PAID_CHECK. */
export function checkPaysExp(checkNumber: number): boolean {
  return checkNumber <= TUNING.LAST_PAID_CHECK;
}

/**
 * What a skill hits for before items, rank, streak and bonuses: its type's
 * full stat, weighted by difficulty, healing crowding and the daily ceiling
 * for the `checkNumber`-th use today (1 = full). No pools — adding a skill
 * never changes another skill's number, unless it's a healing skill past
 * the second.
 * Computed fresh every time; never stored on the Habit.
 */
export function skillBaseDamage(habit: Habit, allHabits: Habit[], statValue: number, checkNumber = 1): number {
  return statValue * difficultyFactor(habit.difficulty) * crowdingFactor(habit, allHabits) * dailyCheckFactor(checkNumber);
}
