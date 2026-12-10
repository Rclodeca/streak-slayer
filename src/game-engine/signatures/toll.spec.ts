import { describe, expect, it } from 'vitest';
import { generateBoss } from '../boss';
import { createCharacter } from '../character';
import { DUNGEON_RELIC_IDS } from '../dungeons';
import { resolveBreakpoints } from '../bossSkills';
import { clearMarksIfUnsourced, ensureMark, markFactors, markFor, markPool, tollActive } from './toll';
import { availableRelics } from '../items';
import { createRng } from '../rng';
import { dailyPeriodKey, periodKeyFor } from '../time';
import type { Boss, Character, Habit } from '../types';

const now = new Date('2026-12-07T20:00:00Z'); // a Monday, noon Pacific
const today = dailyPeriodKey(now);

function habit(id: string, over: Partial<Habit> = {}): Habit {
  return { id, name: id, period: 'daily', difficulty: 'medium', damageType: 'physical', isBad: false, streakCount: 0, lastCompletedPeriodKey: null, lastCheckedPeriodKey: null, ...over };
}

const road = (): Boss => generateBoss(30, createRng(1));
const tollBoss = (): Boss => ({ ...road(), skills: [{ at: 0.75, skill: 'toll', spent: true, fired: true }] });
const hero = (over: Partial<Character> = {}): Character => ({ ...createCharacter(createRng(2)), ...over });
const belled = (over: Partial<Character> = {}): Character => hero({ ownedItemIds: ['drowned-bell'], equippedItemIds: ['drowned-bell'], ...over });

describe('the Toll mark', () => {
  it('the pool is due dailies and bad habits not checked today', () => {
    const habits = [
      habit('due'),
      habit('done', { lastCompletedPeriodKey: today }),
      habit('rest', { days: [2] }), // Wednesday only
      habit('bad', { isBad: true }),
      habit('weekly', { period: 'weekly' }),
    ];
    expect(markPool(habits, now).map((h) => h.id)).toEqual(['due', 'bad']);
  });

  it('weeklies join only with no dailies, and not one already done this week', () => {
    const habits = [habit('w1', { period: 'weekly', lastCompletedPeriodKey: periodKeyFor('weekly', now) }), habit('w2', { period: 'weekly' })];
    expect(markPool(habits, now).map((h) => h.id)).toEqual(['w2']);
  });

  it('ensureMark picks once a day only while a source is on', () => {
    const habits = [habit('a'), habit('b'), habit('c')];
    const plain = hero();
    expect(ensureMark(plain, road(), habits, now, createRng(3))).toBe(plain);

    const marked = ensureMark(plain, tollBoss(), habits, now, createRng(3));
    expect(marked.marks).toHaveLength(1);
    expect(marked.marks![0].dayKey).toBe(today);
    expect(['a', 'b', 'c']).toContain(marked.marks![0].habitId);
    expect(ensureMark(marked, tollBoss(), habits, now, createRng(4))).toBe(marked);
  });

  it('ensureMark waits for the next day when every habit is checked', () => {
    const habits = [habit('a', { lastCompletedPeriodKey: today })];
    const plain = hero();
    expect(ensureMark(plain, tollBoss(), habits, now, createRng(3))).toBe(plain);
  });

  it('ensureMark keeps the 8 newest marks', () => {
    const old = Array.from({ length: 8 }, (_, i) => ({ dayKey: `2026-11-${String(20 + i).padStart(2, '0')}`, habitId: 'a' }));
    const marked = ensureMark(hero({ marks: old }), tollBoss(), [habit('a')], now, createRng(3));
    expect(marked.marks).toHaveLength(8);
    expect(marked.marks!.at(-1)!.dayKey).toBe(today);
    expect(marked.marks![0].dayKey).toBe('2026-11-21');
  });

  it('markFor reads the resolved day', () => {
    const c = hero({ marks: [{ dayKey: '2026-12-06', habitId: 'a' }, { dayKey: '2026-12-07', habitId: 'b' }] });
    expect(markFor(c, '2026-12-06')).toBe('a');
    expect(markFor(c, '2026-12-07')).toBe('b');
    expect(markFor(c, '2026-12-05')).toBeUndefined();
  });

  it('marked: Toll doubles both ways; the bell removes the downside', () => {
    const marks = [{ dayKey: today, habitId: 'a' }];
    expect(markFactors(hero({ marks }), tollBoss(), 'a', today)).toEqual({ dealt: 2, taken: 2 });
    expect(markFactors(belled({ marks }), tollBoss(), 'a', today)).toEqual({ dealt: 2, taken: 1 });
    expect(markFactors(belled({ marks }), road(), 'a', today)).toEqual({ dealt: 2, taken: 1 });
    expect(markFactors(hero({ marks }), tollBoss(), 'b', today)).toEqual({ dealt: 1, taken: 1 });
  });

  it('marks clear when the Toll boss dies and no relic is worn', () => {
    const marks = [{ dayKey: today, habitId: 'a' }];
    expect(clearMarksIfUnsourced(hero({ marks }), road()).marks).toBeUndefined();
    expect(clearMarksIfUnsourced(belled({ marks }), road()).marks).toEqual(marks);
    expect(clearMarksIfUnsourced(hero({ marks }), tollBoss()).marks).toEqual(marks);
  });

  it("the Wraith's Knell never stocks in the weekly shop", () => {
    expect(DUNGEON_RELIC_IDS).toContain('drowned-bell');
    expect(availableRelics(hero()).map((i) => i.id)).not.toContain('drowned-bell');
  });

  it("a Toll that Coin of Fate makes fail doesn't mark", () => {
    const boss = { ...road(), skills: [{ at: 0.75 as const, skill: 'toll' as const }] };
    const coin = hero({ ownedItemIds: ['scales-of-fate'], equippedItemIds: ['scales-of-fate'] });
    const hit = { ...boss, health: boss.maxHealth * 0.7 };
    const result = resolveBreakpoints(boss.maxHealth, hit, coin, today, () => 0); // 0 < the fail chance: it fails
    expect(result.fired?.outcome).toBe('failed');
    expect(tollActive(result.boss)).toBe(false);
    expect(markFactors({ ...coin, marks: [{ dayKey: today, habitId: 'a' }] }, result.boss, 'a', today)).toEqual({ dealt: 1, taken: 1 });
  });

});
