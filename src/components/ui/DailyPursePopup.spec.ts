// @vitest-environment jsdom
// The daily purse's seven day boxes: claimed days checked off, today lifted, day 7 its gems.

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useDailyPurse } from '../../composables/useDailyPurse';
import { createHabit, createRng, purseSet } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useHabitStore } from '../../store/habitStore';
import DailyPursePopup from './DailyPursePopup.vue';

enableAutoUnmount(afterEach);

describe('DailyPursePopup', () => {
  const WEEK = purseSet(20);

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    useHabitStore().setHabits([createHabit('Read', 'daily', 'medium', false, createRng(2))]);
  });

  afterEach(() => useDailyPurse().claim());

  const q = (selector: string) => document.body.querySelector<HTMLElement>(selector);
  const all = (selector: string) => [...document.body.querySelectorAll<HTMLElement>(selector)];

  function open(loginDays: number) {
    const accountStore = useAccountStore();
    accountStore.$patch({ account: { ...accountStore.account, loginDays, purseWeek: WEEK } });
    useDailyPurse().notice('2026-12-03');
    mount(DailyPursePopup, { attachTo: document.body });
  }

  it('on day 3: two days checked off, day 3 lifted with its gold, the rest ahead', () => {
    open(2);
    const days = all('.purse-day');
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.querySelector('small')!.textContent)).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7']);
    expect(days.map((d) => (d.classList.contains('got') ? 'got' : d.classList.contains('today') ? 'today' : 'next'))).toEqual(['got', 'got', 'today', 'next', 'next', 'next', 'next']);
    expect(all('.purse-day .mark')).toHaveLength(2);
    expect(days.slice(0, 6).map((d) => d.querySelector('.amt')!.textContent)).toEqual(WEEK.slice(0, 6).map((g) => `+${g}`));
    expect(q('.purse-gold')!.textContent).toContain(`+${WEEK[2]}`);
    expect(q('.purse-gold .gems')).toBeNull();
  });

  it('on day 7: the gem box shows only its gems, and the purse shows gold and gems', () => {
    open(6);
    const seventh = all('.purse-day')[6];
    expect(seventh.classList).toContain('today');
    expect(seventh.classList).toContain('gem');
    expect(seventh.querySelector('.amt')!.textContent).toBe('+2');
    expect(q('.purse-gold')!.textContent).toContain(`+${WEEK[6]}`);
    expect(q('.purse-gold .gems')!.textContent).toContain('+2');
    expect(q('.purse-line')!.textContent).toBe('A gem glints among the coins.');
  });
});
