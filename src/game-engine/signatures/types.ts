// What a dungeon signature is: one plug-in module per signature, answering a
// fixed set of questions, so combat, the rollover and the screens ask the
// registry (index.ts) and never name one. Its own file so the signatures can
// import these without a cycle through the registry.

import type { StatIconName } from '../../components/ui/statIcons';
import type { FiredBossSkill } from '../bossSkills';
import type { ItemEffectId } from '../items';
import type { Rng } from '../rng';
import type { Boss, Character, Habit } from '../types';

export type SignatureId = 'toll' | 'venom';

/** One card on the boss's or the hero's details (a status row with a value and a note). */
export interface SignatureTile {
  icon: StatIconName;
  label: string;
  value: string;
  note?: string;
}

export interface SettleInput {
  character: Character;
  boss: Boss;
  habits: Habit[];
  /** The day that just ended. */
  endedDayKey: string;
  /** Whether it was a perfect day (perfectDay.ts). */
  perfect: boolean;
  rng: Rng;
}

export interface SettleEvent {
  kind: 'poison-tick';
  who: 'hero' | 'boss';
  amount: number;
}

export interface SettleResult {
  character: Character;
  boss: Boss;
  events: SettleEvent[];
  fired?: FiredBossSkill;
}

export interface Signature {
  id: SignatureId;
  /** The item effect of this signature's relic (its downside is cancelled while it's worn). */
  relic: ItemEffectId;
  /** Popup and log name, e.g. 'Toll'. */
  name: string;
  icon: StatIconName;
  /** The popup and log effect text. */
  line: string;
  /** A blow's factor on `habitId`'s hit on the boss; 1 when unaffected. */
  dealt?(character: Character, boss: Boss, habitId: string, dayKey: string): number;
  /** A hit's factor on `habitId`'s miss or give-in; 1 when unaffected. */
  taken?(character: Character, boss: Boss, habitId: string, dayKey: string): number;
  /** After a hit landed on the hero, on the day it belongs to. */
  afterHit?(character: Character, boss: Boss, hitDayKey: string, damage: number): Character;
  /** Sets up today's state; the same object back when nothing changed. */
  refresh?(character: Character, boss: Boss, habits: Habit[], now: Date, rng: Rng): Character;
  /** Drops state nothing sources any more; the same object back when nothing changed. */
  clear?(character: Character, boss: Boss): Character;
  /** The day's end, once the day's misses have landed. */
  settle?(input: SettleInput): SettleResult;
  bossTiles?(character: Character, boss: Boss, habits: Habit[], dayKey: string): SignatureTile[];
  heroTiles?(character: Character, boss: Boss): SignatureTile[];
}

/** Whether this boss's slot for `id` has fired and not failed to Coin of Fate. */
export function signatureFired(boss: Boss, id: SignatureId): boolean {
  return (boss.skills ?? []).some((slot) => slot.skill === id && slot.fired && !slot.failed);
}
