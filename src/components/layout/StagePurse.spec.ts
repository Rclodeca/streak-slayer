// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { liftPurse } from '../../composables/usePurseLift';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useTabStore } from '../../store/tabStore';
import StagePurse from './StagePurse.vue';

enableAutoUnmount(afterEach);

// The purse lives on the body (a Teleport); stubbed, it renders in place.
const mountPurse = (props: { inert?: boolean } = {}) => mount(StagePurse, { props, global: { stubs: { teleport: true } } });

describe('StagePurse', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, gold: 1540 });
    useAccountStore().initFromSave({ startingGemsPaid: true, gems: 94, highestLevel: 1 }, 1);
  });

  it('shows the gold and gems on one plate, in full', () => {
    const wrapper = mountPurse();
    // The gems' count ends with the + key, which isn't part of the number.
    const counts = wrapper.findAll('.purse-plate .purse-count').map((c) => c.text().replace(/\s*\+$/, ''));
    expect(counts).toEqual(['1,540', '94']);
    expect(wrapper.find('.purse-plate').attributes('aria-label')).toBe('1,540 gold, 94 gems');
  });

  it('the + asks for gems', async () => {
    const wrapper = mountPurse();
    const plus = wrapper.find('button.purse-plus');
    expect(plus.attributes('aria-label')).toBe('Get gems');
    await plus.trigger('click');
    expect(wrapper.emitted('get-gems')).toHaveLength(1);
  });

  it('sits lit above a popup that sells something, its + taking no taps', async () => {
    const wrapper = mountPurse();
    expect(wrapper.find('.stage-purse').classes()).not.toContain('lifted');
    const release = liftPurse();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.stage-purse').classes()).toContain('lifted');
    expect(wrapper.find('button.purse-plus').attributes('disabled')).toBeDefined();
    release();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.stage-purse').classes()).not.toContain('lifted');
  });

  describe('inert (the death screen\'s copy)', () => {
    it('sits lit with its + taking no taps', () => {
      const wrapper = mountPurse({ inert: true });
      expect(wrapper.find('.stage-purse').classes()).toContain('lifted');
      expect(wrapper.find('button.purse-plus').attributes('disabled')).toBeDefined();
    });

    it('keeps the runes out on the Talents tab', () => {
      const characterStore = useCharacterStore();
      characterStore.setCharacter({ ...characterStore.character, level: 9, talentPoints: 3 });
      useTabStore().select('talents');
      const wrapper = mountPurse({ inert: true });
      expect(wrapper.find('.purse-runes').exists()).toBe(false);
      expect(wrapper.find('button.purse-plus').exists()).toBe(true);
    });
  });

  describe('runes', () => {
    function withRunes(level: number, talentPoints: number) {
      const characterStore = useCharacterStore();
      characterStore.setCharacter({ ...characterStore.character, level, talentPoints });
    }

    it('shows the runes in the +\'s place on the Talents tab, once it is open', () => {
      withRunes(9, 3);
      useTabStore().select('talents');
      const wrapper = mountPurse();
      const runes = wrapper.find('.purse-runes');
      expect(runes.text()).toBe('3');
      expect(runes.attributes('aria-label')).toBe('3 runes');
      expect(runes.classes()).not.toContain('none');
      expect(runes.find('.lucide-rune').exists()).toBe(true);
      expect(wrapper.find('button.purse-plus').exists()).toBe(false);
    });

    it('greys out at none, and says rune for one', () => {
      withRunes(9, 0);
      useTabStore().select('talents');
      expect(mountPurse().find('.purse-runes').classes()).toContain('none');
      withRunes(9, 1);
      expect(mountPurse().find('.purse-runes').attributes('aria-label')).toBe('1 rune');
    });

    it('keeps the + and no runes on every other tab', () => {
      withRunes(9, 3);
      useTabStore().select('skills');
      const wrapper = mountPurse();
      expect(wrapper.find('.purse-runes').exists()).toBe(false);
      expect(wrapper.find('button.purse-plus').exists()).toBe(true);
    });

    it('keeps the + while Talents is still sealed', () => {
      withRunes(1, 0);
      useTabStore().select('talents');
      const wrapper = mountPurse();
      expect(wrapper.find('.purse-runes').exists()).toBe(false);
      expect(wrapper.find('button.purse-plus').exists()).toBe(true);
    });
  });
});
