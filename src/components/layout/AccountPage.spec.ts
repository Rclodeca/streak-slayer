// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Habit } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useHabitStore } from '../../store/habitStore';
import { useHighScoreStore } from '../../store/highScoreStore';
import type { HighScoreRun } from '../../store/highScoreStore';
import AccountPage from './AccountPage.vue';

enableAutoUnmount(afterEach);

function run(prestige: number, heroClass: 'ranger' | 'cleric', level: number, bossIndex: number, daysLived: number): HighScoreRun {
  return {
    id: `run-${prestige}`, bossIndex, level, startedDayKey: '2026-01-01', endedDayKey: `2026-0${prestige + 1}-01`, daysLived,
    stats: { physicalDamage: 5, magicDamage: 1, healing: 1, health: 10, trueDamage: 0, critChance: 0 },
    habits: [], items: [], heroName: 'Ashka', heroClass, prestige,
  };
}

function habit(name: string, rank: number, streakCount: number): Habit {
  return { id: name, name, period: 'daily', difficulty: 'medium', damageType: 'physical', isBad: false, streakCount, lastCompletedPeriodKey: null, lastCheckedPeriodKey: null, rank } as Habit;
}

describe('AccountPage', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useCharacterStore().character.name = 'Ashka';
  });

  describe('after three prestiges', () => {
    beforeEach(() => {
      useCharacterStore().character.level = 61;
      useAccountStore().account.prestige = 3;
      useHighScoreStore().topRuns = [run(1, 'ranger', 31, 24, 58), run(2, 'cleric', 42, 33, 71)];
      useHabitStore().setHabits([habit('Stretch', 2, 12), habit('Morning run', 6, 41), habit('Read', 4, 27)]);
    });

    it('adds every past hero to the account level, under the prestige-dyed banner', () => {
      const wrapper = mount(AccountPage);
      expect(wrapper.find('.account-page').classes()).toContain('tier-epic');
      expect(wrapper.find('.acct-lvl b').text()).toBe('134');
      expect(wrapper.find('.acct-lvl').text()).toContain('Account level');
      expect(wrapper.find('.pennant .prest').text()).toContain('Ascendant');
    });

    it('lists the top habits by rank, each with its Rank plate and streak', () => {
      const rows = mount(AccountPage).findAll('.top-habits .sk');
      expect(rows.map((row) => row.find('.nm').text())).toEqual(['Morning run', 'Read', 'Stretch']);
      expect(rows[0].find('.rk').text()).toBe('RankVI');
      expect(rows[0].find('.st').text()).toBe('41streak');
      expect(rows[2].find('.rk').classes()).toContain('iron');
      expect(rows[0].find('.rk').classes()).not.toContain('iron');
    });

    it('stands the past heroes on pedestals 0 to IV and shows the one tapped', async () => {
      const wrapper = mount(AccountPage);
      const spots = wrapper.findAll('.ledge .spot');
      expect(spots).toHaveLength(5);
      expect(spots.filter((spot) => spot.classes('empty'))).toHaveLength(3);
      expect(spots.map((spot) => spot.find('.pplate, .lock').text())).toEqual(['0', 'I', 'II', 'III', 'IV']);
      // The last one to stand there is picked to start.
      expect(wrapper.find('.detail').text()).toContain('Ashka · Mage');
      expect(wrapper.find('.detail .prest').text()).toBe('IVeteran');
      expect(wrapper.find('.detail .meta').text()).toBe('Level 42 · Boss 33 · 71 days');

      await spots[0].trigger('click');
      expect(wrapper.find('.detail').text()).toContain('Ashka · Ranger');
      expect(wrapper.find('.detail .prest').text()).toBe('0');
      expect(spots[0].attributes('aria-label')).toBe('Ranger, played at prestige 0');
    });

    it('goes back', async () => {
      const wrapper = mount(AccountPage);
      await wrapper.find('button.page-back').trigger('click');
      expect(wrapper.emitted('back')).toHaveLength(1);
    });
  });

  it('before any prestige: grey banner, no prestige, an empty ledge, no detail and no unranked habits', () => {
    useCharacterStore().character.level = 7;
    useHabitStore().setHabits([habit('Walk', 0, 2)]);
    const wrapper = mount(AccountPage);
    expect(wrapper.find('.account-page').classes()).toContain('tier-none');
    expect(wrapper.find('.acct-lvl b').text()).toBe('7');
    expect(wrapper.find('.pennant .prest').exists()).toBe(false);
    expect(wrapper.find('.top-habits').exists()).toBe(false);
    expect(wrapper.findAll('.ledge .spot.empty')).toHaveLength(5);
    expect(wrapper.find('.detail').exists()).toBe(false);
  });
});
