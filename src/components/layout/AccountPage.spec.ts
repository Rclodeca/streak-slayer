// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRng, generateBoss, makePracticeDummy } from '../../game-engine';
import type { Habit } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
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

    it('counts every habit, weekly and bad ones too, in a lit box beside the top three', () => {
      const habits = useHabitStore().habits;
      useHabitStore().setHabits([...habits, { ...habit('Gym', 0, 1), period: 'weekly' }, { ...habit('Doomscroll', 0, 0), isBad: true }]);
      const wrapper = mount(AccountPage);
      expect(wrapper.find('.habit-count b').text()).toBe('5');
      expect(wrapper.find('.habit-count small').text()).toBe('Habits');
      const lines = wrapper.findAll('.top-habits .hline');
      expect(lines.map((line) => line.find('.nm').text())).toEqual(['Morning run', 'Read', 'Stretch']);
      expect(lines[0].classes()).toContain('top');
      expect(lines[0].find('.r').text()).toBe('VI');
      expect(lines[0].find('.fl').text()).toBe('41');
      expect(lines[2].find('.r').classes()).toContain('iron');
      expect(lines[0].find('.r').classes()).not.toContain('iron');
    });

    it('says Habit for one', () => {
      useHabitStore().setHabits([habit('Morning run', 6, 41)]);
      expect(mount(AccountPage).find('.habit-count').text()).toBe('1Habit');
    });

    it('shows the gems and keys under the banner, the keys dim at 0', async () => {
      useAccountStore().account.gems = 1240;
      useAccountStore().account.keys = 2;
      const wrapper = mount(AccountPage);
      expect(wrapper.find('.purse .gems').text()).toBe('1,240');
      expect(wrapper.find('.purse .keys').text()).toBe('2');
      expect(wrapper.find('.purse .keys').classes()).not.toContain('none');
      useAccountStore().account.keys = 0;
      await wrapper.vm.$nextTick();
      expect(wrapper.find('.purse .keys').text()).toBe('0');
      expect(wrapper.find('.purse .keys').classes()).toContain('none');
    });

    it('hangs each slain dungeon king on a shield beside the count, newest first, filling the row with empties', () => {
      useAccountStore().account.dungeons = { crypt: { cleared: true, clearedDayKey: '2026-12-01' }, hollow: { cleared: true, clearedDayKey: '2026-12-08' } };
      const wrapper = mount(AccountPage);
      expect(wrapper.find('.cleared-box').text()).toBe('2cleared');
      expect(wrapper.find('.cleared-box').classes()).not.toContain('none');
      expect(wrapper.findAll('.kings .shield img').map((img) => img.attributes('alt'))).toEqual(['The Red Widow', 'The Drowned King']);
      expect(wrapper.findAll('.kings .shield.empty')).toHaveLength(3);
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

  it('with no dungeon cleared: a grey 0 and a row of empty shields', () => {
    const wrapper = mount(AccountPage);
    expect(wrapper.find('.cleared-box').text()).toBe('0cleared');
    expect(wrapper.find('.cleared-box').classes()).toContain('none');
    expect(wrapper.findAll('.kings .shield')).toHaveLength(5);
    expect(wrapper.findAll('.kings .shield.empty')).toHaveLength(5);
  });

  it('has no Dungeons while the Practice Dummy stands, as in the menu', () => {
    useBossStore().setBoss(makePracticeDummy());
    expect(mount(AccountPage).find('.cleared-box').exists()).toBe(false);
    useBossStore().setBoss(generateBoss(23, createRng(5)));
    expect(mount(AccountPage).find('.cleared-box').exists()).toBe(true);
  });
});
