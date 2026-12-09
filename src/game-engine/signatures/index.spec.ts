import { describe, expect, it } from 'vitest';
import { generateBoss } from '../boss';
import { createCharacter } from '../character';
import { DUNGEONS } from '../dungeons';
import { createRng } from '../rng';
import { dailyPeriodKey } from '../time';
import type { Boss, Character, Habit } from '../types';
import { clearSignatures, dealtFactor, dealtNotes, refreshSignatures, signatureBossTiles, signatureById, takenFactor, takenNotes } from './index';

const now = new Date('2026-12-07T20:00:00Z');
const today = dailyPeriodKey(now);
const road = (): Boss => generateBoss(30, createRng(1));
const tollBoss = (): Boss => ({ ...road(), skills: [{ at: 0.75, skill: 'toll', spent: true, fired: true }] });
const hero = (over: Partial<Character> = {}): Character => ({ ...createCharacter(createRng(2)), ...over });
const marked = { marks: [{ dayKey: today, habitId: 'a' }] };
const habit = (id: string): Habit => ({ id, name: id, period: 'daily', difficulty: 'medium', damageType: 'physical', isBad: false, streakCount: 0, lastCompletedPeriodKey: null, lastCheckedPeriodKey: null });

describe('the signature registry', () => {
  it("dealtFactor is the Toll mark's 2x on the marked habit, 1 elsewhere", () => {
    expect(dealtFactor(hero(marked), tollBoss(), 'a', today)).toBe(2);
    expect(dealtFactor(hero(marked), tollBoss(), 'b', today)).toBe(1);
    expect(dealtFactor(hero(), road(), 'a', today)).toBe(1);
  });

  it('dealtNotes and takenNotes name the signature only when it changed the factor (the bell drops the downside)', () => {
    expect(dealtNotes(hero(marked), tollBoss(), 'a', today)).toEqual(['toll']);
    expect(dealtNotes(hero(marked), tollBoss(), 'b', today)).toEqual([]);
    expect(takenNotes(hero(marked), tollBoss(), 'a', today)).toEqual(['toll']);
    const belled = hero({ ...marked, ownedItemIds: ['drowned-bell'], equippedItemIds: ['drowned-bell'] });
    expect(takenNotes(belled, tollBoss(), 'a', today)).toEqual([]);
  });

  it('takenFactor is 2 under Toll and 1 with the bell worn', () => {
    expect(takenFactor(hero(marked), tollBoss(), 'a', today)).toBe(2);
    const belled = hero({ ...marked, ownedItemIds: ['drowned-bell'], equippedItemIds: ['drowned-bell'] });
    expect(takenFactor(belled, tollBoss(), 'a', today)).toBe(1);
  });

  it('refreshSignatures and clearSignatures return the same character when nothing changes', () => {
    const plain = hero();
    expect(refreshSignatures(plain, road(), [habit('a')], now, createRng(3))).toBe(plain);
    expect(clearSignatures(plain, road())).toBe(plain);
  });

  it('refreshSignatures marks under Toll and clears once nothing sources it', () => {
    const picked = refreshSignatures(hero(), tollBoss(), [habit('a')], now, createRng(3));
    expect(picked.marks).toHaveLength(1);
    expect(refreshSignatures(picked, road(), [habit('a')], now, createRng(3)).marks).toBeUndefined();
  });

  it("every dungeon's signature is registered", () => {
    expect(DUNGEONS.every((d) => signatureById(d.signature))).toBe(true);
  });

  it("Toll's boss tile names today's marked habit", () => {
    const tiles = signatureBossTiles(hero(marked), tollBoss(), [habit('a')], today);
    expect(tiles).toMatchObject([{ icon: 'toll', label: 'Toll', value: 'a' }]);
  });
});
