// @vitest-environment jsdom
//
// Store/persistence smoke test (task-5-brief.md step 7). This is the only
// test file in this task that needs a DOM `localStorage` — everything else
// in the project runs under the default `node` environment, so this file
// overrides it via the docblock above.

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bossBaseHealth, createCharacter, createHabit, createRng, generateBoss, STARTING_GEMS, TRIAL_SETS } from '../game-engine';
import { TUNING } from '../game-engine/constants/tuning';
import { useAccountStore } from './accountStore';
import { RUNS_KEY } from './highScoreStore';
import { initializeStores } from './index';
import { CURRENT_SCHEMA_VERSION, STORAGE_KEY } from './plugins/saveState';

describe('store persistence smoke test', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hydrates fresh state and debounce-writes SaveStateV5 to localStorage on any store mutation', () => {
    const { characterStore } = initializeStores();

    // Fresh bootstrap, no save yet — nothing written until a mutation happens.
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    characterStore.character.exp += 10;

    // Debounced — not written synchronously.
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    vi.advanceTimersByTime(300);

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();

    const parsed = JSON.parse(raw as string);
    expect(parsed.schemaVersion).toBe(5);
    expect(parsed.character.exp).toBe(characterStore.character.exp);
    expect(parsed.boss).toBeDefined();
    expect(parsed.habits).toEqual([]);
    expect(parsed.quests).toEqual([]);
  });

  it('persists a one-time hydration migration (applyDamagePoolRebalance) without requiring a later, unrelated mutation', () => {
    // Regression test for a real bug caught while verifying the migration
    // live: setupPersistence used to be wired up AFTER initFromSave, so the
    // migration's own mutation was invisible to the debounced writer until
    // some later, unrelated mutation happened. A player who loaded the app
    // and closed the tab immediately would never persist the migration,
    // and it would silently re-apply (re-cutting the stats again) next load.
    const rng = createRng(1);
    const character = { ...createCharacter(rng), damagePoolRebalanceApplied: undefined };
    const preRebalanceSave = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      character,
      boss: generateBoss(1, rng),
      habits: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(preRebalanceSave));

    initializeStores();

    // No further mutation performed here — just the hydration itself.
    vi.advanceTimersByTime(300);

    const raw = localStorage.getItem(STORAGE_KEY);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw as string);
    const factor = 1 - TUNING.ONE_TIME_DAMAGE_POOL_REBALANCE_PCT / 100;
    expect(parsed.character.starterStats.physicalDamage).toBeCloseTo(character.starterStats.physicalDamage * factor, 10);
    expect(parsed.character.starterStats.trueDamage).toBe(character.starterStats.trueDamage); // exempt, unchanged
    expect(parsed.character.damagePoolRebalanceApplied).toBe(true);
  });

  it('eases a saved rare boss\'s attack once, persisted, and never again on a reload', () => {
    const rng = createRng(1);
    const character = { ...createCharacter(rng), bossAttackEaseApplied: undefined };
    const boss = { ...generateBoss(24, rng), personality: 'brute5x' as const, physicalAttack: 1000 };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss, habits: [] }));

    initializeStores();
    vi.advanceTimersByTime(300);

    const first = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(first.boss.physicalAttack).toBeCloseTo(700, 6);
    expect(first.character.bossAttackEaseApplied).toBe(true);

    setActivePinia(createPinia());
    initializeStores();
    vi.advanceTimersByTime(300);

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).boss.physicalAttack).toBeCloseTo(700, 6);
  });

  it('applies the rank rebalance once, persisted, and never again on a reload', () => {
    const rng = createRng(1);
    const character = { ...createCharacter(rng), rankRebalanceApplied: undefined };
    const boss = generateBoss(24, rng);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss, habits: [] }));

    initializeStores();
    vi.advanceTimersByTime(300);

    const factor = bossBaseHealth(24) / (TUNING.BASE_BOSS_HEALTH * Math.pow(TUNING.LEGACY_BOSS_HEALTH_GROWTH_RATE, 23));
    const first = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(first.character.starterStats.physicalDamage).toBeCloseTo(character.starterStats.physicalDamage * 0.6, 10);
    expect(first.character.starterStats.trueDamage).toBeCloseTo(character.starterStats.trueDamage * 0.6, 10);
    expect(first.character.rankRebalanceApplied).toBe(true);
    expect(first.boss.maxHealth).toBeCloseTo(boss.maxHealth * factor, 6);

    setActivePinia(createPinia());
    initializeStores();
    vi.advanceTimersByTime(300);

    const second = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(second.character.starterStats.physicalDamage).toBeCloseTo(first.character.starterStats.physicalDamage, 10);
    expect(second.boss.maxHealth).toBeCloseTo(first.boss.maxHealth, 6);
  });

  it('persists the quest and expGain-removal migrations on hydration, without a later mutation', () => {
    const rng = createRng(1);
    const base = createCharacter(rng);
    const character = {
      ...base,
      expGainRebalanceApplied: true,
      sideOnlyItemIds: ['godslayer-greatblade'],
      starterStats: { ...base.starterStats, expGain: 11 },
    };
    const oldQuest = { id: 'q', description: 'Old', difficulty: 'easy', dueDateKey: '2099-01-01', bossIndexAtOffer: 3 };
    const legacyHabit = { ...createHabit('Study', 'daily', 'medium', false, createRng(2)), damageType: 'expGain' };
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss: generateBoss(1, rng), habits: [legacyHabit], quests: [oldQuest] }),
    );

    initializeStores();
    vi.advanceTimersByTime(300);

    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect('expGain' in parsed.character.starterStats).toBe(false);
    expect('expGainRebalanceApplied' in parsed.character).toBe(false);
    expect(parsed.habits).toHaveLength(1);
    expect(['physical', 'magic', 'healing', 'trueDamage']).toContain(parsed.habits[0].damageType);
    expect(parsed.habits[0].id).toBe(legacyHabit.id);
    expect('sideOnlyItemIds' in parsed.character).toBe(false);
    expect(parsed.quests).toEqual([{ id: 'q', description: 'Old', difficulty: 'easy', dueDateKey: '2099-01-01' }]);

    // Reloading keeps the migrated habit type (it is not re-rolled again).
    const migratedType = parsed.habits[0].damageType;
    setActivePinia(createPinia());
    const second = initializeStores();
    expect(second.habitStore.habits[0].damageType).toBe(migratedType);
    expect('expGain' in second.characterStore.character.starterStats).toBe(false);
  });

  it('turns the events\' slots on an old save into bought slots and drops the pending picks', () => {
    const rng = createRng(1);
    const staleSave = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      character: { ...createCharacter(rng), level: 10, takenEventIds: ['special', 'item-slots'], pendingEventPicks: 2, offeredEventIds: ['heal', 'item-drop'] },
      boss: generateBoss(1, rng),
      habits: [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(staleSave));

    const { characterStore } = initializeStores();

    expect(characterStore.character.slotUpgrades).toBe(2);
    const raw = characterStore.character as unknown as Record<string, unknown>;
    expect(raw.takenEventIds).toBeUndefined();
    expect(raw.pendingEventPicks).toBeUndefined();
    expect(raw.offeredEventIds).toBeUndefined();
  });

  it('leaves a save with no event fields untouched', () => {
    const { characterStore } = initializeStores();
    expect(characterStore.character.slotUpgrades).toBeUndefined();
  });

  it('a new account starts with every trial set live', () => {
    const { characterStore } = initializeStores();
    expect(characterStore.character.trials).toHaveLength(TRIAL_SETS.length);
    expect(characterStore.character.trials!.every((entry) => entry.count === 0 && !entry.claimed)).toBe(true);
  });

  it("an old save's one-off trials are credited to the sets, and the old field goes", () => {
    const rng = createRng(1);
    const held = [
      { id: 'resist', takenDayKey: '2026-11-01', progress: 3 },
      { id: 'rank-up', takenDayKey: '2026-11-01', progress: 1, doneDayKey: '2026-11-02' },
    ];
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character: { ...createCharacter(rng), trialsUnlocked: true, challenges: held }, boss: generateBoss(1, rng), habits: [] }),
    );

    const { characterStore } = initializeStores();

    const { character } = characterStore;
    expect(character.challenges).toBeUndefined();
    expect(character.trials).toHaveLength(TRIAL_SETS.length);
    expect(character.trials!.find((e) => e.id === 'resisted')).toMatchObject({ count: 3 });
    expect(character.trials!.find((e) => e.id === 'ranks')).toMatchObject({ count: 1, claimed: [0] });
  });

  it('a save at level 9 with no Special or Ult gets both on load, once', () => {
    const rng = createRng(1);
    const habit = (id: string, period: 'daily' | 'weekly') => ({ id, name: id, period, difficulty: 'easy', damageType: 'physical', isBad: false, streakCount: 0, lastCompletedPeriodKey: null, lastCheckedPeriodKey: null });
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character: { ...createCharacter(rng), level: 9 }, boss: generateBoss(1, rng), habits: [habit('d', 'daily'), habit('w', 'weekly')] }),
    );

    const first = initializeStores();
    expect(first.habitStore.habits.find((h) => h.id === 'd')?.isSpecial).toBe(true);
    expect(first.habitStore.habits.find((h) => h.id === 'w')?.isUlt).toBe(true);
    const before = first.habitStore.habits;
    const second = initializeStores();
    expect(second.habitStore.habits.filter((h) => h.isSpecial)).toHaveLength(1);
    expect(second.habitStore.habits.filter((h) => h.isUlt)).toHaveLength(1);
    expect(before).toBeDefined();
  });

  it('does not accumulate duplicate $subscribe listeners when initializeStores() is called again against the same active pinia', () => {
    const first = initializeStores();
    const second = initializeStores(); // same active pinia — setupPersistence should be a no-op the 2nd time
    expect(second.characterStore).toBe(first.characterStore); // same store instance, confirming same pinia

    // Installed only now (not around the initializeStores() calls above) —
    // those calls make their own one-time setItem writes (e.g.
    // highScoreStore.ensureRunStarted's first-run stamp), which aren't what
    // this test is checking. This spy isolates just the mutation below.
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    first.characterStore.character.exp += 5;
    vi.advanceTimersByTime(300);

    // If persistence had been wired twice, this single mutation would have
    // scheduled two independent debounce timers and produced two writes.
    expect(setItemSpy).toHaveBeenCalledTimes(1);

    setItemSpy.mockRestore();
  });
});

describe('the account in a save', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function storeOldSave(level: number) {
    const rng = createRng(1);
    const character = { ...createCharacter(rng), level };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss: generateBoss(8, rng), habits: [] }));
  }

  it('an old v5 save without account loads with the starting gems and pays its past milestones once', () => {
    storeOldSave(12);
    initializeStores();
    expect(useAccountStore().account).toEqual({ gems: STARTING_GEMS + 4 + 4, highestLevel: 12, startingGemsPaid: true, expCurveApplied: true });
    vi.advanceTimersByTime(300);
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).account).toEqual({ gems: STARTING_GEMS + 4 + 4, highestLevel: 12, startingGemsPaid: true, expCurveApplied: true });

    setActivePinia(createPinia());
    initializeStores();
    expect(useAccountStore().account).toEqual({ gems: STARTING_GEMS + 4 + 4, highestLevel: 12, startingGemsPaid: true, expCurveApplied: true });
  });

  it('seeds from the best level in the high-score list when it beats the current run', () => {
    storeOldSave(3);
    localStorage.setItem(RUNS_KEY, JSON.stringify([{ id: 'r1', bossIndex: 9, level: 21, startedDayKey: '2026-10-01', endedDayKey: '2026-10-09', daysLived: 9 }]));
    initializeStores();
    expect(useAccountStore().account).toEqual({ gems: STARTING_GEMS + 4 + 4 + 4 + 4, highestLevel: 21, startingGemsPaid: true, expCurveApplied: true });
  });

  it('copies the account prestige onto a saved character that has none', () => {
    const rng = createRng(1);
    const character = createCharacter(rng);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss: generateBoss(1, rng), habits: [], account: { gems: 0, highestLevel: 1, prestige: 2 } }),
    );
    const { characterStore } = initializeStores();
    expect(characterStore.character.prestige).toBe(2);
  });

  it('pays a milestone as the hero levels up, and logs it', () => {
    storeOldSave(4);
    const { characterStore, activityLogStore } = initializeStores();
    characterStore.setCharacter({ ...characterStore.character, level: 5 });
    expect(useAccountStore().account).toEqual({ gems: STARTING_GEMS + 4, highestLevel: 5, startingGemsPaid: true, expCurveApplied: true });
    expect(activityLogStore.entries.at(-1)).toMatchObject({ kind: 'gems', amount: 4, reason: 'level' });
  });
  it('seeds the items found from an old save\'s held items, then records each one the hero gains, and keeps them', () => {
    const rng = createRng(1);
    const character = { ...createCharacter(rng), ownedItemIds: ['steel-sword', 'padded-vest'], equippedItemIds: ['steel-sword', 'padded-vest'] };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss: generateBoss(1, rng), habits: [], account: { gems: 0, highestLevel: 1 } }));
    const { characterStore } = initializeStores();
    expect(useAccountStore().account.foundItemIds).toEqual(['steel-sword', 'padded-vest']);
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: [...characterStore.character.ownedItemIds, 'lucky-coin'] });
    expect(useAccountStore().account.foundItemIds).toEqual(['steel-sword', 'padded-vest', 'lucky-coin']);
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: ['padded-vest', 'lucky-coin'] });
    expect(useAccountStore().account.foundItemIds).toEqual(['steel-sword', 'padded-vest', 'lucky-coin']);
  });
});

describe('a dungeon run in a save', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('a dungeon run survives a save round-trip', () => {
    const rng = createRng(1);
    const waiting = generateBoss(23, rng);
    const run = { id: 'crypt' as const, slot: 2, start: 23, waiting: { ...waiting, health: waiting.maxHealth * 0.6 } };
    const marks = [{ dayKey: '2026-12-06', habitId: 'h1' }, { dayKey: '2026-12-07', habitId: 'h2' }];
    const character = { ...createCharacter(rng), dungeonRun: run, marks };
    const boss = { ...generateBoss(25, rng), dungeon: { id: 'crypt' as const, slot: 2 } };
    const account = { gems: 50, highestLevel: 1, startingGemsPaid: true, expCurveApplied: true, dungeons: { crypt: { bought: true as const, beaten: [0, 1] } } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, character, boss, habits: [], account }));

    const { characterStore, bossStore } = initializeStores();
    expect(characterStore.character.dungeonRun).toEqual(run);
    expect(characterStore.character.marks).toEqual(marks);
    expect(bossStore.boss.dungeon).toEqual({ id: 'crypt', slot: 2 });
    expect(useAccountStore().account.dungeons).toEqual(account.dungeons);

    characterStore.character.exp += 1;
    vi.advanceTimersByTime(300);
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(parsed.character.dungeonRun).toEqual(run);
    expect(parsed.character.marks).toEqual(marks);
    expect(parsed.account.dungeons).toEqual(account.dungeons);
  });
});
