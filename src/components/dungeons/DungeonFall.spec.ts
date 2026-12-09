// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRng, generateBoss } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import DungeonFall from './DungeonFall.vue';

enableAutoUnmount(afterEach);

const text = (sel: string) => document.body.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();

describe('DungeonFall', () => {
  beforeEach(async () => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, heroPending: false, level: 22, gold: 400 });
    useBossStore().setBoss(generateBoss(23, createRng(5)));
    useAccountStore().addGems(250 - useAccountStore().account.gems);
    useCombatActions().enterDungeon('crypt');
    const run = characterStore.character.dungeonRun!;
    characterStore.setCharacter({
      ...characterStore.character,
      dungeonRun: { ...run, slot: 2 },
      ownedItemIds: ['rusty-blade'],
      equippedItemIds: ['rusty-blade'],
      fallItemId: 'rusty-blade',
      currentHealth: 0,
    });
    useDeathScreen().triggerDeath(0);
    await nextTick();
  });

  afterEach(() => useDeathScreen().dismiss());

  it('a fall in a dungeon shows Fallen, "<boss> keeps the Drowned Crypt.", the ledger and the lose card with level, gold and item', async () => {
    mount(DungeonFall);
    await nextTick();
    expect(text('.dungeon-fall .big')).toBe('Fallen');
    expect(text('.dungeon-fall .dn-line')).toBe('Sunken Warden keeps the Drowned Crypt.');
    expect(document.body.querySelector('.dungeon-fall .lr.fell .ln')?.textContent).toBe('Sunken Warden');
    expect(text('.dungeon-fall .cost .cost-label')).toBe("You'll lose");
    expect(text('.dungeon-fall .cost .gear-name')).toBe('Rusty Hatchet');
    expect(text('.dungeon-fall .cost .gear-rarity')).toBe('common');
    expect(document.body.querySelectorAll('.dungeon-fall .cost .gear-bonus .stat-icon').length).toBeGreaterThan(0);
    expect(text('.dungeon-fall .cost .drop-tag')).toBe('Dropped');
    expect([...document.body.querySelectorAll('.dungeon-fall .losses li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['−1 level', '−40 gold']);
  });

  it('its buttons are Revive and keep everything ◆30 and Continue', async () => {
    mount(DungeonFall);
    await nextTick();
    expect([...document.body.querySelectorAll('.dungeon-fall .acts button')].map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Revive and keep everything 30', 'Continue']);
    (document.body.querySelector('.dungeon-fall .dungeon-stone') as HTMLElement).click();
    await nextTick();
    expect(useCharacterStore().character.dungeonRun).toBeUndefined();
    expect(useDeathScreen().isDead.value).toBe(false);
  });

  it('short of gems, the revive is out of reach and Get gems opens the Challenges over the screen', async () => {
    useAccountStore().addGems(5 - useAccountStore().account.gems);
    mount(DungeonFall);
    await nextTick();
    expect((document.body.querySelector('.dungeon-fall .dungeon-buy') as HTMLButtonElement).disabled).toBe(true);
    expect([...document.body.querySelectorAll('.dungeon-fall .acts > *')].map((el) => el.className.split(' ')[0])).toEqual(['gems-link', 'dungeon-buy', 'dungeon-stone']);
    (document.body.querySelector('.dungeon-fall .gems-link') as HTMLElement).click();
    await nextTick();
    expect(document.body.querySelector('.modal-backdrop.over')).not.toBeNull();
    expect(useDeathScreen().isDead.value).toBe(true);
  });
});
