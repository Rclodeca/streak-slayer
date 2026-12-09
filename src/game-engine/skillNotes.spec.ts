// A running boss skill that changes a blow or a hit is reported as a note, so the
// log can say so: Blind held a crit down, Sever stopped lifesteal, Wounds cut a
// heal, Sunder halved resist, Undying held the boss up. No note when nothing changed.

import { describe, expect, it } from 'vitest';
import { generateBoss } from './boss';
import { resolveBreakpoints } from './bossSkills';
import { createCharacter } from './character';
import { completeHabit, missHabit } from './combat';
import { createRng } from './rng';
import { dailyPeriodKey } from './time';
import type { Boss, Character, Habit } from './types';

const today = dailyPeriodKey(new Date('2026-12-07T20:00:00Z'));
const habit = (over: Partial<Habit> = {}): Habit => ({ id: 'h', name: 'h', period: 'daily', difficulty: 'medium', damageType: 'physical', isBad: false, streakCount: 0, lastCompletedPeriodKey: null, lastCheckedPeriodKey: null, ...over });
const boss = (): Boss => generateBoss(30, createRng(1));
const hero = (over: Partial<Character> = {}): Character => ({ ...createCharacter(createRng(2)), critChance: 0.5, ...over });
const effect = (type: 'blind' | 'sever' | 'sunder') => ({ type, appliedDayKey: today, durationDays: 2 }) as const;
const blow = (character: Character, h: Habit = habit(), rngValue = 0.1) => completeHabit(character, h, [h], boss(), today, () => rngValue);

describe('skill notes on a blow', () => {
  it('Blind notes a crit it held down, and only then', () => {
    expect(blow(hero({ statusEffects: [effect('blind')] })).skillNotes).toEqual(['blind']); // roll 0.1 < 50%: would have crit
    expect(blow(hero({ statusEffects: [effect('blind')] }), habit(), 0.9).skillNotes).toBeUndefined(); // no crit rolled anyway
    expect(blow(hero()).skillNotes).toBeUndefined(); // not blind: it crit
  });

  it('Sever notes lifesteal it stopped, only with a lifesteal item worn', () => {
    const fanged = { ownedItemIds: ['vampiric-fang'], equippedItemIds: ['vampiric-fang'] };
    expect(blow(hero({ ...fanged, statusEffects: [effect('sever')] }), habit(), 0.9).skillNotes).toEqual(['sever']);
    expect(blow(hero({ statusEffects: [effect('sever')] }), habit(), 0.9).skillNotes).toBeUndefined();
  });

  it('Wounds notes a lifesteal heal it cut', () => {
    const fanged = { ownedItemIds: ['vampiric-fang'], equippedItemIds: ['vampiric-fang'], currentHealth: 1 };
    const wounds = { type: 'wounds', appliedDayKey: today, durationDays: 2, effectRate: 0.5 } as const;
    expect(blow(hero({ ...fanged, statusEffects: [wounds] }), habit(), 0.9).skillNotes).toEqual(['wounds']);
  });

  it('Wounds notes a heal skill it cut', () => {
    const wounds = { type: 'wounds', appliedDayKey: today, durationDays: 2, effectRate: 0.5 } as const;
    expect(blow(hero({ currentHealth: 1, statusEffects: [wounds] }), habit({ damageType: 'healing' }), 0.9).skillNotes).toEqual(['wounds']);
  });

  it('Undying notes the hold when a blow would have taken the boss under its floor', () => {
    const b = { ...boss(), undyingDayKey: today, health: 1 };
    const held = resolveBreakpoints(b.maxHealth, { ...b, health: 0 }, hero(), today, () => 0.5);
    expect(held.undyingHeld).toBe(true);
    const fine = { ...boss(), undyingDayKey: today };
    expect(resolveBreakpoints(fine.maxHealth, fine, hero(), today, () => 0.5).undyingHeld).toBeUndefined();
  });
});

describe('skill notes on a hit', () => {
  const armoured = { ownedItemIds: ['runed-warblade'], equippedItemIds: ['runed-warblade'] };
  const strike = (character: Character) => missHabit(character, habit(), { ...boss(), physicalShare: 1 }, today, () => 0.9);

  it('Sunder notes the resist it halved, only when the hero has resist', () => {
    expect(strike(hero({ ...armoured, statusEffects: [effect('sunder')] })).skillNotes).toEqual(['sunder']);
    expect(strike(hero({ statusEffects: [effect('sunder')] })).skillNotes).toBeUndefined();
    expect(strike(hero(armoured)).skillNotes).toBeUndefined();
  });
});
