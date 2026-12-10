// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDaysToDayKey, dailyPeriodKey, effectiveStat, formatCompact, ITEM_CATALOG } from '../../game-engine';
import { useCelebration } from '../../composables/useCelebration';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import { useTabStore } from '../../store/tabStore';
import Modal from '../ui/Modal.vue';
import CharacterPanel from './CharacterPanel.vue';

enableAutoUnmount(afterEach);

describe('CharacterPanel', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    // jsdom has no ResizeObserver; the stat line watches its own size.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // The hero art follows the run's rolled physical/magic split (heroClassFor).
  function setClass(physical: number, magic: number) {
    const { starterStats } = useCharacterStore().character;
    starterStats.physicalDamage = physical;
    starterStats.magicDamage = magic;
  }

  it('has no equipped-items grid, but keeps the gear in the details', async () => {
    const store = useCharacterStore();
    const item = ITEM_CATALOG[0];
    store.character.ownedItemIds = [item.id];
    store.character.equippedItemIds = [item.id];
    const wrapper = mount(CharacterPanel);
    expect(wrapper.find('.item-grid').exists()).toBe(false);
    await wrapper.find('button.tap-hero').trigger('click');
    expect(wrapper.findComponent(Modal).props('modelValue')).toBe(true);
  });

  it('opens the Hero tab instead of the popup on a phone', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    const wrapper = mount(CharacterPanel);
    await wrapper.find('button.tap-hero').trigger('click');
    expect(useTabStore().tab).toBe('hero');
    expect(wrapper.findComponent(Modal).props('modelValue')).toBe(false);
  });

  it('lights the hero while its tap area is held', async () => {
    const wrapper = mount(CharacterPanel);
    await wrapper.find('.tap-hero').trigger('pointerdown');
    expect(wrapper.find('.character-panel').classes()).toContain('pressed');
    await wrapper.find('.tap-hero').trigger('pointerup');
    expect(wrapper.find('.character-panel').classes()).not.toContain('pressed');
  });

  it('keeps the level outside the part of the name that gets cut', () => {
    useCharacterStore().character.name = 'Bartholomew Long';
    const wrapper = mount(CharacterPanel);
    expect(wrapper.find('.name-line .hero-name').text()).toBe('Bartholomew Long');
    expect(wrapper.find('.name-line > .level-number').text()).toBe(String(useCharacterStore().character.level));
  });

  it('floats "Level up" over the hero, outside the clipped name plate', async () => {
    const wrapper = mount(CharacterPanel);
    useCelebration().celebrateLevelUp(1);
    await nextTick();
    await nextTick();
    const popup = wrapper.find('.level-up-popup');
    expect(popup.text()).toBe('Level up');
    expect(wrapper.find('.hero-block .level-up-popup').exists()).toBe(false);
    expect(wrapper.find('.hero-figure .level-up-popup').exists()).toBe(true);
    useCelebration().clear();
  });

  it('shows the HP numbers inside the HP bar, with the EXP bar alongside it', () => {
    const store = useCharacterStore();
    store.character.currentHealth = 980.4;
    const wrapper = mount(CharacterPanel);
    const bars = wrapper.find('.hero-block .bars');
    expect(bars.find('.health-bar .health-bar-label').text()).toBe(`980 / ${formatCompact(effectiveStat(store.character, 'health'))}`);
    expect(bars.find('.exp-bar').exists()).toBe(true);
  });

  it('stands every hero on its plinth the same way, whatever its class', async () => {
    setClass(600, 300);
    const wrapper = mount(CharacterPanel);
    const style = () => wrapper.find('.hero-figure').attributes('style');
    // The phone canvas is drawn at its own size (128 CSS px) with the feet 8px below the plinth's top.
    expect(style()).toContain('--hero-pw: 128');
    expect(style()).toContain('--hero-py: 12');
    const warrior = style();
    setClass(300, 600);
    await nextTick();
    expect(style()).toBe(warrior);
  });

  describe('boss-skill effects', () => {
    const today = () => dailyPeriodKey(new Date());

    it('keeps every stat and effect off the stage, even while boosts and effects are on (they live in the details)', () => {
      const store = useCharacterStore();
      const bossStore = useBossStore();
      store.setCharacter({
        ...store.character,
        statusEffects: [
          { type: 'blind', appliedDayKey: today(), durationDays: 2 },
          { type: 'sever', appliedDayKey: today(), durationDays: 2 },
        ],
      });
      bossStore.setBoss({ ...bossStore.boss, doomDueDayKey: addDaysToDayKey(today(), 3) });
      const wrapper = mount(CharacterPanel);
      expect(wrapper.find('.stat-summary').exists()).toBe(false);
      expect(wrapper.find('.hero-block').text()).not.toMatch(/Blinded|Severed|Doom|crit|heal/);
    });

    it('lists Blind, Sever, Sunder and Doom among the active effects in the details, with what each does', async () => {
      const store = useCharacterStore();
      const bossStore = useBossStore();
      store.setCharacter({
        ...store.character,
        statusEffects: [
          { type: 'blind', appliedDayKey: today(), durationDays: 2 },
          { type: 'sunder', appliedDayKey: today(), durationDays: 2 },
          { type: 'sever', appliedDayKey: today(), durationDays: 2 },
        ],
      });
      bossStore.setBoss({ ...bossStore.boss, doomDueDayKey: addDaysToDayKey(today(), 1) });
      const wrapper = mount(CharacterPanel);
      await wrapper.find('button.tap-hero').trigger('click');
      const effects = Array.from(document.body.querySelectorAll('.effect')).map((e) => e.textContent?.replace(/\s+/g, ' ').trim());
      expect(effects).toEqual(expect.arrayContaining(['Blinded · no crits · 2d', 'Sundered · armor and magic resist halved · 2d', 'Severed · no lifesteal · 2d', 'Doom · half your HP · 1d']));
      wrapper.unmount();
    });
  });
});

