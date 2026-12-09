// @vitest-environment jsdom
//
// A hit poisons the hero once Venom has fired: a missed or given-in skill and a
// missed quest deadline all land through the same strike.

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { addDaysToDayKey, createRng, dailyPeriodKey, generateBoss } from '../game-engine';
import type { Boss } from '../game-engine';
import { useBossStore } from '../store/bossStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
import { useHabitStore } from '../store/habitStore';
import { useQuestStore } from '../store/questStore';
import { useCombatActions } from './useCombatActions';
import { useDeathScreen } from './useDeathScreen';

const venomBoss = (): Boss => ({ ...generateBoss(30, createRng(1)), skills: [{ at: 0.75, skill: 'venom', spent: true, fired: true }] });

describe('Venom: hits poison the hero', () => {
  const today = () => dailyPeriodKey(useDebugClockStore().now());

  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, heroPending: false };
    useBossStore().setBoss(venomBoss());
  });

  afterEach(() => useDeathScreen().dismiss());

  it("a missed skill poisons, dated to the day it lands (the recap's too, so it gets a night before the first tick)", () => {
    const habit = useHabitStore().addHabit('Read', 'daily', 'hard', false, createRng());
    useCombatActions().checkMissedHabit(habit.id);
    expect(useCharacterStore().character.poison).toEqual({ sinceDayKey: today() });
  });

  it('a given-in bad habit poisons, dated today', () => {
    const habit = useHabitStore().addHabit('Doomscroll', 'daily', 'hard', true, createRng());
    useCombatActions().checkOffHabit(habit.id);
    expect(useCharacterStore().character.poison).toEqual({ sinceDayKey: today() });
  });

  it('a missed quest deadline poisons too', () => {
    const quest = useQuestStore().addQuest('Clean garage', 'hard', addDaysToDayKey(today(), -1));
    useCombatActions().failQuest(quest.id);
    expect(useCharacterStore().character.poison).toEqual({ sinceDayKey: today() });
  });

  it('the hit that poisons you says so in the log, and a hit while poisoned does not say it again', () => {
    const habit = useHabitStore().addHabit('Read', 'daily', 'hard', false, createRng());
    const other = useHabitStore().addHabit('Run', 'daily', 'hard', false, createRng());
    useCombatActions().checkMissedHabit(habit.id);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'hit', notes: ['venom'] });
    useCombatActions().checkMissedHabit(other.id);
    expect((useActivityLogStore().entries[0] as { notes?: string[] }).notes).toBeUndefined();
  });

  it('nothing poisons before Venom has fired', () => {
    useBossStore().setBoss(generateBoss(30, createRng(1)));
    const habit = useHabitStore().addHabit('Read', 'daily', 'hard', false, createRng());
    useCombatActions().checkMissedHabit(habit.id);
    expect(useCharacterStore().character.poison).toBeUndefined();
  });
});
