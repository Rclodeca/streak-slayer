import { describe, expect, it } from 'vitest';
import type { Habit } from '../../game-engine';
import type { HighScoreRun } from '../../store/highScoreStore';
import { accountLevel, kingWall, pastHeroes, prestigeTier, topHabits } from './accountSummary';

function run(over: Partial<HighScoreRun>): HighScoreRun {
  return {
    id: crypto.randomUUID(),
    bossIndex: 10,
    level: 20,
    startedDayKey: '2026-01-01',
    endedDayKey: '2026-02-01',
    daysLived: 32,
    stats: { physicalDamage: 5, magicDamage: 1, healing: 1, health: 10, trueDamage: 0, critChance: 0 },
    habits: [],
    items: [],
    heroName: 'Ashka',
    heroClass: 'ranger',
    ...over,
  };
}

function habit(name: string, rank: number, streakCount: number): Habit {
  return { id: name, name, period: 'daily', difficulty: 'medium', damageType: 'physical', isBad: false, streakCount, lastCompletedPeriodKey: null, lastCheckedPeriodKey: null, rank } as Habit;
}

describe('pastHeroes', () => {
  it('stands each prestige run on the pedestal of the prestige it played at', () => {
    const list = pastHeroes([run({ prestige: 1, level: 31, bossIndex: 24, daysLived: 58 }), run({ prestige: 3, heroClass: 'cleric', level: 53 })]);
    expect(list).toHaveLength(5);
    expect(list[0]).toEqual({ pedestal: 0, name: 'Ashka', heroClass: 'ranger', level: 31, bossIndex: 24, daysLived: 58 });
    expect(list[1]).toBeNull();
    expect(list[2]?.heroClass).toBe('cleric');
    expect(list[3]).toBeNull();
    expect(list[4]).toBeNull();
  });

  it('leaves out runs that ended in a death', () => {
    expect(pastHeroes([run({})]).every((p) => p === null)).toBe(true);
  });

  it('names a hero from an old run Nameless', () => {
    expect(pastHeroes([run({ prestige: 1, heroName: undefined })])[0]?.name).toBe('Nameless');
  });

  it('keeps the later of two runs for one pedestal', () => {
    const list = pastHeroes([run({ prestige: 2, level: 40, endedDayKey: '2026-03-01' }), run({ prestige: 2, level: 44, endedDayKey: '2026-04-01' })]);
    expect(list[1]?.level).toBe(44);
  });
});

describe('accountLevel', () => {
  it('adds every past hero to the hero now', () => {
    expect(accountLevel([run({ prestige: 1, level: 31 }), run({ prestige: 2, level: 42 }), run({ prestige: 3, level: 53 })], 61)).toBe(187);
  });

  it('is the hero now before any prestige', () => {
    expect(accountLevel([], 7)).toBe(7);
    expect(accountLevel([run({ level: 50 })], 7)).toBe(7);
  });
});

describe('topHabits', () => {
  it('takes the three highest ranks, streak breaking a tie, and no unranked habit', () => {
    const top = topHabits([habit('a', 2, 9), habit('b', 6, 1), habit('c', 0, 50), habit('d', 4, 3), habit('e', 4, 8)]);
    expect(top.map((h) => h.name)).toEqual(['b', 'e', 'd']);
  });

  it('is empty when nothing is ranked', () => {
    expect(topHabits([habit('a', 0, 5), { ...habit('b', 0, 2), rank: undefined }])).toEqual([]);
  });
});

describe('prestigeTier', () => {
  it('gives the rarity of the prestige, none before the first', () => {
    expect([0, 1, 2, 3, 4, 5].map(prestigeTier)).toEqual(['none', 'rare', 'rare', 'epic', 'epic', 'relic']);
  });
});

describe('kingWall', () => {
  const kings = (n: number) => Array.from({ length: n }, (_, i) => i);

  it('fills out the row the kings end on with empty shields, five with none', () => {
    expect(kingWall(kings(0))).toEqual({ shown: [], empties: 5, more: 0 });
    expect(kingWall(kings(2))).toEqual({ shown: [0, 1], empties: 3, more: 0 });
    expect(kingWall(kings(5))).toEqual({ shown: kings(5), empties: 0, more: 0 });
    expect(kingWall(kings(7))).toEqual({ shown: kings(7), empties: 3, more: 0 });
  });

  it('shows ten, then nine and +N in the last place', () => {
    expect(kingWall(kings(10))).toEqual({ shown: kings(10), empties: 0, more: 0 });
    expect(kingWall(kings(11))).toEqual({ shown: kings(9), empties: 0, more: 2 });
    expect(kingWall(kings(30))).toEqual({ shown: kings(9), empties: 0, more: 21 });
  });
});
