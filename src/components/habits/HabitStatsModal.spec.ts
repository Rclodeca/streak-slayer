// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defineComponent, h, nextTick } from 'vue';
import { createRng, dailyPeriodKey, dayOfWeekIndex } from '../../game-engine';
import type { Habit, Period } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugClockStore } from '../../store/debugClockStore';
import { useHabitStore } from '../../store/habitStore';
import HabitStatsModal from './HabitStatsModal.vue';

enableAutoUnmount(afterEach);

describe('HabitStatsModal', () => {
  let pinia: ReturnType<typeof createPinia>;
  const today = dayOfWeekIndex(new Date());
  const notToday = (today + 1) % 7;
  const q = <T extends Element = Element>(selector: string) => document.body.querySelector<T>(selector);
  const qa = (selector: string) => document.body.querySelectorAll<HTMLButtonElement>(selector);

  beforeEach(() => {
    localStorage.clear();
    pinia = createPinia();
    setActivePinia(pinia);
  });

  function addHabit(period: Period = 'daily', overrides: Partial<Habit> = {}) {
    const habitStore = useHabitStore();
    const added = habitStore.addHabit('Gym', period, 'medium', false, createRng(1));
    habitStore.updateHabit({ ...added, ...overrides });
    return added;
  }

  // Renders the popup from the store's live copy of the habit, the way HabitList does.
  function mountPopup(index = 0) {
    const habitStore = useHabitStore();
    const Host = defineComponent(() => () => h(HabitStatsModal, { modelValue: true, habit: habitStore.habits[index] }));
    return mount(Host, { global: { plugins: [pinia] }, attachTo: document.body });
  }

  // The pencil swaps the details for the edit form.
  async function openEdit() {
    q<HTMLButtonElement>('button.edit-button')!.click();
    await nextTick();
  }

  it('a plain daily reads Every day in its meta line, with no week in the details', () => {
    addHabit();
    mountPopup();
    expect(q('.skill-meta')?.textContent).not.toContain('Daily');
    expect(q('.skill-days')).toBeNull();
  });

  it('a daily on some days reads the day count in its meta line', () => {
    addHabit('daily', { days: [1, 2, 3, 4, 5] });
    mountPopup();
    expect(q('.skill-meta')?.textContent).toContain('5 days');
  });

  it('the pencil opens the edit form, with the week all lit, and Save keeps the days picked', async () => {
    addHabit();
    mountPopup();
    await openEdit();
    expect(q('.edit-habit-form')).not.toBeNull();
    expect(qa('.edit-habit-form button.day.on')).toHaveLength(7);
    qa('.edit-habit-form button.day')[notToday].click();
    await nextTick();
    expect(useHabitStore().habits[0].days).toBeUndefined();
    q<HTMLButtonElement>('.edit-habit-form button.submit')!.click();
    await nextTick();
    expect(useHabitStore().habits[0].days).toHaveLength(6);
    expect(q('.edit-habit-form')).toBeNull();
    expect(q('.skill-meta')?.textContent).toContain('6 days');
  });

  it('Cancel leaves the habit as it was', async () => {
    addHabit();
    mountPopup();
    await openEdit();
    qa('.edit-habit-form button.day')[notToday].click();
    q<HTMLButtonElement>('.edit-habit-form button.cancel-button')!.click();
    await nextTick();
    expect(useHabitStore().habits[0].days).toBeUndefined();
    expect(q('.edit-habit-form')).toBeNull();
  });

  it('Save renames it, and a habit made today can still change its Repeats and Difficulty', async () => {
    addHabit('daily', { createdDayKey: dailyPeriodKey(new Date()) });
    mountPopup();
    await openEdit();
    const input = q('.edit-habit-form .name-input') as HTMLInputElement;
    input.value = 'Run';
    input.dispatchEvent(new Event('input'));
    qa('.edit-habit-form input[name="edit-habit-period"]')[1].click();
    await nextTick();
    q<HTMLButtonElement>('.edit-habit-form button.submit')!.click();
    await nextTick();
    const habit = useHabitStore().habits[0];
    expect(habit.name).toBe('Run');
    expect(habit.period).toBe('weekly');
  });

  it('an older habit hides Repeats and Difficulty in the form but keeps its name and days', async () => {
    addHabit('daily', { createdDayKey: '2000-01-01' });
    mountPopup();
    await openEdit();
    expect(q('.edit-habit-form input[name="edit-habit-period"]')).toBeNull();
    expect(q('.edit-habit-form input[name="edit-habit-difficulty"]')).toBeNull();
    expect(q('.edit-habit-form .name-input')).not.toBeNull();
    expect(qa('.edit-habit-form button.day')).toHaveLength(7);
  });

  it('a weekly shows no week', () => {
    addHabit('weekly');
    mountPopup();
    expect(q('.skill-days')).toBeNull();
    expect(q('.skill-meta')?.textContent).toContain('Weekly');
  });

  it('on a rest day the sum dims and Overdrive is disabled, even after checking it off', () => {
    const habit = addHabit('daily', { isOverdrive: true });
    useCombatActions().checkOffHabit(habit.id);
    useHabitStore().setHabitDays(habit.id, [notToday]);
    mountPopup();
    expect(q('.skill-sum')?.classList.contains('resting')).toBe(true);
    expect((q('button.overdrive-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('a skill added today can\'t be removed until tomorrow', async () => {
    const clock = useDebugClockStore();
    addHabit('daily', { createdDayKey: dailyPeriodKey(clock.now()) });
    mountPopup();
    const button = q('.remove-button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Tomorrow');
    button.click();
    await nextTick();
    expect(q('.confirm-body')).toBeNull();

    clock.skipToNextDay();
    await nextTick();
    expect((q('.remove-button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('a skill added yesterday can be removed', () => {
    const yesterday = new Date(useDebugClockStore().now().getTime() - 24 * 60 * 60 * 1000);
    addHabit('daily', { createdDayKey: dailyPeriodKey(yesterday) });
    mountPopup();
    expect((q('.remove-button') as HTMLButtonElement).disabled).toBe(false);
    expect(q('.remove-button')?.textContent).not.toContain('Tomorrow');
  });

  describe('rank and sum', () => {
    const text = (selector: string) => (q(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const sumRow = (label: string) =>
      [...document.body.querySelectorAll('.sum-row')].find((row) => row.querySelector('dt')?.textContent?.startsWith(label));
    const metaParts = () => text('.skill-meta').split('·').map((part) => part.trim());

    it('names the type, period and difficulty in words, without pips', () => {
      addHabit('daily', { damageType: 'physical', difficulty: 'hard' });
      mountPopup();
      expect(metaParts()).toEqual(['Physical', 'Hard']);
      expect(q('.skill-meta .pip')).toBeNull();
    });

    it('a weekly adds its period', () => {
      addHabit('weekly', { damageType: 'magic', difficulty: 'medium' });
      mountPopup();
      expect(metaParts()).toEqual(['Magic', 'Weekly', 'Medium']);
    });

    it('a ranked skill shows its rank, pips, the way to the next, and the Rank and Streak lines', () => {
      addHabit('daily', { damageType: 'physical', rank: 5, rankProgress: 75, streakCount: 12 });
      mountPopup();
      expect(text('.rank-label')).toBe('Rank V');
      expect(document.body.querySelectorAll('.rank-block .rank-pips i')).toHaveLength(5);
      expect(text('.rank-caption')).toContain('75');
      expect(text('.rank-caption')).toContain('VI at 100');
      expect((q('.rank-bar i') as HTMLElement).style.width).toBe('75%');
      expect(sumRow('Rank')?.querySelector('dd')?.textContent).toBe('×6.0');
      // Rank and streak add into 1 + 5 + 0.12 = 6.12; the streak row is 6.12 / 6.
      expect(sumRow('Streak')?.querySelector('dd')?.textContent).toBe('×1.02');
    });

    it('after a miss the bar shows the progress kept while the streak reads 0', () => {
      addHabit('daily', { rank: 4, rankProgress: 30, streakCount: 0 });
      mountPopup();
      expect((q('.rank-bar i') as HTMLElement).style.width).toBe('60%');
      expect(text('.rank-caption')).toContain('V at 50');
      expect(sumRow('Streak')?.querySelector('dt small')?.textContent).toBe('0');
    });

    it('a weekly counts weeks', () => {
      addHabit('weekly', { rank: 2, rankProgress: 9, streakCount: 9 });
      mountPopup();
      expect(text('.rank-caption')).toContain('9 wk');
      expect(text('.rank-caption')).toContain('III at 10 wk');
    });

    it('an unranked skill reads Unranked and shows no rank bonus', () => {
      addHabit('daily', { rank: 0, streakCount: 1 });
      mountPopup();
      expect(text('.rank-label')).toBe('Unranked');
      expect(text('.rank-caption')).toContain('I at 3');
      expect(sumRow('Rank')?.querySelector('dd')?.textContent).toBe('—');
    });

    it('rank VIII fills the bar with nothing left to reach', () => {
      addHabit('daily', { rank: 8, rankProgress: 400, streakCount: 12 });
      mountPopup();
      expect((q('.rank-bar i') as HTMLElement).style.width).toBe('100%');
      expect(text('.rank-caption')).not.toContain(' at ');
    });

    it('a healing rank is worth as much as a damage rank', () => {
      addHabit('daily', { damageType: 'healing', rank: 2 });
      mountPopup();
      expect(sumRow('Rank')?.querySelector('dd')?.textContent).toBe('×3.0');
    });

    it("marks Base crowded once today's uses pass the 15th", () => {
      useHabitStore().addHabit('S', 'daily', 'medium', false, createRng(1));
      const fresh = mountPopup(0);
      expect(sumRow('Base')?.textContent).not.toContain('crowded');
      fresh.unmount();
      const characterStore = useCharacterStore();
      characterStore.setCharacter({ ...characterStore.character, checksToday: { dayKey: dailyPeriodKey(useDebugClockStore().now()), count: 15 } });
      mountPopup(0);
      expect(sumRow('Base')?.querySelector('small.crowded')?.textContent).toBe('crowded');
    });
  });
});
