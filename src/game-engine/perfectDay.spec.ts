import { describe, expect, it } from 'vitest';
import { isPerfectDay } from './perfectDay';
import { dailyPeriodKey, dayOfWeekIndex, periodKeyFor, weekDayKeys } from './time';
import type { Character, Habit } from './types';

const WEDNESDAY = new Date('2026-11-11T20:00:00Z');
const SUNDAY = new Date('2026-11-15T20:00:00Z');
const wedKey = dailyPeriodKey(WEDNESDAY);
const sunKey = dailyPeriodKey(SUNDAY);

const hero = (overrides: Partial<Character> = {}): Character => ({
  level: 5,
  exp: 0,
  starterStats: { physicalDamage: 10, magicDamage: 10, healing: 6, health: 50, trueDamage: 6 },
  currentHealth: 50,
  ownedItemIds: [],
  equippedItemIds: [],
  critChance: 0.01,
  ...overrides,
});

const habit = (overrides: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  name: 'Habit',
  period: 'daily',
  difficulty: 'easy',
  damageType: 'physical',
  isBad: false,
  streakCount: 0,
  lastCompletedPeriodKey: null,
  lastCheckedPeriodKey: null,
  ...overrides,
});

describe('isPerfectDay', () => {
  it('a day with every due daily done and no bad habit checked is perfect', () => {
    const habits = [habit({ id: 'a', lastCompletedPeriodKey: wedKey }), habit({ id: 'b', lastCompletedPeriodKey: wedKey })];
    expect(isPerfectDay(habits, hero(), WEDNESDAY)).toBe(true);
  });

  it('one missed good daily breaks it', () => {
    const habits = [habit({ id: 'a', lastCompletedPeriodKey: wedKey }), habit({ id: 'b' })];
    expect(isPerfectDay(habits, hero(), WEDNESDAY)).toBe(false);
  });

  it('a checked bad habit breaks it', () => {
    const habits = [habit({ lastCompletedPeriodKey: wedKey })];
    expect(isPerfectDay(habits, hero({ lastBadCheckDayKey: wedKey }), WEDNESDAY)).toBe(false);
  });

  it('bad habits alone count: resisting them all is perfect', () => {
    expect(isPerfectDay([habit({ isBad: true })], hero(), WEDNESDAY)).toBe(true);
    expect(isPerfectDay([habit({ isBad: true })], hero({ lastBadCheckDayKey: wedKey }), WEDNESDAY)).toBe(false);
  });

  it("a weekly counts only on its week's last day", () => {
    const weekly = habit({ period: 'weekly' });
    // Nothing is due on a Wednesday but the weekly, which isn't due yet.
    expect(isPerfectDay([weekly], hero(), WEDNESDAY)).toBe(false);
    expect(weekDayKeys(SUNDAY).at(-1)).toBe(sunKey);
    const doneThisWeek = habit({ period: 'weekly', lastCompletedPeriodKey: periodKeyFor('weekly', SUNDAY) });
    expect(isPerfectDay([doneThisWeek], hero(), SUNDAY)).toBe(true);
    expect(isPerfectDay([weekly], hero(), SUNDAY)).toBe(false);
  });

  it('a weekly done earlier in the week does not break a Wednesday', () => {
    const daily = habit({ id: 'd', lastCompletedPeriodKey: wedKey });
    expect(isPerfectDay([daily, habit({ id: 'w', period: 'weekly' })], hero(), WEDNESDAY)).toBe(true);
  });

  it('nothing due is never perfect', () => {
    expect(isPerfectDay([], hero(), WEDNESDAY)).toBe(false);
    const resting = habit({ days: [(dayOfWeekIndex(WEDNESDAY) + 1) % 7] });
    expect(isPerfectDay([resting], hero(), WEDNESDAY)).toBe(false);
  });

  it('a habit made that day is not due', () => {
    expect(isPerfectDay([habit({ createdDayKey: wedKey })], hero(), WEDNESDAY)).toBe(false);
  });
});
