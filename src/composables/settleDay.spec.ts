// @vitest-environment jsdom
//
// settleDay: what runs once a day's misses have landed (Doom, the trials'
// day-end report, every signature's settle), once per ended day.

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SIGNATURES, addDaysToDayKey, createRng, dailyPeriodKey, generateBoss, periodKeyFor } from '../game-engine';
import type { Signature, SignatureId } from '../game-engine';
import { useActivityLogStore } from '../store/activityLogStore';
import { useBossStore } from '../store/bossStore';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
import { useHabitStore } from '../store/habitStore';
import { useBossSkillCard } from './useBossSkillCard';
import { useCombatActions } from './useCombatActions';
import { useDeathScreen } from './useDeathScreen';
import { useMissedSkillsGate } from './useMissedSkillsGate';

const registry = SIGNATURES as Signature[];
let settled: string[];
let stub: Signature;

describe('settleDay', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    settled = [];
    stub = { id: 'stub' as SignatureId, relic: 'drowned-bell', name: 'Stub', icon: 'toll', line: 'A stub.', settle: (input) => (settled.push(input.endedDayKey), { character: input.character, boss: input.boss, events: [] }) };
    registry.push(stub);
  });

  afterEach(() => {
    registry.splice(registry.indexOf(stub), 1);
    useMissedSkillsGate().acknowledge();
    useDeathScreen().dismiss();
    useBossSkillCard().clear();
  });

  /** A hero past the new-hero screen, facing a road boss rather than the tutorial dummy. */
  function ready() {
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, heroPending: false };
    useBossStore().setBoss(generateBoss(30, createRng(1)));
    return characterStore;
  }

  const today = () => dailyPeriodKey(useDebugClockStore().now());
  const yesterday = () => addDaysToDayKey(today(), -1);

  it('lands Doom, then reports the ended day to the trials after the popup is acknowledged', () => {
    const habitStore = useHabitStore();
    const characterStore = useCharacterStore();
    useBossStore();
    characterStore.character = { ...characterStore.character, trials: [{ id: 'perfect-days', takenDayKey: '2000-01-01', count: 0 }] };
    const old = addDaysToDayKey(today(), -5);
    const done = habitStore.addHabit('Read', 'daily', 'easy', false, createRng());
    const missed = habitStore.addHabit('Stretch', 'daily', 'easy', false, createRng());
    habitStore.updateHabit({ ...done, createdDayKey: old, lastCompletedPeriodKey: yesterday() });
    habitStore.updateHabit({ ...missed, createdDayKey: old });

    const { queueMiss, toggleOverride, acknowledge } = useMissedSkillsGate();
    queueMiss(missed, periodKeyFor('daily', useDebugClockStore().now()), yesterday());
    toggleOverride(missed.id); // "I did this": the day was perfect after all
    expect(characterStore.character.trials![0].count).toBe(0);
    acknowledge();

    expect(characterStore.character.trials![0].count).toBe(1);
  });

  it('runs the signatures once per ended day, and a save with no settledDayKey settles once', () => {
    const characterStore = ready();
    expect(characterStore.character.settledDayKey).toBeUndefined();

    useCombatActions().settleDay(today());
    useCombatActions().settleDay(today());

    expect(settled).toEqual([yesterday()]);
    expect(characterStore.character.settledDayKey).toBe(yesterday());
  });

  it('a fallen hero settles nothing, and the day stays settled once revived', () => {
    const characterStore = ready();
    characterStore.character = { ...characterStore.character, currentHealth: 0 };

    useCombatActions().settleDay(today());
    expect(settled).toEqual([]);
    expect(characterStore.character.settledDayKey).toBe(yesterday());

    characterStore.character = { ...characterStore.character, currentHealth: 100 };
    useCombatActions().settleDay(today());
    expect(settled).toEqual([]);
  });

  it('the trial report sees the quests as the day turned, whichever caller settles it', () => {
    const characterStore = ready();
    characterStore.character = { ...characterStore.character, trials: [{ id: 'first-steps', takenDayKey: '2000-01-01', count: 0, pending: [{ id: 'q1', dayKey: yesterday(), mark: 'quest' }] }] };
    // The rollover notes the quests; a popup's OK settles from a different caller, after the done quest has gone.
    useCombatActions().noteDayTurn(today(), [{ id: 'q1', description: 'Clean', difficulty: 'easy', dueDateKey: today() }]);

    useCombatActions().settleDay(today());

    expect(characterStore.character.trials![0].marks).toEqual(['quest']);
  });

  it('a skill fired by a settle shows its popup and logs', () => {
    ready();
    stub.settle = (input) => ({ character: input.character, boss: input.boss, events: [], fired: { skill: 'blind', outcome: 'landed' } });

    useCombatActions().settleDay(today());

    expect(useBossSkillCard().current.value).toMatchObject({ skill: 'blind' });
    expect(useActivityLogStore().entries.some((e) => e.kind === 'boss-skill' && e.skill === 'blind')).toBe(true);
  });

  it('a hero tick plays a hurt and logs a poison-tick', () => {
    const characterStore = ready();
    stub.settle = (input) => ({
      character: { ...input.character, currentHealth: input.character.currentHealth - 5 },
      boss: input.boss,
      events: [{ kind: 'poison-tick', who: 'hero', amount: 5 }],
    });
    const before = characterStore.character.currentHealth;

    useCombatActions().settleDay(today());

    expect(characterStore.character.currentHealth).toBe(before - 5);
    expect(useActivityLogStore().entries).toContainEqual(expect.objectContaining({ kind: 'poison-tick', who: 'hero', amount: 5 }));
  });

  it('a clock that went back (the debug skip resets on reload) does not strand the day: the settle and poison dates ahead of today are pulled back', () => {
    const characterStore = ready();
    useBossStore().setBoss({ ...generateBoss(30, createRng(1)), skills: [{ at: 0.75, skill: 'venom', spent: true, fired: true }] });
    const ahead = addDaysToDayKey(today(), 5);
    characterStore.character = { ...characterStore.character, settledDayKey: ahead, poison: { sinceDayKey: addDaysToDayKey(today(), 1) } };
    stub.settle = (input) => (settled.push(`${input.endedDayKey}:${input.character.poison?.sinceDayKey}`), { character: input.character, boss: input.boss, events: [] });

    useCombatActions().settleDay(today());

    expect(settled).toEqual([`${yesterday()}:${today()}`]);
    expect(characterStore.character.settledDayKey).toBe(yesterday());
    expect(characterStore.character.poison).toEqual({ sinceDayKey: today() });
  });
});
