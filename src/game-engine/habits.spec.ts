import { describe, expect, it } from 'vitest';
import {
  applyHabitEdits,
  checkPaysExp,
  checksOn,
  createHabit,
  crowdingFactor,
  dailyCheckFactor,
  difficultyFactor,
  healingAllowed,
  healingRequired,
  isDueOn,
  migrateHabitDamageType,
  nextDueDay,
  normalizeDays,
  removalLocked,
  rerollAllDamageTypes,
  preferredRequired,
  rerollDamageType,
  setupEditable,
} from './habits';
import { createRng } from './rng';
import type { Character, Habit } from './types';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'habit-id',
    name: 'Test Habit',
    period: 'daily',
    difficulty: 'easy',
    damageType: 'physical',
    isBad: false,
    streakCount: 0,
    lastCompletedPeriodKey: null,
    lastCheckedPeriodKey: null,
    ...overrides,
  };
}

describe('createHabit', () => {
  it('initializes streak and period-key fields', () => {
    const rng = createRng(1);
    const habit = createHabit('Drink water', 'daily', 'easy', false, rng);
    expect(habit.name).toBe('Drink water');
    expect(habit.period).toBe('daily');
    expect(habit.difficulty).toBe('easy');
    expect(habit.isBad).toBe(false);
    expect(habit.streakCount).toBe(0);
    expect(habit.rank).toBe(0);
    expect(habit.lastCompletedPeriodKey).toBeNull();
    expect(habit.lastCheckedPeriodKey).toBeNull();
  });

  it('sets isBad from the given flag', () => {
    const rng = createRng(1);
    const habit = createHabit('Skip dessert', 'daily', 'easy', true, rng);
    expect(habit.isBad).toBe(true);
  });

  it('generates a unique id per habit', () => {
    const rng = createRng(2);
    const a = createHabit('A', 'daily', 'easy', false, rng);
    const b = createHabit('B', 'daily', 'easy', false, rng);
    expect(a.id).not.toBe(b.id);
    expect(typeof a.id).toBe('string');
    expect(a.id.length).toBeGreaterThan(0);
  });

  it('picks damageType roughly 38/38/12/12 physical/magic/healing/trueDamage over many runs, never expGain', () => {
    const rng = createRng(123);
    const counts: Record<string, number> = { physical: 0, magic: 0, healing: 0, trueDamage: 0 };
    const iterations = 2000;
    for (let i = 0; i < iterations; i++) {
      const habit = createHabit('H', 'daily', 'easy', false, rng);
      counts[habit.damageType] += 1;
    }
    expect(counts.physical / iterations).toBeCloseTo(0.38, 1);
    expect(counts.magic / iterations).toBeCloseTo(0.38, 1);
    expect(counts.healing / iterations).toBeCloseTo(0.12, 1);
    expect(counts.trueDamage / iterations).toBeCloseTo(0.12, 1);
    expect(Object.keys(counts)).not.toContain('expGain');
  });

  it('rolls true damage two and a half times as often for a ranger, 29/29/12/30', () => {
    const rng = createRng(123);
    const counts: Record<string, number> = { physical: 0, magic: 0, healing: 0, trueDamage: 0 };
    const iterations = 4000;
    for (let i = 0; i < iterations; i++) {
      const habit = createHabit('H', 'daily', 'easy', false, rng, undefined, false, false, 'ranger');
      counts[habit.damageType] += 1;
    }
    expect(counts.physical / iterations).toBeCloseTo(0.29, 1);
    expect(counts.magic / iterations).toBeCloseTo(0.29, 1);
    expect(counts.healing / iterations).toBeCloseTo(0.12, 1);
    expect(counts.trueDamage / iterations).toBeGreaterThan(0.27);
    expect(counts.trueDamage / iterations).toBeLessThan(0.33);
  });

  it('never picks healing for a first habit, and splits physical, magic and true damage by their odds', () => {
    const rng = createRng(123);
    const counts: Record<string, number> = { physical: 0, magic: 0, healing: 0, trueDamage: 0 };
    const iterations = 2000;
    for (let i = 0; i < iterations; i++) {
      const habit = createHabit('H', 'daily', 'easy', false, rng, undefined, true);
      counts[habit.damageType] += 1;
    }
    expect(counts.healing).toBe(0);
    expect(counts.physical / iterations).toBeCloseTo(0.43, 1);
    expect(counts.magic / iterations).toBeCloseTo(0.43, 1);
    expect(counts.trueDamage / iterations).toBeCloseTo(0.14, 1);
  });
});

describe('rerollDamageType', () => {
  it('returns a copy with a freshly rolled damageType, leaving other fields intact', () => {
    const rng = createRng(3);
    const original = makeHabit({ damageType: 'physical' });
    const rerolled = rerollDamageType(original, rng);
    expect(rerolled).not.toBe(original);
    expect(rerolled.id).toBe(original.id);
    expect(rerolled.name).toBe(original.name);
    expect(rerolled.streakCount).toBe(original.streakCount);
    expect(['physical', 'magic', 'healing', 'trueDamage']).toContain(rerolled.damageType);
  });

  it('with excludeCurrent, never returns the current damage type', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rerolled = rerollDamageType(makeHabit({ damageType: 'physical' }), createRng(seed), true);
      expect(rerolled.damageType).not.toBe('physical');
    }
  });

  it('rerolls at a ranger\'s odds, alone and across a whole loadout', () => {
    let alone = 0;
    for (let seed = 0; seed < 2000; seed++) {
      if (rerollDamageType(makeHabit(), createRng(seed), false, false, 'ranger').damageType === 'trueDamage') alone++;
    }
    const loadout = Array.from({ length: 2000 }, (_, i) => makeHabit({ id: `h${i}` }));
    const all = rerollAllDamageTypes(loadout, createRng(7), 'ranger').filter((h) => h.damageType === 'trueDamage').length;
    expect(alone / 2000).toBeGreaterThan(0.13);
    expect(all / 2000).toBeGreaterThan(0.13);
  });

  it('does not mutate the original habit', () => {
    const rng = createRng(4);
    const original = makeHabit({ damageType: 'healing' });
    rerollDamageType(original, rng);
    expect(original.damageType).toBe('healing');
  });
});

describe('per-skill base damage', () => {
  it('weights difficulty around medium', () => {
    expect(difficultyFactor('easy')).toBeCloseTo(2 / 3);
    expect(difficultyFactor('medium')).toBe(1);
    expect(difficultyFactor('hard')).toBeCloseTo(4 / 3);
  });
  it('never crowds a non-healing skill, however many there are', () => {
    const habits = Array.from({ length: 40 }, (_, i) => makeHabit({ id: `h${i}` }));
    expect(habits.every((h) => crowdingFactor(h, habits) === 1)).toBe(true);
  });
  it('heals past the second healing skill (daily or weekly) at half power', () => {
    const habits = [
      makeHabit({ id: 'a', damageType: 'healing', period: 'weekly' }),
      makeHabit({ id: 'b' }),
      makeHabit({ id: 'c', damageType: 'healing' }),
      makeHabit({ id: 'd', damageType: 'healing' }),
      makeHabit({ id: 'e', damageType: 'healing', period: 'weekly' }),
    ];
    expect(habits.map((h) => crowdingFactor(h, habits))).toEqual([1, 1, 1, 0.5, 0.5]);
    expect(crowdingFactor(makeHabit({ id: 'new', damageType: 'healing' }), habits.slice(0, 3))).toBe(0.5);
    expect(crowdingFactor(habits[3], habits.filter((h) => h.id !== 'a'))).toBe(1);
  });
});

describe('daily check ceiling', () => {
  it('hits in full for the first 15 uses, fades through the 30th, then hits for 0', () => {
    expect([1, 15].map(dailyCheckFactor)).toEqual([1, 1]);
    expect(dailyCheckFactor(16)).toBeCloseTo(15 / 16);
    expect(dailyCheckFactor(30)).toBeCloseTo(1 / 16);
    expect([31, 100].map(dailyCheckFactor)).toEqual([0, 0]);
  });
  it('pays EXP through the 30th use only', () => {
    expect(checkPaysExp(30)).toBe(true);
    expect(checkPaysExp(31)).toBe(false);
  });
  it("counts only today's uses", () => {
    const character = { checksToday: { dayKey: '2099-01-01', count: 7 } } as Character;
    expect(checksOn(character, '2099-01-01')).toBe(7);
    expect(checksOn(character, '2099-01-02')).toBe(0);
    expect(checksOn({} as Character, '2099-01-01')).toBe(0);
  });
});

describe('removed expGain damage type', () => {
  it('rerollDamageType never produces expGain, with or without excludeCurrent', () => {
    for (let seed = 0; seed < 500; seed++) {
      const habit = makeHabit({ damageType: 'physical' });
      expect(rerollDamageType(habit, createRng(seed)).damageType).not.toBe('expGain');
      expect(rerollDamageType(habit, createRng(seed), true).damageType).not.toBe('expGain');
    }
  });

  it('migrateHabitDamageType re-rolls a saved expGain habit to a remaining type and keeps everything else', () => {
    const legacy = makeHabit({ damageType: 'expGain' as never, streakCount: 7 });
    const migrated = migrateHabitDamageType(legacy, createRng(1));
    expect(['physical', 'magic', 'healing', 'trueDamage']).toContain(migrated.damageType);
    expect(migrated.id).toBe(legacy.id);
    expect(migrated.streakCount).toBe(7);
  });

  it('migrateHabitDamageType returns a habit with a valid type untouched (same object)', () => {
    const habit = makeHabit({ damageType: 'magic' });
    expect(migrateHabitDamageType(habit, createRng(1))).toBe(habit);
  });
});

describe('set days', () => {
  it('normalizeDays sorts, dedupes, and turns all seven or none into undefined', () => {
    expect(normalizeDays([5, 0, 2, 2])).toEqual([0, 2, 5]);
    expect(normalizeDays([0, 1, 2, 3, 4, 5, 6])).toBeUndefined();
    expect(normalizeDays([])).toBeUndefined();
    expect(normalizeDays(undefined)).toBeUndefined();
  });

  it('isDueOn follows the Pacific business day', () => {
    const monOnly = makeHabit({ days: [0] });
    expect(isDueOn(monOnly, new Date(Date.UTC(2024, 0, 16, 10, 59)))).toBe(true); // Tue 02:59 PST is still Monday
    expect(isDueOn(monOnly, new Date(Date.UTC(2024, 0, 16, 11, 0)))).toBe(false);
  });

  it('isDueOn is always true for a plain daily and for a weekly, even with stray days', () => {
    const tue = new Date(Date.UTC(2024, 0, 16, 20));
    expect(isDueOn(makeHabit(), tue)).toBe(true);
    expect(isDueOn(makeHabit({ period: 'weekly', days: [0] }), tue)).toBe(true);
  });

  it('nextDueDay wraps around the week', () => {
    expect(nextDueDay([0, 2, 5], 1)).toBe(2);
    expect(nextDueDay([0, 2, 5], 5)).toBe(0);
    expect(nextDueDay([3], 3)).toBe(3);
  });

  it('createHabit keeps normalized days on a daily only', () => {
    expect(createHabit('Gym', 'daily', 'hard', false, createRng(1), [5, 0, 2]).days).toEqual([0, 2, 5]);
    expect('days' in createHabit('Read', 'daily', 'easy', false, createRng(1), [0, 1, 2, 3, 4, 5, 6])).toBe(false);
    expect('days' in createHabit('Hike', 'weekly', 'hard', false, createRng(1), [0])).toBe(false);
  });
});

describe('heal-skill cap', () => {
  const heals = (n: number) => Array.from({ length: n }, (_, i) => makeHabit({ id: `heal${i}`, damageType: 'healing' }));
  const others = (n: number) => Array.from({ length: n }, (_, i) => makeHabit({ id: `phys${i}`, damageType: 'physical' }));

  it('allows healing while fewer than a quarter of skills (rounded up) heal', () => {
    expect(healingAllowed(others(3), 4)).toBe(true);
    expect(healingAllowed([...heals(1), ...others(2)], 4)).toBe(false);
    expect(healingAllowed([...heals(1), ...others(3)], 5)).toBe(true);
    expect(healingAllowed([...heals(3), ...others(8)], 12)).toBe(false);
    expect(healingAllowed([...heals(3), ...others(9)], 13)).toBe(true);
  });

  it('never rolls healing when it is excluded', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(createHabit('H', 'daily', 'easy', false, createRng(seed), undefined, false, true).damageType).not.toBe('healing');
      expect(rerollDamageType(makeHabit(), createRng(seed), false, true).damageType).not.toBe('healing');
    }
  });

  it('rerolls a whole loadout with at most a quarter healing, keeping order, ranks and streaks', () => {
    const habits = Array.from({ length: 8 }, (_, i) => makeHabit({ id: `h${i}`, rank: i % 3, streakCount: i * 7 }));
    for (let seed = 1; seed <= 200; seed++) {
      const out = rerollAllDamageTypes(habits, createRng(seed));
      expect(out.filter((h) => h.damageType === 'healing').length).toBeLessThanOrEqual(2);
      expect(out.map((h) => [h.id, h.rank, h.streakCount])).toEqual(habits.map((h) => [h.id, h.rank, h.streakCount]));
    }
  });

  it('requires healing from the 4th skill on while none heals', () => {
    expect(healingRequired(others(2))).toBe(false);
    expect(healingRequired(others(3))).toBe(true);
    expect(healingRequired(others(7))).toBe(true);
    expect(healingRequired([...heals(1), ...others(5)])).toBe(false);
  });

  it('requires the hero\'s preferred type on the second skill unless the first already is one', () => {
    const first = (damageType: Habit['damageType']) => [makeHabit({ damageType })];
    expect(preferredRequired([], 'ranger')).toBeUndefined();
    expect(preferredRequired(first('physical'), 'ranger')).toBe('trueDamage');
    expect(preferredRequired(first('trueDamage'), 'ranger')).toBeUndefined();
    expect(preferredRequired(first('magic'), 'warrior')).toBe('physical');
    expect(preferredRequired(first('physical'), 'cleric')).toBe('magic');
    expect(preferredRequired(first('physical'), undefined)).toBeUndefined();
    expect(preferredRequired([...first('physical'), ...first('physical')], 'ranger')).toBeUndefined();
  });

  it('rerolls a loadout so one of the first two skills is the hero\'s preferred type', () => {
    const habits = Array.from({ length: 6 }, (_, i) => makeHabit({ id: `h${i}` }));
    for (let seed = 1; seed <= 200; seed++) {
      const out = rerollAllDamageTypes(habits, createRng(seed), 'ranger');
      expect(out.slice(0, 2).some((h) => h.damageType === 'trueDamage')).toBe(true);
    }
  });

  it('forces healing when asked', () => {
    for (let seed = 1; seed <= 50; seed++) {
      expect(createHabit('H', 'daily', 'easy', false, createRng(seed), undefined, false, false, undefined, true).damageType).toBe('healing');
      expect(rerollDamageType(makeHabit(), createRng(seed), true, false, undefined, true).damageType).toBe('healing');
    }
  });

  it('rerolls a loadout of 4 or more with at least one healing skill', () => {
    for (const n of [4, 8]) {
      const habits = Array.from({ length: n }, (_, i) => makeHabit({ id: `h${i}` }));
      for (let seed = 1; seed <= 200; seed++) {
        expect(rerollAllDamageTypes(habits, createRng(seed)).some((h) => h.damageType === 'healing')).toBe(true);
      }
    }
  });
});

describe('removalLocked', () => {
  it('locks a skill only on the day it was added', () => {
    expect(removalLocked(makeHabit({ createdDayKey: '2026-10-26' }), '2026-10-26')).toBe(true);
    expect(removalLocked(makeHabit({ createdDayKey: '2026-10-25' }), '2026-10-26')).toBe(false);
    expect(removalLocked(makeHabit(), '2026-10-26')).toBe(false);
  });
});

describe('setupEditable', () => {
  const fresh = { createdDayKey: '2026-10-26', lastCompletedPeriodKey: null };

  it('opens only on the day a skill was added, before its first check or a freeze', () => {
    expect(setupEditable(makeHabit(fresh), '2026-10-26')).toBe(true);
    expect(setupEditable(makeHabit(fresh), '2026-10-27')).toBe(false);
    expect(setupEditable(makeHabit({ ...fresh, lastCompletedPeriodKey: '2026-10-26' }), '2026-10-26')).toBe(false);
    expect(setupEditable(makeHabit({ ...fresh, frozenDayKeys: ['2026-10-27'] }), '2026-10-26')).toBe(false);
    expect(setupEditable(makeHabit({ lastCompletedPeriodKey: null }), '2026-10-26')).toBe(false);
  });
});

describe('applyHabitEdits', () => {
  // Monday 26 Oct 2026, local noon.
  const now = new Date(2026, 9, 26, 12);
  const fresh = { createdDayKey: '2026-10-26', lastCompletedPeriodKey: null, lastCheckedPeriodKey: '2026-W44' };

  it('renames any skill, trimmed; a blank name keeps the old one', () => {
    const old = makeHabit({ name: 'Raed', createdDayKey: '2026-01-01', streakCount: 40 });
    expect(applyHabitEdits(old, { name: '  Read  ', period: 'daily', difficulty: 'easy' }, now).name).toBe('Read');
    expect(applyHabitEdits(old, { name: '   ', period: 'daily', difficulty: 'easy' }, now).name).toBe('Raed');
  });

  it("sets a daily's days any time, and all seven makes it a plain daily", () => {
    const old = makeHabit({ createdDayKey: '2026-01-01' });
    expect(applyHabitEdits(old, { name: 'x', period: 'daily', difficulty: 'easy', days: [4, 0] }, now).days).toEqual([0, 4]);
    expect(applyHabitEdits(old, { name: 'x', period: 'daily', difficulty: 'easy', days: [0, 1, 2, 3, 4, 5, 6] }, now)).not.toHaveProperty('days');
  });

  it('keeps the period and difficulty of a skill past its first day', () => {
    const old = makeHabit({ createdDayKey: '2026-01-01', period: 'daily', difficulty: 'easy' });
    const edited = applyHabitEdits(old, { name: 'x', period: 'weekly', difficulty: 'hard' }, now);
    expect(edited.period).toBe('daily');
    expect(edited.difficulty).toBe('easy');
  });

  it('a fresh weekly becomes a daily stamped for today, its Ult dropped, damage type kept', () => {
    const weekly = makeHabit({ ...fresh, period: 'weekly', damageType: 'magic', isUlt: true });
    const edited = applyHabitEdits(weekly, { name: 'x', period: 'daily', difficulty: 'hard', days: [0, 2] }, now);
    expect(edited.period).toBe('daily');
    expect(edited.difficulty).toBe('hard');
    expect(edited.days).toEqual([0, 2]);
    expect(edited.lastCheckedPeriodKey).toBe('2026-10-26');
    expect(edited.isUlt).toBe(false);
    expect(edited.damageType).toBe('magic');
  });

  it('a fresh daily becomes a weekly with no days, its Special dropped', () => {
    const daily = makeHabit({ ...fresh, lastCheckedPeriodKey: '2026-10-26', days: [0, 2], isSpecial: true });
    const edited = applyHabitEdits(daily, { name: 'x', period: 'weekly', difficulty: 'easy', days: [0, 2] }, now);
    expect(edited.period).toBe('weekly');
    expect(edited).not.toHaveProperty('days');
    expect(edited.lastCheckedPeriodKey).toBe('2026-W44');
    expect(edited.isSpecial).toBe(false);
  });
});
