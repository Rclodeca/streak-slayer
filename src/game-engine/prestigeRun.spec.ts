import { describe, expect, it } from 'vitest';
import { createAccount } from './account';
import { bossNumber, generateBoss } from './boss';
import { createCharacter, heroClassFor } from './character';
import { PRESTIGE_GEMS, purseSet, STARTING_GOLD } from './constants/economy';
import { characterGold } from './gold';
import { maxEquipSlots } from './items';
import { prestigeAccount, prestigeRun } from './prestigeRun';
import { createRng } from './rng';
import { MYTHIC_SKIN_IDS } from './skins';
import type { Character, Habit } from './types';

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

const trials = [{ id: 'resisted' as const, takenDayKey: '2026-11-01', count: 3, claimed: [] }];
const veteran = (overrides: Partial<Character> = {}): Character => ({
  ...createCharacter(createRng(1), 'warrior'),
  heroPending: false,
  name: 'Aria',
  level: 31,
  gold: 999,
  ownedItemIds: ['rusty-blade', 'steel-sword'],
  equippedItemIds: ['rusty-blade', 'steel-sword'],
  slotUpgrades: 2,
  talents: { might: 3 },
  talentsUnlocked: true,
  trials,
  deaths: 2,
  ...overrides,
});
const habits = [
  makeHabit({ id: 'a', streakCount: 12, rank: 4, isSpecial: true }),
  makeHabit({ id: 'b', streakCount: 3, rank: 1, isUlt: true, period: 'weekly' }),
];

describe('prestigeRun', () => {
  it('starts a new run at level 1, keeping talents, trials, streaks and ranks', () => {
    const result = prestigeRun(veteran(), { ...generateBoss(14, createRng(1)), shownIndex: 20 }, habits, 0, createRng(2))!;
    const { character } = result;
    expect(character.level).toBe(1);
    expect(character.heroPending).toBe(true);
    expect(character.name).toBe(veteran().name);
    expect(heroClassFor(character)).toBe('warrior');
    expect(character.talents).toEqual({ might: 3 });
    expect(character.talentsUnlocked).toBe(true);
    expect(character.trials).toEqual(trials);
    expect(character.prestige).toBe(1);
    expect(character.deaths).toBeUndefined();
    expect(characterGold(character)).toBe(STARTING_GOLD);
    expect(character.ownedItemIds).toEqual([]);
    expect(character.equippedItemIds).toEqual([]);
    expect(maxEquipSlots(character)).toBe(4);
    expect(result.boss.index).toBe(1);
    expect('shownIndex' in result.boss).toBe(false);
    expect(bossNumber(result.boss)).toBe(1);
    expect(result.habits.map((h) => [h.streakCount, h.rank])).toEqual([[12, 4], [3, 1]]);
    expect(result.habits.every((h) => !h.isSpecial && !h.isUlt)).toBe(true);
  });

  it('takes the rank with no gold at all (the sim gates on its own price)', () => {
    expect(prestigeRun(veteran({ gold: 0 }), generateBoss(14, createRng(1)), [], 0, createRng(2))).not.toBeNull();
  });

  it('keeps the talent points and ranks', () => {
    const { character } = prestigeRun(veteran({ talents: { might: 3 }, talentPoints: 7 }), generateBoss(14, createRng(1)), [], 0, createRng(2))!;
    expect(character.talentPoints).toBe(7);
    expect(character.talents).toEqual({ might: 3 });
  });

  it('starts at full health with the new rank counted', () => {
    const { character } = prestigeRun(veteran({ talents: { vigor: 3 } }), generateBoss(14, createRng(1)), [], 0, createRng(2))!;
    expect(character.currentHealth).toBeGreaterThan(character.starterStats.health * 1.1);
  });

  it('is null below the bar, while dead, or on the new-hero screen', () => {
    const boss = generateBoss(14, createRng(1));
    expect(prestigeRun(veteran({ level: 29 }), boss, habits, 0, createRng(2))).toBeNull();
    expect(prestigeRun(veteran({ currentHealth: 0 }), boss, habits, 0, createRng(2))).toBeNull();
    expect(prestigeRun(veteran({ heroPending: true }), boss, habits, 0, createRng(2))).toBeNull();
    expect(prestigeRun(veteran({ level: 90 }), boss, habits, 5, createRng(2))).toBeNull();
  });
});

describe('prestigeAccount', () => {
  it('raises the rank and pays 80 gems', () => {
    const account = prestigeAccount({ gems: 5, highestLevel: 31 });
    expect(account.prestige).toBe(1);
    expect(account.gems).toBe(85);
    expect(account.highestLevel).toBe(31);
  });

  it('rank I and III pay their gems and nothing else: no free dungeon', () => {
    expect(prestigeAccount({ gems: 5, highestLevel: 31 })).toEqual({ gems: 5 + PRESTIGE_GEMS, highestLevel: 31, prestige: 1 });
    expect(prestigeAccount({ gems: 0, highestLevel: 61, prestige: 2 })).toEqual({ gems: PRESTIGE_GEMS, highestLevel: 61, prestige: 3 });
  });

  it('reprices the purse days still ahead from boss 1 today, keeping the days done', () => {
    const mid = { ...createAccount(), highestLevel: 31, loginDays: 3, purseWeek: purseSet(40) };
    const after = prestigeAccount(mid);
    expect(after.loginDays).toBe(3);
    expect(after.purseWeek).toEqual([...purseSet(40).slice(0, 3), ...purseSet(1).slice(0, 4)]);
  });

  it('gives every Mythic skin at V', () => {
    const account = prestigeAccount({ ...createAccount(), prestige: 4, ownedSkinIds: ['warrior-steel'] });
    expect(account.prestige).toBe(5);
    expect(account.ownedSkinIds).toEqual(['warrior-steel', ...MYTHIC_SKIN_IDS]);
  });

  it('does nothing past V', () => {
    const top = { ...createAccount(), prestige: 5 };
    expect(prestigeAccount(top)).toBe(top);
  });
});

describe('prestige mid-dungeon', () => {
  it('prestige drops the run and keeps account progress', () => {
    const waiting = generateBoss(30, createRng(3));
    const boss = { ...generateBoss(32, createRng(4)), dungeon: { id: 'crypt' as const, slot: 2 } };
    const mid = veteran({ dungeonRun: { id: 'crypt', slot: 2, start: 30, waiting }, marks: [{ dayKey: '2026-12-07', habitId: 'a' }] });
    const run = prestigeRun(mid, boss, habits, 0, createRng(2))!;
    expect(run.character.dungeonRun).toBeUndefined();
    expect(run.character.marks).toBeUndefined();
    expect(run.boss.dungeon).toBeUndefined();
    const dungeons = { crypt: { bought: true as const, beaten: [0, 1, 2], cleared: true as const } };
    expect(prestigeAccount({ ...createAccount(), dungeons }).dungeons).toEqual(dungeons);
  });
});
