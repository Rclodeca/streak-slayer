import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useBossStore } from '../store/bossStore';
import { bossName, bossNumber, generateBoss, makePracticeDummy, PRACTICE_DUMMY_HEALTH } from './boss';
import { createCharacter } from './character';
import { completeHabit, missHabit, resolveBossDefeatIfDead } from './combat';
import { createRng } from './rng';
import type { Character, Habit } from './types';

const DAY_KEY = '2026-12-06';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'habit-id',
    name: 'Test Habit',
    period: 'daily',
    difficulty: 'medium',
    damageType: 'physical',
    isBad: false,
    streakCount: 0,
    lastCompletedPeriodKey: null,
    lastCheckedPeriodKey: null,
    ...overrides,
  };
}

function freshHero(): Character {
  return createCharacter(createRng(7));
}

describe('makePracticeDummy', () => {
  it('is a boss-1 power dummy with 50 HP that cannot hurt anyone', () => {
    const dummy = makePracticeDummy();
    expect(dummy).toMatchObject({
      index: 1,
      dummy: true,
      maxHealth: 50,
      health: 50,
      physicalAttack: 0,
      magicAttack: 0,
      armor: 0,
      magicResist: 0,
      lifestealPct: 0,
    });
    expect(PRACTICE_DUMMY_HEALTH).toBe(50);
    expect(dummy.skills).toBeUndefined();
  });

  it('is named Practice Dummy; other bosses keep their personality name', () => {
    expect(bossName(makePracticeDummy())).toBe('Practice Dummy');
    expect(bossName({ personality: 'tank' })).toBe('Colossus');
  });
});

describe('a check against the dummy', () => {
  for (const damageType of ['physical', 'magic', 'trueDamage', 'healing'] as const) {
    it(`kills it in one hit with a ${damageType} habit`, () => {
      const habit = makeHabit({ damageType });
      const result = completeHabit(freshHero(), habit, [habit], makePracticeDummy(), DAY_KEY, () => 0.99);
      expect(result.boss.health).toBe(0);
      expect(result.damageDealt).toBeGreaterThanOrEqual(PRACTICE_DUMMY_HEALTH);
    });
  }

  it('a missed habit deals nothing', () => {
    const hero = freshHero();
    const result = missHabit(hero, makeHabit(), makePracticeDummy(), DAY_KEY, () => 0.99);
    expect(result.character.currentHealth).toBe(hero.currentHealth);
  });
});

describe('slaying the dummy', () => {
  it('levels a level-1 hero to exactly 2, pays no gold or items, and brings boss #1', () => {
    const hero = { ...freshHero(), exp: 7 };
    const slain = { ...makePracticeDummy(), health: 0 };
    const result = resolveBossDefeatIfDead(hero, slain, createRng(3), DAY_KEY);
    expect(result.defeated).toBe(true);
    expect(result.character.level).toBe(2);
    expect(result.character.exp).toBe(0);
    expect(result.levelsGained).toBe(1);
    expect(result.goldReward).toBe(0);
    expect(result.itemsDropped).toEqual([]);
    expect(result.character.gold ?? 0).toBe(hero.gold ?? 0);
    expect(result.boss.dummy).toBeUndefined();
    expect(result.boss.index).toBe(1);
    expect(bossNumber(result.boss)).toBe(1);
  });

  it('leaves a living dummy standing', () => {
    const result = resolveBossDefeatIfDead(freshHero(), makePracticeDummy(), createRng(3), DAY_KEY);
    expect(result.defeated).toBe(false);
    expect(result.boss.dummy).toBe(true);
  });
});

describe('bossStore.initFromSave', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('starts a fresh save on the dummy', () => {
    const store = useBossStore();
    store.initFromSave(null);
    expect(store.boss.dummy).toBe(true);
  });

  it('keeps a saved boss', () => {
    const store = useBossStore();
    const saved = generateBoss(4, createRng(2));
    store.initFromSave(saved);
    expect(store.boss).toEqual(saved);
  });
});
