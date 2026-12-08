// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dungeonKeys, ITEM_CATALOG } from '../../game-engine';
import { useDungeonKeys } from '../../composables/useDungeonKeys';
import { useShop } from '../../composables/useShop';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import KeyWonReveal from './KeyWonReveal.vue';

enableAutoUnmount(afterEach);

const text = (sel: string) => document.body.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();

describe('KeyWonReveal', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, heroPending: false, level: 30, questsUnlocked: true, talentsUnlocked: true });
  });

  afterEach(() => {
    useDungeonKeys().dismissKey();
    useShop().dismissBought();
  });

  it('a key given is held and shown, with where it came from, until Onward', async () => {
    useDungeonKeys().giveKey('Gift for Prestige II');
    mount(KeyWonReveal);
    await nextTick();
    expect(dungeonKeys(useAccountStore().account)).toBe(1);
    expect(text('.key-reveal .kicker')).toBe('Key won');
    expect(text('.key-reveal .name')).toBe('Dungeon Key');
    expect(text('.key-reveal .line')).toBe('Opens any door, for good.');
    expect(text('.key-reveal .from')).toBe('Gift for Prestige II');
    (document.body.querySelector('.key-reveal .onward') as HTMLElement).click();
    await nextTick();
    expect(document.body.querySelector('.key-reveal')).toBeNull();
    expect(dungeonKeys(useAccountStore().account)).toBe(1);
  });

  it('with no source there is no source line', async () => {
    useDungeonKeys().giveKey();
    mount(KeyWonReveal);
    await nextTick();
    expect(document.body.querySelector('.key-reveal .from')).toBeNull();
  });

  it('waits for an item reveal on show to close', async () => {
    useShop().bought.value = ITEM_CATALOG.find((item) => item.rarity === 'rare')!;
    useDungeonKeys().giveKey();
    mount(KeyWonReveal);
    await nextTick();
    expect(document.body.querySelector('.key-reveal')).toBeNull();
    useShop().dismissBought();
    await nextTick();
    expect(document.body.querySelector('.key-reveal')).not.toBeNull();
  });
});
