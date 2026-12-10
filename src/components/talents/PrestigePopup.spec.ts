// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useRetiredHero } from '../../composables/useRetiredHero';
import { PRESTIGE_GEMS, createCharacter, createRng } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import PrestigePopup from './PrestigePopup.vue';

enableAutoUnmount(afterEach);

describe('PrestigePopup', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
  });

  const q = (selector: string) => document.body.querySelector<HTMLElement>(selector);
  const text = () => q('.prestige-popup')!.textContent!.replace(/\s+/g, ' ');

  function hero(level: number, rank: number, gold = 5000) {
    useCharacterStore().setCharacter({ ...createCharacter(createRng(1), 'warrior'), heroPending: false, name: 'Aldric', level, gold });
    useAccountStore().initFromSave({ startingGemsPaid: true, gems: 0, highestLevel: level }, level);
    useAccountStore().setPrestige(rank);
    useBossStore().setBoss({ ...useBossStore().boss, index: 30, shownIndex: 38 });
  }
  const open = () => mount(PrestigePopup, { props: { modelValue: true }, attachTo: document.body });

  it('shows the statue, the rank, its gains and what it costs; rank I has no special', () => {
    hero(31, 0);
    open();
    const t = text();
    for (const part of ['Aldric', 'Warrior · Lv 31 · Boss 38', 'Retired', 'Prestige I', 'Veteran', '+20%', '+10%', '+5%', String(PRESTIGE_GEMS), 'Aldric begins again at level 1.']) expect(t).toContain(part);
    expect(q('.prestige-warn b')!.textContent).toBe('level 1');
    expect(q('.prestige-special')).toBeNull();
    expect(t).not.toContain('Free dungeon');
  });

  it('shows rank II\'s special', () => {
    hero(46, 1);
    open();
    expect(q('.prestige-special')!.textContent).toContain('Deeper roots');
  });

  it('shows the gold it takes', () => {
    hero(31, 0);
    open();
    expect(q('.prestige-price')!.textContent).toContain('1,000');
  });

  it('greys Prestige out with the gold short, and takes nothing', () => {
    hero(31, 0, 999);
    open();
    const go = q('.prestige-confirm') as HTMLButtonElement;
    expect(go.disabled).toBe(true);
    go.click();
    expect(useAccountStore().account.prestige).toBe(0);
  });

  it('Cancel closes it and changes nothing', async () => {
    hero(31, 0);
    const wrapper = open();
    q('.prestige-cancel')!.click();
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]]);
    expect(useAccountStore().account.prestige).toBe(0);
  });

  it('Prestige takes the rank once, then closes', async () => {
    hero(31, 0);
    const wrapper = open();
    const go = q('.prestige-confirm')!;
    go.click();
    go.click();
    expect(useAccountStore().account.prestige).toBe(1);
    expect(wrapper.emitted('update:modelValue')).toEqual([[false]]);
    useRetiredHero().clearRetired();
  });

  describe('inside a dungeon', () => {
    function inCrypt() {
      hero(31, 0);
      const characterStore = useCharacterStore();
      characterStore.setCharacter({ ...characterStore.character, dungeonRun: { id: 'crypt', slot: 2, start: 30, waiting: useBossStore().boss } });
    }

    it('Prestige asks first: "Leave the Drowned Crypt?", with Cancel and Prestige, and takes nothing yet', async () => {
      inCrypt();
      const wrapper = open();
      q('.prestige-popup .prestige-confirm')!.click();
      await nextTick();
      expect(q('.prestige-leave')!.closest('.modal-backdrop')!.querySelector('h3')!.textContent!.trim()).toBe('Leave the Drowned Crypt?');
      expect(q('.prestige-leave p')!.textContent!.replace(/\s+/g, ' ')).toBe("Prestiging now ends your run. You'll start over at boss I.");
      expect([...document.body.querySelectorAll('.prestige-leave button')].map((b) => b.textContent!.trim())).toEqual(['Cancel', 'Prestige']);
      expect(useAccountStore().account.prestige).toBe(0);
      expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    });

    it('Cancel goes back to the popup; Prestige then takes the rank and ends the run', async () => {
      inCrypt();
      const wrapper = open();
      q('.prestige-popup .prestige-confirm')!.click();
      await nextTick();
      q('.prestige-leave .cancel-button')!.click();
      await nextTick();
      expect(q('.prestige-leave')).toBeNull();
      expect(useAccountStore().account.prestige).toBe(0);
      q('.prestige-popup .prestige-confirm')!.click();
      await nextTick();
      q('.prestige-leave .prestige-confirm')!.click();
      await nextTick();
      expect(useAccountStore().account.prestige).toBe(1);
      expect(useCharacterStore().character.dungeonRun).toBeUndefined();
      expect(q('.prestige-leave')).toBeNull();
      expect(wrapper.emitted('update:modelValue')).toEqual([[false]]);
      useRetiredHero().clearRetired();
    });
  });

  it('at V shows the Mythic skin in the socket', () => {
    hero(90, 4);
    open();
    expect(text()).toContain('Mythic skin');
    expect(q('.prestige-special .sock img')).not.toBeNull();
  });
});
