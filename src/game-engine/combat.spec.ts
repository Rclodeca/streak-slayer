import { describe, expect, it } from 'vitest';
import { applyResist, bossExpReward, bossNumber } from './boss';
import { bossGold, REVIVE_GEMS } from './constants/economy';
import { MILESTONE_EXP } from './constants/milestones';
import { TUNING } from './constants/tuning';
import { availableRelics, ITEM_CATALOG, itemBonusPercent, itemFlatBonus } from './items';
import { addExpAndResolveLevelUps, effectiveCritChance, effectiveStat, itemStatMultiplier, statAtLevel } from './leveling';
import { createRng } from './rng';
import { rankMultiplier } from './streaks';
import { createCharacter, HERO_CLASSES, heroClassFor, migrateCharacter, STARTER_ITEMS } from './character';
import {
  activeWoundsEffect,
  bossMissDamage,
  chooseHero,
  completeHabit,
  deathToll,
  effectiveResistAfterPen,
  expectedMediumDailyDamage,
  habitDamageBreakdown,
  healingMultiplier,
  markFallItem,
  overdriveHabit,
  overdriveUsesRemaining,
  missHabit,
  missQuest,
  resolveBossDefeatIfDead,
  resolvePlayerDeathIfDead,
  reviveForGems,
  reviveState,
} from './combat';
import type { Boss, Character, Habit, Period, Quest, WoundsStatusEffect } from './types';

// What rankMultiplier gives an unranked skill at this streak.
function unrankedMultiplier(streakCount: number, period: Period = 'daily'): number {
  return rankMultiplier(makeHabit({ streakCount, period }));
}

// Deterministic rng stand-ins for crit rolls: a value this low always beats
// any crit chance used in these tests (never crits); a value of 0 always
// beats it the other way (always crits, since 0 < any positive chance).
const noCritRng = () => 0.99;
const alwaysCritRng = () => 0;

// Placeholder day key for tests that don't exercise day-based effects.
const DAY_KEY = '2026-01-01';
const REFLECT_PCT = TUNING.BOSS_SKILLS.REFLECT_PCT;

function makeCharacter(overrides: Partial<Character> = {}): Character {
  const starterStats = { physicalDamage: 10, magicDamage: 10, healing: 6, health: 50, trueDamage: 6 };
  return {
    level: 1,
    exp: 0,
    starterStats,
    currentHealth: starterStats.health,
    ownedItemIds: [],
    equippedItemIds: [],
    critChance: 0.01,
    ...overrides,
  };
}

function makeBoss(overrides: Partial<Boss> = {}): Boss {
  return {
    index: 1,
    personality: 'balanced',
    maxHealth: 100,
    health: 100,
    physicalAttack: 20,
    magicAttack: 20,
    armor: 10,
    magicResist: 10,
    lifestealPct: 0,
    ...overrides,
  };
}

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

describe('completeHabit', () => {
  it('deals baseDamage * rankMultiplier reduced by the boss armor for a physical habit, increments streak, and returns milestone exp when the new streak crosses a milestone', () => {
    const character = makeCharacter();
    const habit = makeHabit({ damageType: 'physical', streakCount: 4 });
    const boss = makeBoss({ armor: 15, health: 500 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    // Solo habit of its type -> baseDamage is the full stat value at level.
    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    const expectedMultiplier = unrankedMultiplier(4); // damage applies at the pre-increment streak (4), then it bumps to 5
    const expectedAmount = statValue * expectedMultiplier;
    const expectedDealt = applyResist(expectedAmount, boss.armor);

    expect(result.damageDealt).toBeCloseTo(expectedDealt, 10);
    expect(result.boss.health).toBeCloseTo(500 - expectedDealt, 10);
    expect(result.updatedHabit.streakCount).toBe(5);
    // Streak 4 -> 5 crosses the milestone at 5 (MILESTONE_EXP[5] = 20).
    expect(result.milestoneExp).toBe(MILESTONE_EXP[5]);
    expect(result.milestoneExp).toBe(5);
  });

  it('deals baseDamage * rankMultiplier reduced by the boss magicResist for a magic habit, and returns 0 milestone exp on a non-milestone completion', () => {
    const character = makeCharacter();
    const habit = makeHabit({ damageType: 'magic', streakCount: 0 });
    const boss = makeBoss({ magicResist: 25, health: 500 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.magicDamage, character.level, 'magicDamage');
    const expectedAmount = statValue * unrankedMultiplier(0);
    const expectedDealt = applyResist(expectedAmount, boss.magicResist);

    expect(result.damageDealt).toBeCloseTo(expectedDealt, 10);
    expect(result.boss.health).toBeCloseTo(500 - expectedDealt, 10);
    // Streak 0 -> 1 does not cross any milestone.
    expect(result.milestoneExp).toBe(0);
  });

  it('deals WEEKLY_BONUS_MULTIPLIER extra damage for a weekly habit vs. a daily one, each at its own period-specific streak rate', () => {
    const character = makeCharacter();
    const daily = makeHabit({ period: 'daily', damageType: 'physical', streakCount: 0 });
    const weekly = makeHabit({ period: 'weekly', damageType: 'physical', streakCount: 0 });
    const boss = makeBoss({ armor: 0, health: 1000 }); // armor 0 -> no reduction, easier to reason about

    const dailyResult = completeHabit(character, daily, [daily], boss, DAY_KEY, noCritRng);
    const weeklyResult = completeHabit(character, weekly, [weekly], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    expect(dailyResult.damageDealt).toBeCloseTo(statValue * unrankedMultiplier(0, 'daily'), 10);
    expect(weeklyResult.damageDealt).toBeCloseTo(
      statValue * unrankedMultiplier(0, 'weekly') * TUNING.WEEKLY_BONUS_MULTIPLIER,
      10,
    );
  });

  it('heals WEEKLY_BONUS_MULTIPLIER extra for a weekly healing habit vs. a daily one, each at its own period-specific streak rate', () => {
    const dailyCharacter = makeCharacter({ currentHealth: 1 });
    const weeklyCharacter = makeCharacter({ currentHealth: 1 });
    const daily = makeHabit({ period: 'daily', damageType: 'healing', streakCount: 0 });
    const weekly = makeHabit({ period: 'weekly', damageType: 'healing', streakCount: 0 });
    const boss = makeBoss();

    const dailyResult = completeHabit(dailyCharacter, daily, [daily], boss, DAY_KEY, noCritRng);
    const weeklyResult = completeHabit(weeklyCharacter, weekly, [weekly], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(dailyCharacter.starterStats.healing, dailyCharacter.level, 'healing');
    const dailyHealed = dailyResult.character.currentHealth - dailyCharacter.currentHealth;
    const weeklyHealed = weeklyResult.character.currentHealth - weeklyCharacter.currentHealth;
    expect(dailyHealed).toBeCloseTo(statValue * unrankedMultiplier(0, 'daily'), 10);
    expect(weeklyHealed).toBeCloseTo(statValue * unrankedMultiplier(0, 'weekly') * TUNING.WEEKLY_BONUS_MULTIPLIER, 10);
  });

  it('hits each skill for its full stat, weighted by difficulty', () => {
    const character = makeCharacter();
    const easy = makeHabit({ id: 'easy', difficulty: 'easy', damageType: 'physical' });
    const medium = makeHabit({ id: 'medium', damageType: 'physical' });
    const hard = makeHabit({ id: 'hard', difficulty: 'hard', damageType: 'physical' });
    const all = [easy, medium, hard];
    const boss = makeBoss({ armor: 0, health: 1000 });

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    expect(completeHabit(character, medium, all, boss, DAY_KEY, noCritRng).damageDealt).toBeCloseTo(statValue, 10);
    expect(completeHabit(character, hard, all, boss, DAY_KEY, noCritRng).damageDealt).toBeCloseTo((statValue * 4) / 3, 10);
    expect(completeHabit(character, easy, all, boss, DAY_KEY, noCritRng).damageDealt).toBeCloseTo((statValue * 2) / 3, 10);
  });

  it('two medium physical skills each hit for the full stat', () => {
    const character = makeCharacter();
    const h1 = makeHabit({ id: 'h1' });
    const h2 = makeHabit({ id: 'h2' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const pair = completeHabit(character, h1, [h1, h2], boss, DAY_KEY, noCritRng);
    const solo = completeHabit(character, h1, [h1], boss, DAY_KEY, noCritRng);
    expect(pair.damageDealt).toBeCloseTo(solo.damageDealt!, 10);
  });

  it('a set-day daily on a due day hits like a plain daily', () => {
    const character = makeCharacter();
    const plain = makeHabit({ id: 'plain' });
    const gym = makeHabit({ id: 'gym', days: [0, 2, 5] });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const plainHit = completeHabit(character, plain, [plain, gym], boss, DAY_KEY, noCritRng).damageDealt;
    expect(completeHabit(character, gym, [plain, gym], boss, DAY_KEY, noCritRng).damageDealt).toBeCloseTo(plainHit!, 10);
  });

  it("fades the day's uses past the 15th and stops them after the 30th, starting over the next day", () => {
    const habit = makeHabit();
    const boss = makeBoss({ armor: 0, health: 1e9 });
    const hits: number[] = [];
    let character = makeCharacter();
    for (let i = 0; i < 31; i++) {
      const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
      hits.push(result.damageDealt!);
      character = result.character;
    }
    expect(hits[14]).toBeCloseTo(hits[0], 10);
    expect(hits[15]).toBeCloseTo(hits[0] * (15 / 16), 10);
    expect(hits[29]).toBeCloseTo(hits[0] / 16, 10);
    expect(hits[30]).toBe(0);
    expect(character.checksToday).toEqual({ dayKey: DAY_KEY, count: 31 });
    expect(habitDamageBreakdown(character, habit, [habit], boss, DAY_KEY).crowded).toBe(true);
    expect(habitDamageBreakdown(character, habit, [habit], boss, '2099-01-02').crowded).toBe(false);

    const nextDay = completeHabit(character, habit, [habit], boss, '2099-01-02', noCritRng);
    expect(nextDay.damageDealt).toBeCloseTo(hits[0], 10);
    expect(nextDay.character.checksToday).toEqual({ dayKey: '2099-01-02', count: 1 });
  });

  it("a heal as the day's 16th use heals 15/16 of a full one", () => {
    const habit = makeHabit({ damageType: 'healing' });
    const boss = makeBoss();

    const full = completeHabit(makeCharacter({ currentHealth: 1 }), habit, [habit], boss, DAY_KEY, noCritRng).character.currentHealth - 1;
    const late = makeCharacter({ currentHealth: 1, checksToday: { dayKey: DAY_KEY, count: 15 } });
    const faded = completeHabit(late, habit, [habit], boss, DAY_KEY, noCritRng).character.currentHealth - 1;
    expect(faded).toBeCloseTo(full * (15 / 16), 10);
  });

  it('deals more damage when an item bonus is equipped for that damage type', () => {
    const character = makeCharacter({ ownedItemIds: ['rusty-blade'], equippedItemIds: ['rusty-blade'] });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const boosted = effectiveStat(character, 'physicalDamage');
    expect(boosted).toBeCloseTo(statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage') * 1.03, 10);
    expect(result.damageDealt).toBeCloseTo(boosted * unrankedMultiplier(0), 10);
  });

  it('never reduces boss health below 0', () => {
    const character = makeCharacter({ level: 20 });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    expect(result.boss.health).toBe(0);
  });

  it('for a healing habit, increases currentHealth and does not touch the boss', () => {
    const character = makeCharacter({ currentHealth: 30 });
    const habit = makeHabit({ damageType: 'healing', streakCount: 0 });
    const boss = makeBoss();

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.healing, character.level, 'healing');
    const expectedHealAmount = statValue * unrankedMultiplier(0);
    const maxHealth = statAtLevel(character.starterStats.health, character.level, 'health');

    expect(result.character.currentHealth).toBeCloseTo(Math.min(30 + expectedHealAmount, maxHealth), 10);
    expect(result.boss).toBe(boss); // unchanged, same reference
    expect(result.damageDealt).toBeUndefined();
  });

  it('caps healing at max health for the character level', () => {
    const character = makeCharacter({ currentHealth: 49 });
    const habit = makeHabit({ damageType: 'healing', streakCount: 100 }); // huge streak -> huge heal
    const boss = makeBoss();

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const maxHealth = statAtLevel(character.starterStats.health, character.level, 'health');
    expect(result.character.currentHealth).toBe(maxHealth);
  });

  it('heals a percent of damage dealt back as health when a lifesteal item is equipped', () => {
    const character = makeCharacter({
      currentHealth: 1,
      ownedItemIds: ['vampiric-fang'],
      equippedItemIds: ['vampiric-fang'],
    });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const expectedHeal = (result.damageDealt ?? 0) * 0.03; // vampiric-fang: +3% lifesteal
    expect(result.character.currentHealth).toBeCloseTo(1 + expectedHeal, 10);
  });

  it('does not heal from lifesteal on a healing habit (no damage dealt)', () => {
    const character = makeCharacter({
      currentHealth: 1,
      ownedItemIds: ['vampiric-fang'],
      equippedItemIds: ['vampiric-fang'],
    });
    const habit = makeHabit({ damageType: 'healing' });
    const boss = makeBoss();

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    // Healed only by the habit's own healing amount, not doubled by lifesteal.
    const statValue = statAtLevel(character.starterStats.healing, character.level, 'healing');
    const expectedHealAmount = statValue * unrankedMultiplier(0);
    expect(result.character.currentHealth).toBeCloseTo(1 + expectedHealAmount, 10);
  });

  it('does not heal when no lifesteal item is equipped', () => {
    const character = makeCharacter({ currentHealth: 1 });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    expect(result.character.currentHealth).toBe(1);
  });

  it('damages the character back for a percent of damage dealt while the boss has Reflect', () => {
    const character = makeCharacter({ currentHealth: 50 });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000, reflectDayKey: DAY_KEY });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const expectedReflect = ((result.damageDealt ?? 0) * REFLECT_PCT) / 100;
    expect(result.character.currentHealth).toBeCloseTo(50 - expectedReflect, 10);
    expect(result.reflectedDamage).toBeCloseTo(expectedReflect, 10);
  });

  it('does not flag the boss as having hurt the player when it only reflects damage', () => {
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000, reflectDayKey: DAY_KEY });
    const result = completeHabit(makeCharacter({ currentHealth: 50 }), habit, [habit], boss, DAY_KEY, noCritRng);
    expect(result.reflectedDamage).toBeGreaterThan(0);
    expect(result.boss.hurtPlayer).toBeUndefined();
  });

  it('reflects on the day Reflect fires and the next, then stops', () => {
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000, reflectDayKey: DAY_KEY });

    expect(completeHabit(makeCharacter(), habit, [habit], boss, DAY_KEY, noCritRng).reflectedDamage).toBeGreaterThan(0);
    expect(completeHabit(makeCharacter(), habit, [habit], boss, '2026-01-02', noCritRng).reflectedDamage).toBeGreaterThan(0);
    expect(completeHabit(makeCharacter(), habit, [habit], boss, '2026-01-03', noCritRng).reflectedDamage).toBeUndefined();
  });

  it('does not reflect before Reflect has fired', () => {
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(makeCharacter({ currentHealth: 50 }), habit, [habit], boss, DAY_KEY, noCritRng);

    expect(result.reflectedDamage).toBeUndefined();
    expect(result.character.currentHealth).toBe(50);
  });

  it('nets lifesteal healing against boss reflect damage into a single health change', () => {
    const character = makeCharacter({
      currentHealth: 50,
      ownedItemIds: ['vampiric-fang'],
      equippedItemIds: ['vampiric-fang'],
    });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000, reflectDayKey: DAY_KEY });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const dealt = result.damageDealt ?? 0;
    const expectedHealthChange = dealt * 0.03 - (dealt * REFLECT_PCT) / 100; // vampiric-fang 3% lifesteal vs Reflect
    expect(result.character.currentHealth).toBeCloseTo(50 + expectedHealthChange, 10);
  });

  it('never reduces currentHealth below 0 from reflect', () => {
    const character = makeCharacter({ level: 40, currentHealth: 1 });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1_000_000, reflectDayKey: DAY_KEY });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    expect(result.character.currentHealth).toBe(0);
  });

  it('does not apply reflect on a healing habit (no damage dealt)', () => {
    const character = makeCharacter({ currentHealth: 30 });
    const habit = makeHabit({ damageType: 'healing' });
    const boss = makeBoss({ reflectDayKey: DAY_KEY });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.healing, character.level, 'healing');
    const expectedHealAmount = statValue * unrankedMultiplier(0);
    expect(result.character.currentHealth).toBeCloseTo(30 + expectedHealAmount, 10);
  });

  it('heals by difficulty weight per skill', () => {
    const character = makeCharacter({ currentHealth: 10 });
    const easy = makeHabit({ id: 'easy', difficulty: 'easy', damageType: 'healing' });
    const hard = makeHabit({ id: 'hard', difficulty: 'hard', damageType: 'healing' });
    const boss = makeBoss();

    const result = completeHabit(character, easy, [easy, hard], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.healing, character.level, 'healing');
    expect(result.character.currentHealth).toBeCloseTo(10 + (statValue * 2) / 3, 10);
  });

  it('hard healing habit heals twice an easy one', () => {
    const character = makeCharacter({ currentHealth: 10 });
    const easy = makeHabit({ id: 'easy', difficulty: 'easy', damageType: 'healing' });
    const hard = makeHabit({ id: 'hard', difficulty: 'hard', damageType: 'healing' });
    const boss = makeBoss();

    const easyResult = completeHabit(character, easy, [easy, hard], boss, DAY_KEY, noCritRng);
    const hardResult = completeHabit(character, hard, [easy, hard], boss, DAY_KEY, noCritRng);

    const easyHealed = easyResult.character.currentHealth - character.currentHealth;
    const hardHealed = hardResult.character.currentHealth - character.currentHealth;

    // hard weight=2, easy weight=1 -> hard heals 2x as much as easy
    expect(hardHealed).toBeCloseTo(easyHealed * 2, 10);
  });

  it('a good healing skill heals the same beside a bad one', () => {
    const character = makeCharacter({ currentHealth: 10 });
    const goodEasy = makeHabit({ id: 'good-easy', difficulty: 'easy', damageType: 'healing', isBad: false });
    const badHard = makeHabit({ id: 'bad-hard', difficulty: 'hard', damageType: 'healing', isBad: true });
    const boss = makeBoss();

    const paired = completeHabit(character, goodEasy, [goodEasy, badHard], boss, DAY_KEY, noCritRng);
    const solo = completeHabit(character, goodEasy, [goodEasy], boss, DAY_KEY, noCritRng);
    expect(paired.character.currentHealth).toBeCloseTo(solo.character.currentHealth, 10);
  });

  it('reduces the boss resist stat by the equipped armorPen percent before applying it, for a physical habit', () => {
    const character = makeCharacter({ equippedItemIds: ['serrated-ripper'] }); // +24% physicalDamage, +20% armorPen
    const habit = makeHabit({ damageType: 'physical', streakCount: 0 });
    const boss = makeBoss({ armor: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage') + itemFlatBonus(character, 'physicalDamage');
    const amount = statValue * itemStatMultiplier(character, 'physicalDamage') * unrankedMultiplier(0);
    const expectedEffectiveArmor = effectiveResistAfterPen(boss.armor, itemBonusPercent(character, 'armorPen'));
    const expectedDealt = applyResist(amount, expectedEffectiveArmor);
    expect(result.damageDealt).toBeCloseTo(expectedDealt, 10);
  });

  it('sums armorPen across multiple equipped items before applying the cap', () => {
    // serrated-ripper (20% armorPen) + piercing-fang-gauntlets (35% armorPen) + headsmans-mark (20% armorPen)
    // = 75% total armorPen, still under the 90% cap.
    const character = makeCharacter({ equippedItemIds: ['serrated-ripper', 'piercing-fang-gauntlets', 'headsmans-mark'] });
    const habit = makeHabit({ damageType: 'physical', streakCount: 0 });
    const boss = makeBoss({ armor: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage') + itemFlatBonus(character, 'physicalDamage');
    const amount = statValue * itemStatMultiplier(character, 'physicalDamage') * unrankedMultiplier(0);
    const expectedEffectiveArmor = effectiveResistAfterPen(boss.armor, itemBonusPercent(character, 'armorPen'));
    const expectedDealt = applyResist(amount, expectedEffectiveArmor);
    expect(result.damageDealt).toBeCloseTo(expectedDealt, 10);
  });

  it('applies magicPen (not armorPen) for a magic habit', () => {
    const character = makeCharacter({ equippedItemIds: ['chaos-conduit'] }); // +34% magicDamage, +20% magicPen
    const habit = makeHabit({ damageType: 'magic', streakCount: 0 });
    const boss = makeBoss({ magicResist: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.magicDamage, character.level, 'magicDamage') + itemFlatBonus(character, 'magicDamage');
    const amount = statValue * itemStatMultiplier(character, 'magicDamage') * unrankedMultiplier(0);
    const expectedEffectiveResist = effectiveResistAfterPen(boss.magicResist, itemBonusPercent(character, 'magicPen'));
    const expectedDealt = applyResist(amount, expectedEffectiveResist);
    expect(result.damageDealt).toBeCloseTo(expectedDealt, 10);
  });
});

describe('effectiveResistAfterPen', () => {
  it('reduces resist by the pen percent when under the cap', () => {
    expect(effectiveResistAfterPen(1000, 20)).toBeCloseTo(800, 5);
  });

  it('returns the resist stat unchanged at 0% pen', () => {
    expect(effectiveResistAfterPen(1000, 0)).toBe(1000);
  });

  it('clamps pen at ARMOR_MAGIC_PEN_CAP_PCT even when given a percent far past it', () => {
    expect(effectiveResistAfterPen(1000, 150)).toBeCloseTo(1000 * (1 - TUNING.ARMOR_MAGIC_PEN_CAP_PCT / 100), 5);
  });
});

describe('missHabit', () => {
  it('flags the boss as having hurt the player, and keeps the flag once set', () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const first = missHabit(makeCharacter({ currentHealth: 100000 }), habit, makeBoss(), DAY_KEY, noCritRng);
    expect(first.boss.hurtPlayer).toBe(true);
    const again = missHabit(makeCharacter({ currentHealth: 100000 }), habit, makeBoss({ hurtPlayer: true }), DAY_KEY, noCritRng);
    expect(again.boss.hurtPlayer).toBe(true);
  });

  it("softens each later hit of the day by a quarter, and starts over the next day", () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000, magicAttack: 1000 });
    const full = bossMissDamage(1000);
    const hits: number[] = [];
    let character = makeCharacter({ currentHealth: 100000 });
    for (let i = 0; i < 3; i++) {
      const result = missHabit(character, habit, boss, DAY_KEY, noCritRng);
      hits.push(character.currentHealth - result.character.currentHealth);
      character = result.character;
    }
    expect(hits[0]).toBeCloseTo(full, 6);
    expect(hits[1]).toBeCloseTo(full * 0.75, 6);
    expect(hits[2]).toBeCloseTo(full * 0.5625, 6);
    expect(character.bossHitsToday).toEqual({ dayKey: DAY_KEY, count: 3 });

    const nextDay = missHabit(character, habit, boss, '2099-01-02', noCritRng);
    expect(character.currentHealth - nextDay.character.currentHealth).toBeCloseTo(full, 6);
    expect(nextDay.character.bossHitsToday).toEqual({ dayKey: '2099-01-02', count: 1 });
  });

  it("files a recap hit under yesterday's count, so today's count starts fresh", () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000, magicAttack: 1000 });
    const full = bossMissDamage(1000);
    const yesterday = '2025-12-31';
    let character = makeCharacter({ currentHealth: 100000 });
    for (let i = 0; i < 3; i++) character = missHabit(character, habit, boss, DAY_KEY, noCritRng, yesterday).character;
    expect(character.bossHitsToday).toEqual({ dayKey: yesterday, count: 3 });

    const today = missHabit(character, habit, boss, DAY_KEY, noCritRng);
    expect(character.currentHealth - today.character.currentHealth).toBeCloseTo(full, 6);

    // A recap hit never wipes a later day's count.
    const after = missHabit(today.character, habit, boss, DAY_KEY, noCritRng, yesterday);
    expect(after.character.bossHitsToday).toEqual({ dayKey: DAY_KEY, count: 1 });
  });

  it('never softens a hit below a tenth of a full one', () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000, magicAttack: 1000 });
    const character = makeCharacter({ currentHealth: 100000, bossHitsToday: { dayKey: DAY_KEY, count: 20 } });
    const result = missHabit(character, habit, boss, DAY_KEY, noCritRng);
    expect(character.currentHealth - result.character.currentHealth).toBeCloseTo(bossMissDamage(1000) * 0.1, 6);
  });

  it('a dodged hit does not soften the next one', () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000, magicAttack: 1000 });
    const character = makeCharacter({ currentHealth: 100000, talents: { unbroken: 1 } });
    const dodged = missHabit(character, habit, boss, DAY_KEY, () => 0.05); // rolls under Unbroken's 10%
    expect(dodged.dodged).toBe(true);
    expect(dodged.character.bossHitsToday).toBeUndefined();
    const landed = missHabit(dodged.character, habit, boss, DAY_KEY, noCritRng);
    expect(dodged.character.currentHealth - landed.character.currentHealth).toBeCloseTo(bossMissDamage(1000), 6);
  });

  // bossMissDamage's doc comment defines it as the damage dealt on a missed
  // medium daily habit specifically (medium's DIFFICULTY_WEIGHT / 1.5
  // cancels to exactly 1) — every makeHabit({ difficulty: 'medium' })
  // override below is required for the bossMissDamage(...) expected-value
  // shortcut to be valid; makeHabit()'s own default is 'easy'.
  it('mitigates physical miss damage through equipped armor, using the same resist formula as boss armor', () => {
    // currentHealth set comfortably above any damage this test computes, so the health delta below
    // reflects the resist formula directly rather than being clamped by missHabit's health-floor.
    const character = makeCharacter({ currentHealth: 100000, equippedItemIds: ['juggernaut-carapace'] }); // +450 flat armor
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000 });
    const forcePhysicalNoCrit = () => 0.4; // < 0.5 picks 'physical'; also beats critChance 0
    const result = missHabit(character, habit, boss, DAY_KEY, forcePhysicalNoCrit);

    const rawDamage = bossMissDamage(boss.physicalAttack); // medium difficulty, no crit, no weekly multiplier
    const expectedMitigated = applyResist(rawDamage, 450);
    expect(character.currentHealth - result.character.currentHealth).toBeCloseTo(expectedMitigated, 5);
  });

  it('mitigates magic miss damage through equipped magicResist, not armor', () => {
    const character = makeCharacter({ currentHealth: 100000, equippedItemIds: ['warding-sigil'] }); // +150 flat magicResist, no armor
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ magicAttack: 1000 });
    const forceMagicNoCrit = () => 0.6; // >= 0.5 picks 'magic'
    const result = missHabit(character, habit, boss, DAY_KEY, forceMagicNoCrit);

    const rawDamage = bossMissDamage(boss.magicAttack);
    const expectedMitigated = applyResist(rawDamage, 150);
    expect(character.currentHealth - result.character.currentHealth).toBeCloseTo(expectedMitigated, 5);
  });

  it('boss lifesteal heals off the mitigated damage, not the raw pre-mitigation amount', () => {
    const character = makeCharacter({ equippedItemIds: ['juggernaut-carapace'] }); // +450 flat armor
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000, lifestealPct: 1, maxHealth: 100000, health: 100 });
    const forcePhysicalNoCrit = () => 0.4;
    const result = missHabit(character, habit, boss, DAY_KEY, forcePhysicalNoCrit);

    const rawDamage = bossMissDamage(boss.physicalAttack);
    const expectedMitigated = applyResist(rawDamage, 450);
    // lifestealPct 1 (100%) means the boss heals for exactly the mitigated amount, not the larger raw amount.
    expect(result.bossLifestealHealed).toBeCloseTo(expectedMitigated, 5);
  });

  it('with no armor/magicResist equipped, mitigation is a no-op (matches pre-overhaul behavior)', () => {
    const character = makeCharacter({ currentHealth: 100000 });
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 1000 });
    const forcePhysicalNoCrit = () => 0.4;
    const result = missHabit(character, habit, boss, DAY_KEY, forcePhysicalNoCrit);

    const rawDamage = bossMissDamage(boss.physicalAttack);
    expect(character.currentHealth - result.character.currentHealth).toBeCloseTo(rawDamage, 5);
  });

  it('damages using a random pick of the boss physical/magic attack (not their average), scaled by difficulty weight, and resets streak', () => {
    const character = makeCharacter({ currentHealth: 100 });
    const habit = makeHabit({ difficulty: 'medium', streakCount: 7 });
    const boss = makeBoss({ physicalAttack: 30, magicAttack: 10 });

    const result = missHabit(character, habit, boss, DAY_KEY, noCritRng); // 0.99 -> picks magicAttack, no crit

    const expectedDamage = boss.magicAttack * TUNING.MISS_DAMAGE_FACTOR * (1.5 / 1.5); // medium weight = 1.5
    expect(result.character.currentHealth).toBeCloseTo(100 - expectedDamage, 10);
    expect(result.updatedHabit.streakCount).toBe(0);
    expect(result.attackType).toBe('magic');
  });

  it('deals the same damage for a missed weekly habit as an otherwise-identical missed daily habit', () => {
    const dailyCharacter = makeCharacter({ currentHealth: 1000 });
    const weeklyCharacter = makeCharacter({ currentHealth: 1000 });
    const daily = makeHabit({ period: 'daily', difficulty: 'medium' });
    const weekly = makeHabit({ period: 'weekly', difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 30, magicAttack: 10 });

    const dailyResult = missHabit(dailyCharacter, daily, boss, DAY_KEY, noCritRng);
    const weeklyResult = missHabit(weeklyCharacter, weekly, boss, DAY_KEY, noCritRng);

    const dailyDamage = dailyCharacter.currentHealth - dailyResult.character.currentHealth;
    const weeklyDamage = weeklyCharacter.currentHealth - weeklyResult.character.currentHealth;
    expect(weeklyDamage).toBeCloseTo(dailyDamage, 10);
  });

  it('picks physicalAttack instead of magicAttack when the rng rolls below 0.5', () => {
    const character = makeCharacter({ currentHealth: 100 });
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 30, magicAttack: 10 });
    const pickPhysicalNoCritRng = () => 0.02; // < 0.5 -> physicalAttack; a boss without Frenzy never crits

    const result = missHabit(character, habit, boss, DAY_KEY, pickPhysicalNoCritRng);

    const expectedDamage = boss.physicalAttack * TUNING.MISS_DAMAGE_FACTOR * (1.5 / 1.5);
    expect(result.character.currentHealth).toBeCloseTo(100 - expectedDamage, 10);
    expect(result.attackType).toBe('physical');
  });

  it("uses the boss's physicalShare as the cutoff between a physical and a magic hit", () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const leansMagic = makeBoss({ physicalAttack: 30, magicAttack: 10, physicalShare: 0.3 });
    const leansPhysical = makeBoss({ physicalAttack: 30, magicAttack: 10, physicalShare: 0.7 });
    // 0.4 is physical under the default 50/50 and under a 70% physical lean, magic under a 30% one.
    const roll = () => 0.4;

    expect(missHabit(makeCharacter({ currentHealth: 100 }), habit, leansMagic, DAY_KEY, roll).attackType).toBe('magic');
    expect(missHabit(makeCharacter({ currentHealth: 100 }), habit, leansPhysical, DAY_KEY, roll).attackType).toBe('physical');
  });

  it('treats a boss with no physicalShare (an older save) as 50/50', () => {
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 30, magicAttack: 10 });
    expect(boss.physicalShare).toBeUndefined();
    expect(missHabit(makeCharacter({ currentHealth: 100 }), habit, boss, DAY_KEY, () => 0.49).attackType).toBe('physical');
    expect(missHabit(makeCharacter({ currentHealth: 100 }), habit, boss, DAY_KEY, () => 0.51).attackType).toBe('magic');
  });

  it('never reduces currentHealth below 0', () => {
    const character = makeCharacter({ currentHealth: 1 });
    const habit = makeHabit({ difficulty: 'hard' });
    const boss = makeBoss({ physicalAttack: 1000, magicAttack: 1000 });

    const result = missHabit(character, habit, boss, DAY_KEY, noCritRng);

    expect(result.character.currentHealth).toBe(0);
  });

  it('heals the boss for a percent of damage dealt when it has lifesteal', () => {
    const character = makeCharacter({ currentHealth: 100 });
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 20, magicAttack: 20, health: 50, lifestealPct: 0.1 });

    const result = missHabit(character, habit, boss, DAY_KEY, noCritRng);

    const damageDealt = 100 - result.character.currentHealth;
    expect(result.boss.health).toBeCloseTo(50 + damageDealt * 0.1, 10);
  });

  it('caps boss lifesteal healing at maxHealth', () => {
    const character = makeCharacter({ currentHealth: 100 });
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 20, magicAttack: 20, health: 99, maxHealth: 100, lifestealPct: 1 });

    const result = missHabit(character, habit, boss, DAY_KEY, noCritRng);

    expect(result.boss.health).toBe(100);
  });

  it('leaves the boss\'s health alone when it has no lifesteal', () => {
    const character = makeCharacter({ currentHealth: 100 });
    const habit = makeHabit({ difficulty: 'medium' });
    const boss = makeBoss({ physicalAttack: 20, magicAttack: 20 });

    const result = missHabit(character, habit, boss, DAY_KEY, noCritRng);

    expect(result.boss).toMatchObject({ ...boss, hurtPlayer: true });
  });
});

describe('missQuest', () => {
  const makeQuest = (overrides: Partial<Quest> = {}): Quest => ({
    id: 'quest-id',
    description: 'Test quest',
    difficulty: 'medium',
    dueDateKey: '2026-01-10',
    ...overrides,
  });

  it('hits exactly as a missed daily of the same difficulty does, for every difficulty', () => {
    const character = makeCharacter({ currentHealth: 100000 });
    const boss = makeBoss({ physicalAttack: 100, magicAttack: 100 });
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const quest = missQuest(character, makeQuest({ difficulty }), boss, DAY_KEY, noCritRng);
      const daily = missHabit(character, makeHabit({ difficulty, period: 'daily' }), boss, DAY_KEY, noCritRng);
      expect(quest.character.currentHealth).toBeCloseTo(daily.character.currentHealth, 10);
    }
  });

  it('hits like a missed daily', () => {
    const character = makeCharacter({ currentHealth: 100000 });
    const boss = makeBoss({ physicalAttack: 100, magicAttack: 100 });
    const quest = missQuest(character, makeQuest(), boss, DAY_KEY, noCritRng);
    expect(character.currentHealth - quest.character.currentHealth).toBeCloseTo(bossMissDamage(100), 5);
  });

  it('mitigates through equipped armor like a habit miss', () => {
    const character = makeCharacter({ currentHealth: 100000, equippedItemIds: ['juggernaut-carapace'] }); // +450 flat armor
    const boss = makeBoss({ physicalAttack: 1000 });
    const forcePhysicalNoCrit = () => 0.4;
    const result = missQuest(character, makeQuest(), boss, DAY_KEY, forcePhysicalNoCrit);
    expect(character.currentHealth - result.character.currentHealth).toBeCloseTo(applyResist(bossMissDamage(1000), 450), 5);
  });

  it('crits (doubling the hit) only while the boss is Frenzied, and reports it', () => {
    const character = makeCharacter({ currentHealth: 100000 });
    const frenzied = makeBoss({ physicalAttack: 20, magicAttack: 20, frenzyDayKey: DAY_KEY });
    const normal = missQuest(character, makeQuest(), frenzied, DAY_KEY, noCritRng);
    const crit = missQuest(character, makeQuest(), frenzied, DAY_KEY, alwaysCritRng);
    expect(normal.wasCrit).toBe(false);
    expect(crit.wasCrit).toBe(true);
    expect(100000 - crit.character.currentHealth).toBeCloseTo((100000 - normal.character.currentHealth) * TUNING.CRIT_MULTIPLIER, 10);
    expect(missQuest(character, makeQuest(), makeBoss(), DAY_KEY, alwaysCritRng).wasCrit).toBe(false);
  });

  it('reports the attack type, flags the boss as having hurt the player, and feeds its lifesteal', () => {
    const character = makeCharacter({ currentHealth: 100000 });
    const boss = makeBoss({ physicalAttack: 100, magicAttack: 10, health: 50, maxHealth: 100, lifestealPct: 0.5 });
    const result = missQuest(character, makeQuest(), boss, DAY_KEY, () => 0.4);
    expect(result.attackType).toBe('physical');
    expect(result.boss.hurtPlayer).toBe(true);
    expect(result.bossLifestealHealed).toBeGreaterThan(0);
  });
});

describe('crit chance', () => {
  it('completeHabit doubles the pre-resist damage and reports wasCrit=true on a crit roll', () => {
    const character = makeCharacter();
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const normal = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
    const habitForCrit = makeHabit({ damageType: 'physical' }); // fresh streak so both start at 0 -> 1
    const crit = completeHabit(character, habitForCrit, [habitForCrit], boss, DAY_KEY, alwaysCritRng);

    expect(crit.wasCrit).toBe(true);
    expect(normal.wasCrit).toBe(false);
    expect(crit.damageDealt).toBeCloseTo((normal.damageDealt ?? 0) * TUNING.CRIT_MULTIPLIER, 10);
  });

  it('healing habits never crit, regardless of the rng roll', () => {
    const character = makeCharacter({ currentHealth: 1 });
    const habit = makeHabit({ damageType: 'healing' });
    const boss = makeBoss();

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, alwaysCritRng);

    expect(result.wasCrit).toBeUndefined();
  });

  it('a boss without Frenzy never crits, whatever the roll', () => {
    const result = missHabit(makeCharacter({ currentHealth: 100 }), makeHabit({ difficulty: 'medium' }), makeBoss(), DAY_KEY, alwaysCritRng);
    expect(result.wasCrit).toBe(false);
  });

  it('missHabit doubles damage and reports wasCrit=true on a crit roll while the boss is Frenzied', () => {
    const character = makeCharacter({ currentHealth: 100 });
    const habit = makeHabit({ difficulty: 'medium' });
    // physicalAttack === magicAttack so the attack-type coin flip doesn't affect the comparison below.
    const boss = makeBoss({ physicalAttack: 20, magicAttack: 20, frenzyDayKey: DAY_KEY });

    const normal = missHabit(character, habit, boss, DAY_KEY, noCritRng);
    const crit = missHabit(character, habit, boss, DAY_KEY, alwaysCritRng);

    expect(crit.wasCrit).toBe(true);
    expect(normal.wasCrit).toBe(false);
    const normalDamage = 100 - normal.character.currentHealth;
    const critDamage = 100 - crit.character.currentHealth;
    expect(critDamage).toBeCloseTo(normalDamage * TUNING.CRIT_MULTIPLIER, 10);
  });
});

describe('completeHabit — Special/Ult bonus', () => {
  it('applies SPECIAL_MULTIPLIER for a habit with isSpecial on a normal (non-Overdrive) use', () => {
    const character = makeCharacter();
    const habit = makeHabit({ damageType: 'physical', isSpecial: true });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    const expected = statValue * unrankedMultiplier(0) * TUNING.SPECIAL_MULTIPLIER;
    expect(result.damageDealt).toBeCloseTo(expected, 10);
  });

  it('applies ULT_MULTIPLIER for a weekly habit with isUlt on a normal use', () => {
    const character = makeCharacter();
    const habit = makeHabit({ period: 'weekly', damageType: 'physical', isUlt: true });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    const expected = statValue * unrankedMultiplier(0, 'weekly') * TUNING.WEEKLY_BONUS_MULTIPLIER * TUNING.ULT_MULTIPLIER;
    expect(result.damageDealt).toBeCloseTo(expected, 10);
  });

  it('does not apply the Special bonus when isSpecial is falsy', () => {
    const character = makeCharacter();
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    expect(result.damageDealt).toBeCloseTo(statValue * unrankedMultiplier(0), 10);
  });
});

describe('completeHabit — rank multiplier', () => {
  const boss = makeBoss({ armor: 0, magicResist: 0, health: 1e9 });
  const character = makeCharacter();
  const S = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');

  it('hits for 1 + rank + 1% a day, then bumps the streak', () => {
    const habit = makeHabit({ rank: 3, streakCount: 29, rankProgress: 25 });
    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
    expect(result.damageDealt).toBeCloseTo(S * 4.29, 10);
    expect(result.updatedHabit).toMatchObject({ streakCount: 30, rank: 3 });
  });

  it('uses the pre-completion rank on the hit that ranks it up', () => {
    const habit = makeHabit({ rank: 0, streakCount: 9, rankProgress: 2 });
    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
    expect(result.damageDealt).toBeCloseTo(S * 1.09, 10);
    expect(result.updatedHabit.rank).toBe(1);
  });

  it('a healing rank is worth +100%, like a damage rank', () => {
    const wounded = makeCharacter({ currentHealth: 1 });
    const habit = makeHabit({ damageType: 'healing', rank: 4, streakCount: 0 });
    const result = completeHabit(wounded, habit, [habit], boss, DAY_KEY, noCritRng);
    expect(result.character.currentHealth - 1).toBeCloseTo(statAtLevel(wounded.starterStats.healing, 1, 'healing') * 5, 10);
  });

  it('a weekly streak is worth 3% a week', () => {
    const habit = makeHabit({ period: 'weekly', rank: 1, streakCount: 3 });
    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
    expect(result.damageDealt).toBeCloseTo(S * 2.09 * TUNING.WEEKLY_BONUS_MULTIPLIER, 10);
  });

  it('Overdrive never bumps the streak or the rank', () => {
    const habit = makeHabit({ isOverdrive: true, rank: 0, streakCount: 9, rankProgress: 9 });
    const result = overdriveHabit(character, habit, [habit], boss, DAY_KEY, 'period-key', noCritRng);
    expect(result.updatedHabit).toMatchObject({ streakCount: 9, rank: 0 });
    expect(result.updatedHabit.rankProgress).toBe(habit.rankProgress);
  });

  it('breaks the multiplier into rank and streak', () => {
    const habit = makeHabit({ rank: 5, streakCount: 112 });
    const breakdown = habitDamageBreakdown(character, habit, [habit]);
    expect(breakdown.rankBonus).toBe(5);
    expect(breakdown.streakBonus).toBeCloseTo(1.12, 10);
    expect(breakdown.rankMultiplier).toBeCloseTo(7.12, 10);
  });
});

describe('overdriveHabit / overdriveUsesRemaining', () => {
  it('deals OVERDRIVE_DAMAGE_FACTOR damage, without the Special bonus, and does not touch the streak', () => {
    const character = makeCharacter();
    const habit = makeHabit({ damageType: 'physical', isSpecial: true, isOverdrive: true, streakCount: 4 });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = overdriveHabit(character, habit, [habit], boss, DAY_KEY, 'period-key', noCritRng);

    const statValue = statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage');
    // Streak unchanged (still 4, not bumped to 5) -> multiplier(4), no Special bonus, half damage.
    const expected = statValue * unrankedMultiplier(4) * TUNING.OVERDRIVE_DAMAGE_FACTOR;
    expect(result.damageDealt).toBeCloseTo(expected, 10);
    expect(result.updatedHabit.streakCount).toBe(4);
    expect(result.milestoneExp).toBe(0);
  });

  it('bumps overdriveUsesThisPeriod for the given period key, lazily resetting a stale one', () => {
    const character = makeCharacter();
    const habit = makeHabit({
      isOverdrive: true,
      overdrivePeriodKey: 'stale-key',
      overdriveUsesThisPeriod: 2, // stale — belongs to a different, prior period
    });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = overdriveHabit(character, habit, [habit], boss, DAY_KEY, 'current-key', noCritRng);

    expect(result.updatedHabit.overdrivePeriodKey).toBe('current-key');
    expect(result.updatedHabit.overdriveUsesThisPeriod).toBe(1); // reset to 0, then bumped once
  });

  it('increments across repeated calls within the same period key', () => {
    const character = makeCharacter();
    let habit = makeHabit({ isOverdrive: true });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const first = overdriveHabit(character, habit, [habit], boss, DAY_KEY, 'k', noCritRng);
    habit = first.updatedHabit;
    const second = overdriveHabit(character, habit, [habit], boss, DAY_KEY, 'k', noCritRng);

    expect(second.updatedHabit.overdriveUsesThisPeriod).toBe(2);
  });
});

describe('overdriveUsesRemaining', () => {
  it('is 0 for a habit that is not Overdrive-capable', () => {
    const habit = makeHabit();
    expect(overdriveUsesRemaining(habit, 'k')).toBe(0);
  });

  it('is OVERDRIVE_MAX_EXTRA_USES for an Overdrive habit with no uses yet this period', () => {
    const habit = makeHabit({ isOverdrive: true });
    expect(overdriveUsesRemaining(habit, 'k')).toBe(TUNING.OVERDRIVE_MAX_EXTRA_USES);
  });

  it('subtracts uses already spent this period, and ignores a stale period key', () => {
    const habit = makeHabit({ isOverdrive: true, overdrivePeriodKey: 'k', overdriveUsesThisPeriod: 1 });
    expect(overdriveUsesRemaining(habit, 'k')).toBe(TUNING.OVERDRIVE_MAX_EXTRA_USES - 1);
    expect(overdriveUsesRemaining(habit, 'different-k')).toBe(TUNING.OVERDRIVE_MAX_EXTRA_USES);
  });

  it('never goes negative even if uses recorded somehow exceed the max', () => {
    const habit = makeHabit({ isOverdrive: true, overdrivePeriodKey: 'k', overdriveUsesThisPeriod: 99 });
    expect(overdriveUsesRemaining(habit, 'k')).toBe(0);
  });
});

describe('reviveForGems', () => {
  const fallen = (overrides: Partial<Character> = {}) => makeCharacter({ currentHealth: 0, level: 3, gold: 200, ownedItemIds: ['rusty-blade'], equippedItemIds: ['rusty-blade'], ...overrides });

  it('brings the hero back at half health for REVIVE_GEMS, changing nothing else', () => {
    const character = fallen();
    expect(reviveState(character, REVIVE_GEMS)).toBe('buy');

    const result = reviveForGems(character, REVIVE_GEMS)!;

    expect(result.gemsSpent).toBe(REVIVE_GEMS);
    expect(result.character.currentHealth).toBeCloseTo(effectiveStat(character, 'health') * 0.5, 10);
    expect(result.character.level).toBe(3);
    expect(result.character.gold).toBe(200);
    expect(result.character.equippedItemIds).toEqual(['rusty-blade']);
  });

  it('needs the full price', () => {
    expect(reviveState(fallen(), REVIVE_GEMS - 1)).toBe('short');
    expect(reviveForGems(fallen(), REVIVE_GEMS - 1)).toBeNull();
  });

  it('does nothing for a hero still standing', () => {
    const standing = makeCharacter({ currentHealth: 5 });
    expect(reviveState(standing, 99)).toBe('standing');
    expect(reviveForGems(standing, 99)).toBeNull();
  });

  it('treats health that rounds to 0 as fallen', () => {
    expect(reviveState(fallen({ currentHealth: 0.3 }), REVIVE_GEMS)).toBe('buy');
  });

  it('opens again on every fall against the same boss', () => {
    expect(reviveState(fallen(), REVIVE_GEMS)).toBe('buy');
    const again = { ...reviveForGems(fallen(), REVIVE_GEMS)!.character, currentHealth: 0 };
    expect(reviveState(again, REVIVE_GEMS)).toBe('buy');
    expect(reviveForGems(again, REVIVE_GEMS)).not.toBeNull();
    expect(reviveState(again, REVIVE_GEMS - 1)).toBe('short');
  });

  it('ignores an old save\'s revive mark, and migrateCharacter drops it', () => {
    const old = { ...fallen(), revivedAtBoss: 4 } as Character;
    expect(reviveState(old, REVIVE_GEMS)).toBe('buy');
    expect('revivedAtBoss' in migrateCharacter(old, createRng(1))).toBe(false);
  });
});

describe('resolveBossDefeatIfDead', () => {
  it('the next boss keeps the gap between power and shown number', () => {
    const next = resolveBossDefeatIfDead(makeCharacter(), makeBoss({ index: 7, shownIndex: 10, health: 0 }), createRng(1)).boss;
    expect(next.index).toBe(8);
    expect(bossNumber(next)).toBe(11);
    const plain = resolveBossDefeatIfDead(makeCharacter(), makeBoss({ index: 7, health: 0 }), createRng(1)).boss;
    expect(plain.index).toBe(8);
    expect('shownIndex' in plain).toBe(false);
  });

  it('pays bossGold(slain.index)', () => {
    const result = resolveBossDefeatIfDead(makeCharacter({ gold: 50 }), makeBoss({ index: 3, health: 0 }), createRng(1));
    expect(result.character.gold).toBe(50 + bossGold(3));
    expect(result.goldReward).toBe(bossGold(3));
  });

  it('no gold when the boss lives', () => {
    const result = resolveBossDefeatIfDead(makeCharacter({ gold: 50 }), makeBoss({ health: 1 }), createRng(1));
    expect(result.goldReward).toBe(0);
    expect(result.character.gold).toBe(50);
  });

  it('pays kill EXP at the slayer\'s level, and none for a live boss', () => {
    const character = makeCharacter({ level: 10, exp: 0 });
    const scripted = [0.5];
    const rng = () => scripted.shift() ?? 0.99;
    const result = resolveBossDefeatIfDead(character, makeBoss({ health: 0 }), rng);
    expect(result.expReward).toBeCloseTo(166.4, 10);
    expect(result.character.exp).toBeCloseTo(166.4, 10);
    expect(resolveBossDefeatIfDead(character, makeBoss({ health: 1 }), createRng(1)).expReward).toBe(0);
  });

  it('gives the next boss no hurtPlayer flag', () => {
    const result = resolveBossDefeatIfDead(makeCharacter(), makeBoss({ health: 0, hurtPlayer: true }), createRng(1));
    expect(result.boss.hurtPlayer).toBeUndefined();
  });

  it('is a no-op when boss.health > 0', () => {
    const character = makeCharacter();
    const boss = makeBoss({ health: 1 });
    const rng = createRng(1);

    const result = resolveBossDefeatIfDead(character, boss, rng);

    expect(result.defeated).toBe(false);
    expect(result.levelsGained).toBe(0);
    expect(result.character).toBe(character);
    expect(result.boss).toBe(boss);
    expect(result.itemsDropped).toEqual([]);
  });

  it('grants the correct EXP, drops an item, and spawns the next boss when boss.health <= 0', () => {
    const character = makeCharacter();
    const boss = makeBoss({ index: 3, health: 0 });
    const rng = createRng(1);

    const result = resolveBossDefeatIfDead(character, boss, rng);

    const leveled = addExpAndResolveLevelUps(character, bossExpReward(character.level, createRng(1)));
    expect(result.defeated).toBe(true);
    expect(result.character.level).toBe(leveled.character.level);
    expect(result.character.exp).toBeCloseTo(leveled.character.exp, 10);
    expect(result.levelsGained).toBe(leveled.levelsGained);
    expect(result.boss.index).toBe(4);
    expect(result.itemsDropped).toHaveLength(1); // boss index 3 -> drop-count curve gives 1
    expect(result.character.ownedItemIds).toEqual(result.itemsDropped.map((item) => item.id));
  });

  it('every kill drops at least one item, and pays gold and EXP', () => {
    const character = makeCharacter();
    const boss = makeBoss({ index: 5, health: 0 });
    const rng = () => 0.99;

    const result = resolveBossDefeatIfDead(character, boss, rng);

    expect(result.defeated).toBe(true);
    expect(result.itemsDropped.length).toBeGreaterThanOrEqual(1);
    expect(result.goldReward).toBe(bossGold(5));
    expect(result.expReward).toBeGreaterThan(0);
  });

  it('returns no items dropped once the character already owns the full catalog', () => {
    const character = makeCharacter({ ownedItemIds: ITEM_CATALOG.map((item) => item.id) });
    const boss = makeBoss({ index: 5, health: 0 });

    const result = resolveBossDefeatIfDead(character, boss, createRng(1));

    expect(result.itemsDropped).toEqual([]);
    expect(result.character.ownedItemIds).toHaveLength(ITEM_CATALOG.length);
  });

  it('carries the defeated boss.difficultyModifier forward onto the next boss unchanged', () => {
    const character = makeCharacter();
    const boss = makeBoss({ index: 3, health: 0, difficultyModifier: 1.1 });

    const result = resolveBossDefeatIfDead(character, boss, createRng(1));

    expect(result.boss.difficultyModifier).toBe(1.1);
  });

  it("sizes the next boss's attack with the damped expected-level anchor, so a higher-level player takes a smaller hit as % of max HP", () => {
    const hitPctNextBoss = (level: number) => {
      const character = makeCharacter({ level });
      const result = resolveBossDefeatIfDead(character, makeBoss({ index: 14, health: 0 }), createRng(5));
      return (result.boss.physicalAttack * TUNING.MISS_DAMAGE_FACTOR) / statAtLevel(character.starterStats.health, result.character.level, 'health');
    };
    expect(hitPctNextBoss(25)).toBeLessThan(hitPctNextBoss(10));
  });

  it('treats a tiny positive boss.health that rounds to 0 as defeated', () => {
    const character = makeCharacter();
    const boss = makeBoss({ index: 3, health: 0.3 }); // rounds to 0 on the health bar, but is not literally 0

    const result = resolveBossDefeatIfDead(character, boss, createRng(1));

    expect(result.defeated).toBe(true);
  });
});

describe('deathToll', () => {
  it('takes one level, a tenth of the gold and one item', () => {
    const hero = makeCharacter({ level: 20, gold: 401, ownedItemIds: ['rusty-blade', 'steel-sword'], equippedItemIds: ['rusty-blade', 'steel-sword'] });
    expect(deathToll(hero)).toEqual({ levels: 1, gold: 40, items: 1 });
  });

  it('never takes a hero under level 1, or an item they lack', () => {
    expect(deathToll(makeCharacter({ level: 2 })).levels).toBe(1);
    expect(deathToll(makeCharacter({ level: 1 }))).toEqual({ levels: 0, gold: 0, items: 0 });
  });
});

describe('resolvePlayerDeathIfDead', () => {
  const items = ['rusty-blade', 'steel-sword', 'first-blood'];
  const fallen = (overrides: Partial<Character> = {}) =>
    makeCharacter({
      currentHealth: 0,
      level: 20,
      exp: 50,
      gold: 401,
      ownedItemIds: items,
      equippedItemIds: items,
      doubledItemIds: ['steel-sword'],
      earnedRelicIds: ['first-blood'],
      talents: { might: 3 },
      talentsUnlocked: true,
      questsUnlocked: true,
      slotUpgrades: 2,
      ...overrides,
    });
  const boss12 = makeBoss({ index: 12, health: 40, maxHealth: 900, difficultyModifier: 1.07 });

  it('takes one level, a tenth of the gold and one item, and keeps the rest', () => {
    const result = resolvePlayerDeathIfDead(fallen(), boss12, createRng(1));
    const { character } = result;
    expect(result.died).toBe(true);
    expect(character.level).toBe(19);
    expect(character.exp).toBe(0);
    expect(character.gold).toBe(361);
    expect(character.equippedItemIds).toHaveLength(2);
    expect(character.ownedItemIds).toEqual(character.equippedItemIds);
    expect(result.lostItem).toBeDefined();
    expect(items).toContain(result.lostItem!.id);
    expect(character.equippedItemIds).not.toContain(result.lostItem!.id);
    expect(character.doubledItemIds ?? []).not.toContain(result.lostItem!.id);
    expect(character.currentHealth).toBeCloseTo(effectiveStat(character, 'health'), 6);
    expect(character.deaths).toBe(1);
    expect(character.talents).toEqual({ might: 3 });
    expect(character.talentsUnlocked).toBe(true);
    expect(character.questsUnlocked).toBe(true);
    expect(character.slotUpgrades).toBe(2);
  });

  it('sends a boss three back in power, shown as the same number, at full health', () => {
    const { boss } = resolvePlayerDeathIfDead(fallen(), boss12, createRng(1));
    expect(boss.index).toBe(9);
    expect(bossNumber(boss)).toBe(12);
    expect(boss.health).toBe(boss.maxHealth);
    expect(boss.difficultyModifier).toBe(1.07);
  });

  it('a lost relic can be bought again', () => {
    for (let seed = 0; seed < 40; seed++) {
      const result = resolvePlayerDeathIfDead(fallen(), boss12, createRng(seed));
      if (result.lostItem?.id !== 'first-blood') continue;
      expect(result.character.earnedRelicIds ?? []).not.toContain('first-blood');
      expect(availableRelics(result.character).map((item) => item.id)).toContain('first-blood');
      return;
    }
    throw new Error('no seed lost the relic');
  });

  it('a second death widens the gap by three', () => {
    const first = resolvePlayerDeathIfDead(fallen(), boss12, createRng(1));
    const second = resolvePlayerDeathIfDead({ ...first.character, currentHealth: 0 }, first.boss, createRng(2));
    expect(second.boss.index).toBe(6);
    expect(bossNumber(second.boss)).toBe(12);
    expect(second.character.deaths).toBe(2);
  });

  it('floors at level 1 and boss power 1, with nothing to lose', () => {
    const result = resolvePlayerDeathIfDead(makeCharacter({ currentHealth: 0, level: 2 }), makeBoss({ index: 2 }), createRng(1));
    expect(result.character.level).toBe(1);
    expect(result.character.gold ?? 0).toBe(0);
    expect(result.lostItem).toBeUndefined();
    expect(result.boss.index).toBe(1);
    expect(bossNumber(result.boss)).toBe(2);
    expect(Number.isNaN(result.character.currentHealth)).toBe(false);
  });

  it('is a no-op when currentHealth > 0', () => {
    const character = makeCharacter({ currentHealth: 5 });
    const boss = makeBoss();
    const result = resolvePlayerDeathIfDead(character, boss, createRng(1));
    expect(result.died).toBe(false);
    expect(result.character).toBe(character);
    expect(result.boss).toBe(boss);
  });

  it('treats a tiny positive currentHealth that rounds to 0 as dead', () => {
    expect(resolvePlayerDeathIfDead(makeCharacter({ currentHealth: 0.3 }), makeBoss({ index: 7 }), createRng(1)).died).toBe(true);
  });
});

describe('markFallItem', () => {
  const items = ['rusty-blade', 'steel-sword', 'first-blood'];
  const fallen = (overrides: Partial<Character> = {}) => makeCharacter({ currentHealth: 0, level: 5, ownedItemIds: items, equippedItemIds: items, ...overrides });

  it('picks one worn item at the fall', () => {
    const marked = markFallItem(fallen(), createRng(1));
    expect(items).toContain(marked.fallItemId);
  });

  it('keeps a pick already made, so a reload names the same item', () => {
    const marked = markFallItem(fallen({ fallItemId: 'steel-sword' }), createRng(1));
    expect(marked.fallItemId).toBe('steel-sword');
  });

  it('picks again when the marked item is no longer worn', () => {
    const marked = markFallItem(fallen({ fallItemId: 'gone-item' }), createRng(1));
    expect(items).toContain(marked.fallItemId);
  });

  it('marks nothing for a hero still standing, or wearing nothing', () => {
    expect(markFallItem(fallen({ currentHealth: 5 }), createRng(1)).fallItemId).toBeUndefined();
    expect(markFallItem(fallen({ ownedItemIds: [], equippedItemIds: [] }), createRng(1)).fallItemId).toBeUndefined();
  });

  it('rising takes the marked item, and clears the mark', () => {
    for (const id of items) {
      const result = resolvePlayerDeathIfDead(fallen({ fallItemId: id }), makeBoss({ index: 7 }), createRng(1));
      expect(result.lostItem?.id).toBe(id);
      expect(result.character.equippedItemIds).not.toContain(id);
      expect(result.character.fallItemId).toBeUndefined();
    }
  });

  it('a revive clears the mark, so the next fall picks afresh', () => {
    const revived = reviveForGems(fallen({ fallItemId: 'steel-sword' }), REVIVE_GEMS)!;
    expect(revived.character.fallItemId).toBeUndefined();
    expect(revived.character.equippedItemIds).toEqual(items);
  });
});

describe('chooseHero', () => {
  const skills = () => Array.from({ length: 12 }, (_, i) => makeHabit({ id: `s${i}`, damageType: 'physical', rank: i % 3, streakCount: i }));

  it('keeps the rolled hero and its skills when the pick matches it', () => {
    const character = createCharacter(createRng(3), 'warrior');
    const habits = skills();
    const result = chooseHero(character, habits, 'warrior', createRng(4));
    expect(result.character.starterStats).toEqual(character.starterStats);
    expect(result.character.heroPending).toBe(false);
    expect(result.habits).toBe(habits);
  });

  it('rolls another pick\'s split and true damage, keeping health and healing', () => {
    const character = { ...createCharacter(createRng(3), 'warrior'), currentHealth: 900 };
    const result = chooseHero(character, [], 'ranger', createRng(4));
    expect(heroClassFor(result.character)).toBe('ranger');
    expect(result.character.starterStats.trueDamage).toBeGreaterThan(TUNING.BASE_STATS.trueDamage * 1.1);
    expect(result.character.starterStats.health).toBe(character.starterStats.health);
    expect(result.character.starterStats.healing).toBe(character.starterStats.healing);
    expect(result.character.currentHealth).toBe(900);
    expect(result.character.heroPending).toBe(false);
  });

  it('re-rolls the skills\' damage types for another hero, keeping ranks and streaks', () => {
    const habits = skills();
    const result = chooseHero(createCharacter(createRng(3), 'warrior'), habits, 'cleric', createRng(4));
    expect(result.habits.map((h) => [h.id, h.rank, h.streakCount])).toEqual(habits.map((h) => [h.id, h.rank, h.streakCount]));
    expect(result.habits.some((h) => h.damageType !== 'physical')).toBe(true);
  });

  it('equips one of the picked hero\'s starter items, each of them in turn', () => {
    for (const heroClass of HERO_CLASSES) {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 20; seed++) {
        const { character } = chooseHero(createCharacter(createRng(3), 'warrior'), [], heroClass, createRng(seed));
        expect(character.ownedItemIds).toHaveLength(1);
        expect(character.equippedItemIds).toEqual(character.ownedItemIds);
        seen.add(character.ownedItemIds[0]);
      }
      expect([...seen].sort()).toEqual([...STARTER_ITEMS[heroClass]].sort());
    }
  });

  it('changes nothing for a run not waiting on a pick (a save from before it)', () => {
    const character = { ...createCharacter(createRng(3), 'warrior'), heroPending: undefined };
    const habits = skills();
    const result = chooseHero(character, habits, 'cleric', createRng(4));
    expect(result.character).toBe(character);
    expect(result.habits).toBe(habits);
  });
});

describe('activeWoundsEffect / healingMultiplier', () => {
  function makeWounds(overrides: Partial<WoundsStatusEffect> = {}): WoundsStatusEffect {
    return { type: 'wounds', appliedDayKey: '2026-01-01', durationDays: 2, effectRate: 0.5, ...overrides };
  }

  it('is undefined/1 when the character has no status effects', () => {
    const character = makeCharacter();
    expect(activeWoundsEffect(character, '2026-01-01')).toBeUndefined();
    expect(healingMultiplier(character, '2026-01-01')).toBe(1);
  });

  it('is active on the day it was applied and until durationDays have fully elapsed', () => {
    const wounds = makeWounds({ appliedDayKey: '2026-01-01', durationDays: 2 });
    const character = makeCharacter({ statusEffects: [wounds] });

    expect(activeWoundsEffect(character, '2026-01-01')).toEqual(wounds); // day 0
    expect(activeWoundsEffect(character, '2026-01-02')).toEqual(wounds); // day 1, still < 2
    expect(healingMultiplier(character, '2026-01-02')).toBe(0.5);
  });

  it('expires once durationDays have fully elapsed', () => {
    const wounds = makeWounds({ appliedDayKey: '2026-01-01', durationDays: 2 });
    const character = makeCharacter({ statusEffects: [wounds] });

    expect(activeWoundsEffect(character, '2026-01-03')).toBeUndefined(); // day 2 == durationDays -> expired
    expect(healingMultiplier(character, '2026-01-03')).toBe(1);
  });
});

describe('missHabit — no Wounds from boss hits', () => {
  it('never applies Wounds on a miss, even for a boss saved with the old Wounds ability', () => {
    const boss = { ...makeBoss({ physicalAttack: 20, magicAttack: 20 }), woundsAbility: { hitChance: 1, durationDays: 2, effectRate: 0.5 } } as Boss;
    const result = missHabit(makeCharacter(), makeHabit(), boss, DAY_KEY, () => 0);
    expect(result.character.statusEffects ?? []).toEqual([]);
    expect('woundsApplied' in result).toBe(false);
  });
});

describe('completeHabit — healing reduced by an active Wounds effect', () => {
  it('multiplies healing by effectRate while Wounds is active', () => {
    const wounds: WoundsStatusEffect = { type: 'wounds', appliedDayKey: '2026-01-01', durationDays: 2, effectRate: 0.5 };
    const character = makeCharacter({ currentHealth: 1, statusEffects: [wounds] });
    const habit = makeHabit({ damageType: 'healing', streakCount: 0 });
    const boss = makeBoss();

    const result = completeHabit(character, habit, [habit], boss, '2026-01-02', noCritRng); // still active

    const statValue = statAtLevel(character.starterStats.healing, character.level, 'healing');
    const expectedFullHeal = statValue * unrankedMultiplier(0);
    expect(result.character.currentHealth).toBeCloseTo(1 + expectedFullHeal * 0.5, 10);
  });

  it('heals at full strength once the Wounds effect has expired', () => {
    const wounds: WoundsStatusEffect = { type: 'wounds', appliedDayKey: '2026-01-01', durationDays: 1, effectRate: 0.5 };
    const character = makeCharacter({ currentHealth: 1, statusEffects: [wounds] });
    const habit = makeHabit({ damageType: 'healing', streakCount: 0 });
    const boss = makeBoss();

    const result = completeHabit(character, habit, [habit], boss, '2026-01-03', noCritRng); // expired

    const statValue = statAtLevel(character.starterStats.healing, character.level, 'healing');
    const expectedFullHeal = statValue * unrankedMultiplier(0);
    expect(result.character.currentHealth).toBeCloseTo(1 + expectedFullHeal, 10);
  });

  it('cuts lifesteal by effectRate too', () => {
    const wounds: WoundsStatusEffect = { type: 'wounds', appliedDayKey: '2026-01-01', durationDays: 2, effectRate: 0.5 };
    const character = makeCharacter({ currentHealth: 1, ownedItemIds: ['vampiric-fang'], equippedItemIds: ['vampiric-fang'], statusEffects: [wounds] });
    const habit = makeHabit({ damageType: 'physical' });
    const boss = makeBoss({ armor: 0, health: 1000 });

    const result = completeHabit(character, habit, [habit], boss, '2026-01-02', noCritRng); // still active

    const expectedHeal = (result.damageDealt ?? 0) * 0.03 * 0.5; // vampiric-fang: +3% lifesteal, halved
    expect(result.lifestealHealed).toBeCloseTo(expectedHeal, 10);
    expect(result.character.currentHealth).toBeCloseTo(1 + expectedHeal, 10);
  });
});

describe('habitDamageBreakdown — weekly bonus', () => {
  it('keeps the weekly bonus out of baseDamage, folded only into effectiveDamage', () => {
    const character = makeCharacter();
    const daily = makeHabit({ period: 'daily', damageType: 'physical', streakCount: 0 });
    const weekly = makeHabit({ period: 'weekly', damageType: 'physical', streakCount: 0 });

    const dailyBreakdown = habitDamageBreakdown(character, daily, [daily]);
    const weeklyBreakdown = habitDamageBreakdown(character, weekly, [weekly]);

    // Both hit for the same full stat — the weekly bonus must show up as its
    // own multiplier, not as a bigger baseDamage.
    expect(weeklyBreakdown.baseDamage).toBeCloseTo(dailyBreakdown.baseDamage, 10);
    expect(dailyBreakdown.weeklyMultiplier).toBe(1);
    expect(weeklyBreakdown.weeklyMultiplier).toBe(TUNING.WEEKLY_BONUS_MULTIPLIER);
    expect(weeklyBreakdown.effectiveDamage).toBeCloseTo(dailyBreakdown.effectiveDamage * TUNING.WEEKLY_BONUS_MULTIPLIER, 10);
  });
});

describe('expectedMediumDailyDamage', () => {
  it('is the raw stat times the item multiplier, whatever habits exist', () => {
    const character = makeCharacter({ level: 4, equippedItemIds: ['serrated-ripper'] });
    const expected =
      (statAtLevel(character.starterStats.physicalDamage, character.level, 'physicalDamage') + itemFlatBonus(character, 'physicalDamage')) *
      itemStatMultiplier(character, 'physicalDamage');
    expect(expectedMediumDailyDamage(character, 'physical')).toBeCloseTo(expected, 10);
  });
});

describe('completeHabit — item effects', () => {
  const E = TUNING.ITEM_EFFECTS;
  const NO_RESIST = { armor: 0, magicResist: 0 };
  function hit(equipped: string[], habit: Partial<Habit>, boss: Partial<Boss>, rng = noCritRng, character: Partial<Character> = {}) {
    return completeHabit(
      makeCharacter({ equippedItemIds: equipped, ...character }),
      makeHabit(habit),
      [makeHabit(habit)],
      makeBoss({ ...NO_RESIST, maxHealth: 100000, health: 100000, ...boss }),
      DAY_KEY,
      rng,
    );
  }

  it('Godslayer deals ×1.3 while the boss is above 75% health', () => {
    const full = hit(['godslayer-greatblade'], {}, { health: 100000 }).damageDealt ?? 0;
    const half = hit(['godslayer-greatblade'], {}, { health: 50000 }).damageDealt ?? 0;
    expect(full / half).toBeCloseTo(E.GIANTSLAYER_MULTIPLIER, 10);
  });

  it("Headsman's Mark deals ×1.5 to a boss below 25% health", () => {
    const low = hit(['headsmans-mark'], {}, { health: 20000 }).damageDealt ?? 0;
    const half = hit(['headsmans-mark'], {}, { health: 50000 }).damageDealt ?? 0;
    expect(low / half).toBeCloseTo(E.HEADSMAN_MULTIPLIER, 10);
  });

  it('Moonwell makes a weekly skill hit ×2 and leaves dailies alone', () => {
    const weeklyWith = hit(['moonwell'], { period: 'weekly' }, {}).damageDealt ?? 0;
    const weeklyWithout = hit([], { period: 'weekly' }, {}).damageDealt ?? 0;
    expect(weeklyWith / weeklyWithout).toBeCloseTo(E.MOONWELL_MULTIPLIER, 10);
    expect(hit(['moonwell'], {}, {}).damageDealt).toBeCloseTo(hit([], {}, {}).damageDealt ?? 0, 10);
  });

  it('Spellweave grows magic damage with each skill used today and counts this one', () => {
    const fresh = hit(['runeforged-spellblade'], { damageType: 'magic' }, {});
    const third = hit(['runeforged-spellblade'], { damageType: 'magic' }, {}, noCritRng, { spellweave: { dayKey: DAY_KEY, count: 2 } });
    expect((third.damageDealt ?? 0) / (fresh.damageDealt ?? 0)).toBeCloseTo(1 + 2 * E.SPELLWEAVE_PER_SKILL, 10);
    expect(third.character.spellweave).toEqual({ dayKey: DAY_KEY, count: 3 });
    const staleDay = hit(['runeforged-spellblade'], { damageType: 'magic' }, {}, noCritRng, { spellweave: { dayKey: '2025-12-31', count: 4 } });
    expect(staleDay.damageDealt).toBeCloseTo(fresh.damageDealt ?? 0, 10);
  });

  it("Spellweave doesn't count a physical skill", () => {
    const physical = hit(['runeforged-spellblade'], { damageType: 'physical' }, {}, noCritRng, { spellweave: { dayKey: DAY_KEY, count: 2 } });
    expect(physical.character.spellweave).toEqual({ dayKey: DAY_KEY, count: 2 });
  });

  it('Void Longbow counts a crit toward later hits, and only a crit', () => {
    const crit = hit(['void-arbalest'], {}, {}, alwaysCritRng);
    expect(crit.wasCrit).toBe(true);
    expect(crit.character.critStreak).toEqual({ dayKey: DAY_KEY, count: 1 });
    const plain = hit(['void-arbalest'], {}, {}, noCritRng);
    expect(plain.wasCrit).toBe(false);
    expect(plain.character.critStreak).toBeUndefined();
  });

  it('Temperance Seal makes a resisted bad skill hit ×1.5', () => {
    const bad = hit(['temperance-seal'], { isBad: true }, {}).damageDealt ?? 0;
    const good = hit(['temperance-seal'], {}, {}).damageDealt ?? 0;
    expect(bad / good).toBeCloseTo(E.TEMPERANCE_MULTIPLIER, 10);
  });

  it("Voidcaller's Scepter makes magic crits deal ×3", () => {
    const crit = hit(['voidcallers-scepter'], { damageType: 'magic' }, {}, alwaysCritRng).damageDealt ?? 0;
    const plain = hit(['voidcallers-scepter'], { damageType: 'magic' }, {}).damageDealt ?? 0;
    expect(crit / plain).toBeCloseTo(E.VOID_CRIT_MULTIPLIER, 10);
  });

  it('First Blood crits the first hit on a boss, and only the first', () => {
    const first = hit(['first-blood'], {}, {});
    expect(first.wasCrit).toBe(true);
    expect(first.boss.playerHasHit).toBe(true);
    const second = completeHabit(first.character, makeHabit(), [makeHabit()], first.boss, DAY_KEY, noCritRng);
    expect(second.wasCrit).toBe(false);
  });

  it("Starfall crits the day's first magic skill and stamps the day", () => {
    const first = hit(['starfall-staff'], { damageType: 'magic' }, { playerHasHit: true });
    expect(first.wasCrit).toBe(true);
    expect(first.character.effectDayKeys?.starfall).toBe(DAY_KEY);
    const second = completeHabit(first.character, makeHabit({ damageType: 'magic' }), [makeHabit({ damageType: 'magic' })], first.boss, DAY_KEY, noCritRng);
    expect(second.wasCrit).toBe(false);
    expect(hit(['starfall-staff'], { damageType: 'physical' }, { playerHasHit: true }).character.effectDayKeys).toBeUndefined();
  });

  it('Prism hits ×1.5 on the first physical hit of the day, stamps it, and a magic hit after still gets it', () => {
    const first = hit(['prism-epic'], { damageType: 'physical' }, { playerHasHit: true });
    expect(first.character.effectDayKeys?.prismPhysical).toBe(DAY_KEY);
    const second = completeHabit(first.character, makeHabit({ damageType: 'physical' }), [makeHabit({ damageType: 'physical' })], first.boss, DAY_KEY, noCritRng);
    expect((first.damageDealt ?? 0) / (second.damageDealt ?? 0)).toBeCloseTo(E.PRISM_FIRST_HIT_MULTIPLIER, 6);
    expect(second.character.effectDayKeys?.prismPhysical).toBe(DAY_KEY);
    const magic = completeHabit(second.character, makeHabit({ damageType: 'magic' }), [makeHabit({ damageType: 'magic' })], second.boss, DAY_KEY, noCritRng);
    expect(magic.character.effectDayKeys?.prismMagic).toBe(DAY_KEY);
  });

  it('Prism counts an Overdrive use as the first hit of its type', () => {
    const habit = makeHabit({ isOverdrive: true, damageType: 'physical' });
    const boss = makeBoss({ ...NO_RESIST, maxHealth: 100000, health: 100000 });
    const character = makeCharacter({ equippedItemIds: ['prism-epic'] });
    const used = overdriveHabit(character, habit, [habit], boss, DAY_KEY, DAY_KEY, noCritRng);
    expect(used.character.effectDayKeys?.prismPhysical).toBe(DAY_KEY);
  });

  it("Hunter's Eye crits ignore armor", () => {
    const armored = hit(['hunters-eye'], {}, { armor: 1000 }, alwaysCritRng).damageDealt ?? 0;
    const bare = hit(['hunters-eye'], {}, { armor: 0 }, alwaysCritRng).damageDealt ?? 0;
    expect(armored).toBeCloseTo(bare, 10);
    expect(hit(['hunters-eye'], {}, { armor: 1000 }).damageDealt ?? 0).toBeLessThan(hit(['hunters-eye'], {}, { armor: 0 }).damageDealt ?? 0);
  });

  it('Dynamo Core makes an Overdrive use deal full damage', () => {
    const habit = makeHabit({ isOverdrive: true });
    const boss = makeBoss({ ...NO_RESIST, maxHealth: 100000, health: 100000 });
    const character = makeCharacter({ equippedItemIds: ['dynamo-core'] });
    const normal = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng).damageDealt ?? 0;
    const overdrive = overdriveHabit(character, habit, [habit], boss, DAY_KEY, DAY_KEY, noCritRng).damageDealt ?? 0;
    expect(overdrive).toBeCloseTo(normal, 10);
    const without = overdriveHabit(makeCharacter(), habit, [habit], boss, DAY_KEY, DAY_KEY, noCritRng).damageDealt ?? 0;
    expect(without / (completeHabit(makeCharacter(), habit, [habit], boss, DAY_KEY, noCritRng).damageDealt ?? 1)).toBeCloseTo(TUNING.OVERDRIVE_DAMAGE_FACTOR, 10);
  });

  it('Standard of Endurance doubles streak-milestone EXP', () => {
    expect(hit(['banner-of-endurance'], { streakCount: 4 }, {}).milestoneExp).toBe(MILESTONE_EXP[5] * E.BANNER_MILESTONE_MULTIPLIER);
    expect(hit([], { streakCount: 4 }, {}).milestoneExp).toBe(MILESTONE_EXP[5]);
  });

  it('Null Mirror blocks boss reflect', () => {
    const result = hit(['null-mirror'], {}, { reflectDayKey: DAY_KEY });
    expect(result.reflectedDamage).toBeUndefined();
    expect(result.character.currentHealth).toBe(50);
  });

  it('Bloodthorn Blade crits heal 5% of max health', () => {
    const result = hit(['bloodthorn-blade'], {}, {}, alwaysCritRng, { currentHealth: 1 });
    const character = makeCharacter({ equippedItemIds: ['bloodthorn-blade'] });
    const expected = 1 + effectiveStat(character, 'health') * (E.BLOODTHORN_CRIT_HEAL_PCT / 100);
    expect(result.character.currentHealth).toBeCloseTo(expected, 10);
  });

  it("Bloodthorn Blade's crit heal is reported apart from lifesteal", () => {
    const result = hit(['bloodthorn-blade'], {}, {}, alwaysCritRng, { currentHealth: 1 });
    const character = makeCharacter({ equippedItemIds: ['bloodthorn-blade'] });
    expect(result.critHealed).toBeCloseTo(effectiveStat(character, 'health') * (E.BLOODTHORN_CRIT_HEAL_PCT / 100), 10);
    expect(result.lifestealHealed).toBeUndefined();
  });

  it("Wounds halve Bloodthorn Blade's crit heal, like any heal", () => {
    const wounds: WoundsStatusEffect = { type: 'wounds', appliedDayKey: DAY_KEY, durationDays: 2, effectRate: 0.5 };
    const result = hit(['bloodthorn-blade'], {}, {}, alwaysCritRng, { currentHealth: 1, statusEffects: [wounds] });
    const character = makeCharacter({ equippedItemIds: ['bloodthorn-blade'] });
    const expected = 1 + effectiveStat(character, 'health') * (E.BLOODTHORN_CRIT_HEAL_PCT / 100) * 0.5;
    expect(result.character.currentHealth).toBeCloseTo(expected, 10);
  });

  it("Titan's Lifeblood heals ×1.5 while below half health", () => {
    const low = hit(['titans-lifeblood'], { damageType: 'healing' }, {}, noCritRng, { currentHealth: 10 });
    const high = hit(['titans-lifeblood'], { damageType: 'healing' }, {}, noCritRng, { currentHealth: 40 });
    expect((low.character.currentHealth - 10) / (high.character.currentHealth - 40)).toBeCloseTo(E.TITANS_MENDING_MULTIPLIER, 10);
  });

  it('Censer of Wrath makes a heal also hit the boss for half, even at full health', () => {
    const character = makeCharacter({ equippedItemIds: ['censer-of-wrath'] });
    const habit = makeHabit({ damageType: 'healing' });
    const boss = makeBoss({ health: 100 });
    const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
    const healAmount = statAtLevel(character.starterStats.healing, 1, 'healing') * itemStatMultiplier(character, 'healing');
    expect(result.damageDealt).toBeCloseTo(healAmount * E.CENSER_DAMAGE_FRACTION, 10);
    expect(result.boss.health).toBeCloseTo(100 - healAmount * E.CENSER_DAMAGE_FRACTION, 10);
  });

  describe('Wellspring Crown', () => {
    const habit = makeHabit({ damageType: 'healing' });
    const healOf = (character: Character) => statAtLevel(character.starterStats.healing, 1, 'healing') * itemStatMultiplier(character, 'healing');

    it('turns only the overhealing into true damage', () => {
      const base = makeCharacter({ equippedItemIds: ['wellspring-crown'] });
      const maxHealth = effectiveStat(base, 'health');
      const character = { ...base, currentHealth: maxHealth - 2 };
      const result = completeHabit(character, habit, [habit], makeBoss({ health: 100000 }), DAY_KEY, noCritRng);
      expect(result.character.currentHealth).toBeCloseTo(maxHealth, 10);
      expect(result.damageDealt).toBeCloseTo(healOf(character) - 2, 10);
      expect(result.boss.health).toBeCloseTo(100000 - (healOf(character) - 2), 10);
    });

    it('deals nothing when the heal fits under max health', () => {
      const character = makeCharacter({ equippedItemIds: ['wellspring-crown'], currentHealth: 1 });
      const boss = makeBoss({ health: 100000 });
      const result = completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng);
      expect(result.damageDealt).toBeUndefined();
      expect(result.boss.health).toBe(100000);
    });

    it('stacks with Censer of Wrath at full health', () => {
      const base = makeCharacter({ equippedItemIds: ['wellspring-crown', 'censer-of-wrath'] });
      const character = { ...base, currentHealth: effectiveStat(base, 'health') };
      const result = completeHabit(character, habit, [habit], makeBoss({ health: 100000 }), DAY_KEY, noCritRng);
      expect(result.damageDealt).toBeCloseTo(healOf(character) * (1 + E.CENSER_DAMAGE_FRACTION), 10);
    });
  });

  it('records overkill on a killing blow', () => {
    const result = hit([], {}, { health: 5 });
    expect(result.boss.health).toBe(0);
    expect(result.boss.overkill).toBeCloseTo((result.damageDealt ?? 0) - 5, 10);
  });

  it('habitDamageBreakdown folds the effect multiplier into its preview', () => {
    const character = makeCharacter({ equippedItemIds: ['godslayer-greatblade'] });
    const habit = makeHabit();
    const boss = makeBoss({ ...NO_RESIST });
    const breakdown = habitDamageBreakdown(character, habit, [habit], boss, DAY_KEY);
    expect(breakdown.effectMultiplier).toBe(E.GIANTSLAYER_MULTIPLIER);
    expect(breakdown.effectiveDamage).toBeCloseTo(completeHabit(character, habit, [habit], boss, DAY_KEY, noCritRng).damageDealt ?? 0, 10);
  });
});

describe('missHabit — item effects', () => {
  const E = TUNING.ITEM_EFFECTS;
  const forcePhysicalNoCrit = () => 0.4; // < 0.5 picks 'physical'; beats critChance 0

  it('Bloodbound Carapace stops boss lifesteal', () => {
    const boss = makeBoss({ lifestealPct: 1, maxHealth: 1000, health: 100 });
    const result = missHabit(makeCharacter({ currentHealth: 1000, equippedItemIds: ['bloodbound-carapace'] }), makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit);
    expect(result.bossLifestealHealed).toBeUndefined();
    expect(result.boss.health).toBe(100);
  });

  it('Dawnguard Helm halves the first hit each day only', () => {
    const boss = makeBoss({ physicalAttack: 1000 });
    const character = makeCharacter({ currentHealth: 100000, equippedItemIds: ['dawnguard-helm'] });
    const first = missHabit(character, makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit);
    const second = missHabit(first.character, makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit);
    const firstDamage = character.currentHealth - first.character.currentHealth;
    const secondDamage = first.character.currentHealth - second.character.currentHealth;
    // The second hit is also the day's second, so the falloff softens it too.
    expect(firstDamage / secondDamage).toBeCloseTo(E.DAWNGUARD_FACTOR / TUNING.MISS_DAMAGE_FALLOFF, 10);
    const nextDay = missHabit(second.character, makeHabit(), boss, '2026-01-02', forcePhysicalNoCrit);
    expect((second.character.currentHealth - nextDay.character.currentHealth) / secondDamage).toBeCloseTo(E.DAWNGUARD_FACTOR / TUNING.MISS_DAMAGE_FALLOFF, 10);
  });
});

describe('resolveBossDefeatIfDead — item effects', () => {
  const E = TUNING.ITEM_EFFECTS;

  it('Soul Lantern heals 30% of max health when a boss falls', () => {
    const character = makeCharacter({ currentHealth: 10, equippedItemIds: ['soul-lantern'] });
    const result = resolveBossDefeatIfDead(character, makeBoss({ health: 0 }), createRng(1));
    const lantern = (effectiveStat(result.character, 'health') * E.SOUL_LANTERN_HEAL_PCT) / 100;
    // Dragonscale Shield matches the Lantern's +20% health, so any other heal on a kill comes out the same.
    const without = resolveBossDefeatIfDead(makeCharacter({ currentHealth: 10, equippedItemIds: ['dragons-heart'] }), makeBoss({ health: 0 }), createRng(1));
    expect(result.itemHealed).toBeCloseTo(lantern, 10);
    expect(result.character.currentHealth).toBeCloseTo(without.character.currentHealth + lantern, 5);
    expect(without.itemHealed).toBeUndefined();
  });

  it('Echoing Scythe carries overkill into the next boss', () => {
    const withBlade = resolveBossDefeatIfDead(makeCharacter({ equippedItemIds: ['echoing-blade'] }), makeBoss({ health: 0, overkill: 50 }), createRng(1));
    const without = resolveBossDefeatIfDead(makeCharacter(), makeBoss({ health: 0, overkill: 50 }), createRng(1));
    expect(withBlade.boss.health).toBeCloseTo(withBlade.boss.maxHealth - 50, 10);
    expect(without.boss.health).toBe(without.boss.maxHealth);
  });

  it('Echoing Scythe never kills the next boss outright, however big the overkill', () => {
    const result = resolveBossDefeatIfDead(makeCharacter({ equippedItemIds: ['echoing-blade'] }), makeBoss({ health: 0, overkill: 1e12 }), createRng(1));
    expect(result.defeated).toBe(true);
    expect(result.boss.index).toBe(2);
    expect(result.boss.health).toBe(1);
  });
});

describe('boss skill effects in combat', () => {
  const blind = { type: 'blind' as const, appliedDayKey: DAY_KEY, durationDays: 2 };
  const sunder = { type: 'sunder' as const, appliedDayKey: DAY_KEY, durationDays: 2 };
  const sever = { type: 'sever' as const, appliedDayKey: DAY_KEY, durationDays: 2 };
  const forcePhysicalNoCrit = () => 0.4; // < 0.5 picks 'physical'; beats critChance 0

  it('Blind drops crit chance to 0, but only when a day key is given', () => {
    const character = makeCharacter({ critChance: 0.3, statusEffects: [blind] });
    expect(effectiveCritChance(character, DAY_KEY)).toBe(0);
    expect(effectiveCritChance(character)).toBeCloseTo(0.3, 10);
  });

  it('Blind stops rolled crits', () => {
    const character = makeCharacter({ critChance: 0.5, statusEffects: [blind] });
    const habit = makeHabit();
    const result = completeHabit(character, habit, [habit], makeBoss({ health: 500, maxHealth: 500, playerHasHit: true }), DAY_KEY, alwaysCritRng);
    expect(result.wasCrit).toBe(false);
  });

  it('Blind still lets First Blood force a crit on the first hit', () => {
    const character = makeCharacter({ statusEffects: [blind], ownedItemIds: ['first-blood'], equippedItemIds: ['first-blood'] });
    const habit = makeHabit();
    const result = completeHabit(character, habit, [habit], makeBoss({ health: 500, maxHealth: 500 }), DAY_KEY, noCritRng);
    expect(result.wasCrit).toBe(true);
  });

  it('Sever stops lifesteal', () => {
    const character = makeCharacter({ currentHealth: 1, equippedItemIds: ['vampiric-fang'], statusEffects: [sever] });
    const habit = makeHabit();
    const result = completeHabit(character, habit, [habit], makeBoss({ armor: 0, health: 1000 }), DAY_KEY, noCritRng);
    expect(result.damageDealt).toBeGreaterThan(0);
    expect(result.lifestealHealed).toBeUndefined();
    expect(result.character.currentHealth).toBe(1);
  });

  it("Sever leaves Bloodcrystal's crit heal, which isn't lifesteal", () => {
    const character = makeCharacter({ currentHealth: 1, equippedItemIds: ['bloodthorn-blade'], statusEffects: [sever] });
    const habit = makeHabit();
    const result = completeHabit(character, habit, [habit], makeBoss({ health: 1000, playerHasHit: true }), DAY_KEY, alwaysCritRng);
    expect(result.character.currentHealth).toBeCloseTo(1 + effectiveStat(character, 'health') * (TUNING.ITEM_EFFECTS.BLOODTHORN_CRIT_HEAL_PCT / 100), 10);
  });

  it('Sunder halves the armor a miss is mitigated by', () => {
    const boss = makeBoss({ physicalAttack: 400 });
    const sundered = missHabit(
      makeCharacter({ currentHealth: 1000, equippedItemIds: ['executioners-axe'], statusEffects: [sunder] }), // 150 armor, halved
      makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit,
    );
    const halfArmor = missHabit(makeCharacter({ currentHealth: 1000, equippedItemIds: ['iron-buckler'] }), makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit); // 75 armor
    expect(1000 - sundered.character.currentHealth).toBeCloseTo(1000 - halfArmor.character.currentHealth, 10);
  });

  it('Bloodlust heals the boss 3% of its max HP per hit, on top of its lifesteal', () => {
    const boss = makeBoss({ maxHealth: 1000, health: 500, lifestealPct: 0.1, bloodlustDayKey: DAY_KEY });
    const result = missHabit(makeCharacter({ currentHealth: 1000 }), makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit);
    const dealt = 1000 - result.character.currentHealth;
    expect(result.boss.health).toBeCloseTo(500 + dealt * 0.1 + 30, 10);
    expect(result.bossLifestealHealed).toBeCloseTo(dealt * 0.1 + 30, 10);
  });

  it('Bloodlust heals no more than to full', () => {
    const boss = makeBoss({ maxHealth: 1000, health: 990, bloodlustDayKey: DAY_KEY });
    expect(missHabit(makeCharacter({ currentHealth: 1000 }), makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit).boss.health).toBe(1000);
  });

  it('Bloodbound Carapace blocks the Bloodlust heal too', () => {
    const boss = makeBoss({ maxHealth: 1000, health: 500, bloodlustDayKey: DAY_KEY });
    const result = missHabit(makeCharacter({ currentHealth: 1000, equippedItemIds: ['bloodbound-carapace'] }), makeHabit(), boss, DAY_KEY, forcePhysicalNoCrit);
    expect(result.boss.health).toBe(500);
    expect(result.bossLifestealHealed).toBeUndefined();
  });

  it('Bloodlust has worn off two days later', () => {
    const boss = makeBoss({ maxHealth: 1000, health: 500, bloodlustDayKey: DAY_KEY });
    expect(missHabit(makeCharacter({ currentHealth: 1000 }), makeHabit(), boss, '2026-01-03', forcePhysicalNoCrit).boss.health).toBe(500);
  });
});

describe('the Toll mark in combat', () => {
  it('a marked check deals twice', () => {
    const boss = makeBoss({ maxHealth: 100000, health: 100000 });
    const habit = makeHabit();
    const plain = completeHabit(makeCharacter(), habit, [habit], boss, DAY_KEY, noCritRng, { markFactor: 1 });
    const marked = completeHabit(makeCharacter(), habit, [habit], boss, DAY_KEY, noCritRng, { markFactor: 2 });
    expect(marked.damageDealt).toBeCloseTo(plain.damageDealt! * 2);
  });

  it('a marked healing check heals twice', () => {
    const habit = makeHabit({ damageType: 'healing' });
    const hurt = makeCharacter({ currentHealth: 1 });
    const plain = completeHabit(hurt, habit, [habit], makeBoss(), DAY_KEY, noCritRng);
    const marked = completeHabit(hurt, habit, [habit], makeBoss(), DAY_KEY, noCritRng, { markFactor: 2 });
    expect(marked.character.currentHealth - 1).toBeCloseTo((plain.character.currentHealth - 1) * 2);
  });

  it('a marked miss hits twice', () => {
    const hero = makeCharacter({ currentHealth: 50 });
    const habit = makeHabit();
    const plain = missHabit(hero, habit, makeBoss(), DAY_KEY, noCritRng);
    const marked = missHabit(hero, habit, makeBoss(), DAY_KEY, noCritRng, undefined, 2);
    expect(50 - marked.character.currentHealth).toBeCloseTo((50 - plain.character.currentHealth) * 2);
  });
});
