// The Toll mark: while a boss's Toll has fired (the Drowned Crypt's signature
// skill), or while the Wraith's Knell is worn, one habit a day is marked. A
// marked habit deals 2x; under Toll its miss (or a given-in bad habit) also
// hits the hero 2x, unless the bell is worn. Marks are kept by day, so a miss
// resolved after the day turned reads the mark of the day it belongs to.

import { bossSkillEffectText } from '../bossSkills';
import { ITEM_CATALOG } from '../constants/itemCatalog';
import { isDueOn } from '../habits';
import { hasItemEffect } from '../items';
import { pickRandom } from '../rng';
import type { Rng } from '../rng';
import { dailyPeriodKey, periodKeyFor } from '../time';
import type { Boss, Character, Habit } from '../types';
import { signatureFired } from './types';
import type { Signature } from './types';

/** How many days of marks are kept: enough for any recap of missed days. */
const MARKS_KEPT = 8;

/** Whether this boss's Toll has fired (and not failed to Coin of Fate): it marks until the boss dies. */
export function tollActive(boss: Boss): boolean {
  return signatureFired(boss, 'toll');
}

/** Whether anything marks a habit today: a fired Toll or the worn bell. */
export function markSource(character: Character, boss: Boss): boolean {
  return tollActive(boss) || hasItemEffect(character, 'drowned-bell');
}

/**
 * The habits a mark can land on: dailies (good or bad) due today and not yet
 * checked today; only when there are no dailies at all, the weeklies not yet
 * done this week.
 */
export function markPool(habits: Habit[], now: Date): Habit[] {
  const dailies = habits.filter((h) => h.period === 'daily');
  if (dailies.length > 0) {
    const today = dailyPeriodKey(now);
    return dailies.filter((h) => isDueOn(h, now) && h.lastCompletedPeriodKey !== today);
  }
  const week = periodKeyFor('weekly', now);
  return habits.filter((h) => h.period === 'weekly' && h.lastCompletedPeriodKey !== week);
}

/** The habit marked on `dayKey`, if any. */
export function markFor(character: Character, dayKey: string): string | undefined {
  return character.marks?.find((m) => m.dayKey === dayKey)?.habitId;
}

/**
 * Today's mark, picked while a source is on and none is set for today. With
 * nothing in the pool (all checked), none is picked: it comes the next day.
 * The same character back when nothing changes.
 */
export function ensureMark(character: Character, boss: Boss, habits: Habit[], now: Date, rng: Rng): Character {
  if (!markSource(character, boss)) return character;
  const dayKey = dailyPeriodKey(now);
  if (markFor(character, dayKey) !== undefined) return character;
  const pool = markPool(habits, now);
  if (pool.length === 0) return character;
  const marks = [...(character.marks ?? []), { dayKey, habitId: pickRandom(pool, rng).id }].slice(-MARKS_KEPT);
  return { ...character, marks };
}

/**
 * What the mark does to `habitId`'s hit on `dayKey`: `dealt` multiplies the
 * damage (or heal) it deals, `taken` the hit its miss or give-in lands. Toll
 * doubles both; the bell doubles `dealt` and takes away Toll's downside.
 */
export function markFactors(character: Character, boss: Boss, habitId: string, dayKey: string): { dealt: number; taken: number } {
  if (markFor(character, dayKey) !== habitId) return { dealt: 1, taken: 1 };
  if (hasItemEffect(character, 'drowned-bell')) return { dealt: 2, taken: 1 };
  if (tollActive(boss)) return { dealt: 2, taken: 2 };
  return { dealt: 1, taken: 1 };
}

/** The character without marks once nothing marks any more (the Toll boss is gone, the bell is off). */
export function clearMarksIfUnsourced(character: Character, boss: Boss): Character {
  if (!character.marks || markSource(character, boss)) return character;
  const cleared = { ...character };
  delete cleared.marks;
  return cleared;
}

const BELL = ITEM_CATALOG.find((item) => item.id === 'drowned-bell')!;

export const toll: Signature = {
  id: 'toll',
  relic: 'drowned-bell',
  name: 'Toll',
  icon: 'toll',
  line: bossSkillEffectText('toll')!,
  dealt: (character, boss, habitId, dayKey) => markFactors(character, boss, habitId, dayKey).dealt,
  taken: (character, boss, habitId, dayKey) => markFactors(character, boss, habitId, dayKey).taken,
  refresh: ensureMark,
  clear: clearMarksIfUnsourced,
  // Today's marked habit, under Toll or the bell; none once every habit was checked.
  bossTiles: (character, boss, habits, dayKey) => {
    if (!markSource(character, boss)) return [];
    const id = markFor(character, dayKey);
    const habit = id ? habits.find((h) => h.id === id) : undefined;
    if (!habit) return [];
    const under = tollActive(boss);
    return [{ icon: 'toll', label: under ? 'Toll' : BELL.name, note: under ? bossSkillEffectText('toll') : BELL.effectText, value: habit.name }];
  },
};
