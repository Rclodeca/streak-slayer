// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { createRng } from '../../game-engine';
import type { Habit, Period } from '../../game-engine';
import { useHabitStore } from '../../store/habitStore';
import DevRankProgressModal from './DevRankProgressModal.vue';

enableAutoUnmount(afterEach);

describe('DevRankProgressModal', () => {
  let pinia: ReturnType<typeof createPinia>;

  beforeEach(() => {
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
  });

  function addHabit(period: Period = 'daily', overrides: Partial<Habit> = {}) {
    const habitStore = useHabitStore();
    const added = habitStore.addHabit('Gym', period, 'medium', false, createRng(1));
    habitStore.updateHabit({ ...added, ...overrides });
  }

  async function setProgress(value: string) {
    mount(DevRankProgressModal, { props: { modelValue: true }, global: { plugins: [pinia] }, attachTo: document.body });
    const input = document.body.querySelector('.dev-rank-row input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    (document.body.querySelector('.dev-rank-row button') as HTMLButtonElement).click();
    await nextTick();
    return useHabitStore().habits[0];
  }

  it('sets the progress and ranks the skill up to what that earns', async () => {
    addHabit('daily', { rank: 1, streakCount: 4, rankProgress: 4 });
    expect(await setProgress('40')).toMatchObject({ rank: 4, rankProgress: 40, streakCount: 4 });
  });

  it('uses the weekly table for a weekly', async () => {
    addHabit('weekly', { rank: 0, rankProgress: 0 });
    expect(await setProgress('10')).toMatchObject({ rank: 3, rankProgress: 10 });
  });

  it('never drops a rank: progress below its line is held at the line', async () => {
    addHabit('daily', { rank: 4, rankProgress: 45 });
    expect(await setProgress('5')).toMatchObject({ rank: 4, rankProgress: 30 });
  });
});
