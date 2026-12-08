// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHabit, createRng, dailyPeriodKey, purseSet } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useBossStore } from '../store/bossStore';
import { useCharacterStore } from '../store/characterStore';
import { useHabitStore } from '../store/habitStore';
import { useDailyPurse } from './useDailyPurse';
import { useDeathScreen } from './useDeathScreen';
import { useMissedSkillsGate } from './useMissedSkillsGate';
import { useModalPriority } from './useModalPriority';

describe('useDailyPurse', () => {
  const NOW = new Date('2026-11-17T12:00:00');
  const TODAY = dailyPeriodKey(NOW);

  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    // An established player: a first-time one (no habits) gets no purse popup.
    useHabitStore().setHabits([createHabit('Read', 'daily', 'medium', false, createRng(2))]);
  });

  // The purse and the recap are module-scoped, so clear them between tests.
  afterEach(() => {
    useDailyPurse().claim();
    useMissedSkillsGate().acknowledge();
    useDeathScreen().dismiss();
    vi.useRealTimers();
  });

  it("pays today's purse from the set of seven into the run, once a day", () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, gold: 10 });
    const purse = useDailyPurse();
    purse.notice(TODAY);
    expect(purse.due.value).toBe(true);
    purse.claim();
    expect(purse.due.value).toBe(false);
    expect(characterStore.character.gold).toBe(10 + purseSet(useBossStore().boss.index)[0]);
    expect(useAccountStore().account.purseDayKey).toBe(TODAY);

    purse.notice(TODAY);
    expect(purse.due.value).toBe(false);
  });

  it('skips the popup for a first-time player, marking the day without paying', () => {
    useHabitStore().setHabits([]);
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, gold: 10 });
    const purse = useDailyPurse();
    purse.notice(TODAY);
    expect(purse.due.value).toBe(false);
    expect(characterStore.character.gold).toBe(10);
    expect(useAccountStore().account.purseDayKey).toBe(TODAY);
  });

  it('shows before the Daily update, which waits for the claim', () => {
    useMissedSkillsGate().queueMiss(createHabit('Meditate', 'daily', 'medium', false, createRng(1)), TODAY, TODAY);
    useDailyPurse().notice(TODAY);
    const { purseVisible, habitMissVisible } = useModalPriority();
    expect(purseVisible.value).toBe(true);
    expect(habitMissVisible.value).toBe(false);
    useDailyPurse().claim();
    expect(purseVisible.value).toBe(false);
    expect(habitMissVisible.value).toBe(true);
  });

  it('waits out a death, so the new run gets the gold', () => {
    useDailyPurse().notice(TODAY);
    useDeathScreen().triggerDeath();
    expect(useModalPriority().purseVisible.value).toBe(false);
    useDeathScreen().dismiss();
    expect(useModalPriority().purseVisible.value).toBe(true);
  });

  it('offers no new-service card: the Upgrades are always open', () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, servicesUnlocked: true });
    const purse = useDailyPurse();
    expect('newService' in purse).toBe(false);
    expect('claimAndVisitServices' in purse).toBe(false);
  });

  it('shows +2 on the claim that makes the 7th day, and pays it', () => {
    const accountStore = useAccountStore();
    accountStore.$patch({ account: { ...accountStore.account, gems: 10, loginDays: 6 } });
    const purse = useDailyPurse();
    purse.notice(TODAY);
    expect(purse.loginGems.value).toBe(2);
    purse.claim();
    expect(accountStore.account).toMatchObject({ gems: 12, loginDays: 7 });
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'gems', amount: 2, reason: 'login' });
    expect(purse.loginGems.value).toBe(0);
  });

  it("keeps the set's numbers when the boss moves on mid-set", () => {
    const accountStore = useAccountStore();
    const bossStore = useBossStore();
    accountStore.$patch({ account: { ...accountStore.account, loginDays: 2, purseWeek: purseSet(20) } });
    bossStore.setBoss({ ...bossStore.boss, index: 30 });
    const purse = useDailyPurse();
    purse.notice(TODAY);
    expect(purse.week.value).toEqual(purseSet(20));
    expect(purse.dayIndex.value).toBe(2);
    expect(purse.gold.value).toBe(purseSet(20)[2]);
  });

  it('day 7 pays its gold and the gems', () => {
    const accountStore = useAccountStore();
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, gold: 0 });
    accountStore.$patch({ account: { ...accountStore.account, gems: 0, loginDays: 6, purseWeek: purseSet(20) } });
    const purse = useDailyPurse();
    purse.notice(TODAY);
    purse.claim();
    expect(characterStore.character.gold).toBe(purseSet(20)[6]);
    expect(accountStore.account.gems).toBe(2);
  });

  it('shows no gem line on other days', () => {
    const accountStore = useAccountStore();
    accountStore.$patch({ account: { ...accountStore.account, gems: 10, loginDays: 2 } });
    const purse = useDailyPurse();
    purse.notice(TODAY);
    expect(purse.loginGems.value).toBe(0);
    purse.claim();
    expect(accountStore.account).toMatchObject({ gems: 10, loginDays: 3 });
    expect(useActivityLogStore().entries.some((e) => e.kind === 'gems')).toBe(false);
  });

  it('the first-ever open counts a day', () => {
    useHabitStore().setHabits([]);
    useDailyPurse().notice(TODAY);
    expect(useDailyPurse().due.value).toBe(false);
    expect(useAccountStore().account.loginDays).toBe(1);
  });
});
