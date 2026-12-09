// The dungeon signatures' registry: every hook asks each signature in turn, so
// a new dungeon is one entry in dungeons.ts and one file here. A signature acts
// only while it is active (its slot has fired, or its relic is worn), and each
// checks that itself. Docs: docs/superpowers/specs/2026-12-08-venom-hollow-design.md.

import type { Rng } from '../rng';
import type { Boss, Character, Habit } from '../types';
import { toll } from './toll';
import { venom } from './venom';
import { signatureFired } from './types';
import type { SettleInput, SettleResult, Signature, SignatureId, SignatureTile } from './types';

export type { SettleEvent, SettleInput, SettleResult, Signature, SignatureId, SignatureTile } from './types';
export { signatureFired };

export const SIGNATURES: readonly Signature[] = [toll, venom];

export function signatureById(id: SignatureId): Signature {
  const found = SIGNATURES.find((s) => s.id === id);
  if (!found) throw new Error(`Unknown signature: ${id}`);
  return found;
}

/** Whether the boss skill `skill` is a dungeon signature (named, drawn and worded by the registry). */
export function isSignatureSkill(skill: string): skill is SignatureId {
  return SIGNATURES.some((s) => s.id === skill);
}

/** A blow's factor on the boss, the product over every signature (1 when none applies). */
export function dealtFactor(character: Character, boss: Boss, habitId: string, dayKey: string): number {
  return SIGNATURES.reduce((n, s) => n * (s.dealt?.(character, boss, habitId, dayKey) ?? 1), 1);
}

/** A hit's factor on the hero, the product over every signature. */
export function takenFactor(character: Character, boss: Boss, habitId: string, dayKey: string): number {
  return SIGNATURES.reduce((n, s) => n * (s.taken?.(character, boss, habitId, dayKey) ?? 1), 1);
}

export function afterHeroHit(character: Character, boss: Boss, hitDayKey: string, damage: number): Character {
  return SIGNATURES.reduce((c, s) => s.afterHit?.(c, boss, hitDayKey, damage) ?? c, character);
}

/** The signatures that changed a blow's factor on the boss (for the log's notes). */
export function dealtNotes(character: Character, boss: Boss, habitId: string, dayKey: string): SignatureId[] {
  return SIGNATURES.filter((s) => (s.dealt?.(character, boss, habitId, dayKey) ?? 1) !== 1).map((s) => s.id);
}

/** The signatures that changed a hit's factor on the hero. */
export function takenNotes(character: Character, boss: Boss, habitId: string, dayKey: string): SignatureId[] {
  return SIGNATURES.filter((s) => (s.taken?.(character, boss, habitId, dayKey) ?? 1) !== 1).map((s) => s.id);
}

/** The signatures a hit just took hold of the hero with (Venom's poison). */
export function heroHitNotes(character: Character, boss: Boss, hitDayKey: string, damage: number): SignatureId[] {
  return SIGNATURES.filter((s) => s.afterHit && s.afterHit(character, boss, hitDayKey, damage) !== character).map((s) => s.id);
}

/** Every signature's refresh, then a clear of whatever nothing sources any more. */
export function refreshSignatures(character: Character, boss: Boss, habits: Habit[], now: Date, rng: Rng): Character {
  const refreshed = SIGNATURES.reduce((c, s) => s.refresh?.(c, boss, habits, now, rng) ?? c, character);
  return clearSignatures(refreshed, boss);
}

export function clearSignatures(character: Character, boss: Boss): Character {
  return SIGNATURES.reduce((c, s) => s.clear?.(c, boss) ?? c, character);
}

/** Runs each settle in order, threading character and boss; keeps the first fired skill. */
export function settleSignatures(input: SettleInput): SettleResult {
  let { character, boss } = input;
  const events: SettleResult['events'] = [];
  let fired: SettleResult['fired'];
  for (const s of SIGNATURES) {
    if (!s.settle) continue;
    const out = s.settle({ ...input, character, boss });
    character = out.character;
    boss = out.boss;
    events.push(...out.events);
    fired ??= out.fired;
  }
  return { character, boss, events, ...(fired && { fired }) };
}

export function signatureBossTiles(character: Character, boss: Boss, habits: Habit[], dayKey: string): SignatureTile[] {
  return SIGNATURES.flatMap((s) => s.bossTiles?.(character, boss, habits, dayKey) ?? []);
}

export function signatureHeroTiles(character: Character, boss: Boss): SignatureTile[] {
  return SIGNATURES.flatMap((s) => s.heroTiles?.(character, boss) ?? []);
}
