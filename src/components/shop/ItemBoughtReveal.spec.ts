// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ITEM_CATALOG, maxEquipSlots } from '../../game-engine';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { useShop } from '../../composables/useShop';
import { useCharacterStore } from '../../store/characterStore';
import ItemBoughtReveal from './ItemBoughtReveal.vue';

enableAutoUnmount(afterEach);

const bell = ITEM_CATALOG.find((item) => item.id === 'drowned-bell')!;

describe('ItemBoughtReveal', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, heroPending: false, level: 30, questsUnlocked: true, talentsUnlocked: true, ownedItemIds: ['drowned-bell'] });
  });

  afterEach(() => {
    useShop().dismissBought();
    useItemDropQueue().clear();
  });

  it('a won relic with a slot open is worn and says so', async () => {
    useShop().showWon(bell, 'Drowned King');
    mount(ItemBoughtReveal);
    await nextTick();
    expect(document.body.querySelector('.bought-reveal')?.getAttribute('aria-label')).toBe("Wraith's Knell won");
    expect(document.body.querySelector('.bought-reveal .worn')?.textContent?.trim()).toBe('Worn');
  });

  it('a won relic with every slot full is not Worn, and Onward opens Make room', async () => {
    const characterStore = useCharacterStore();
    const full = ITEM_CATALOG.filter((item) => item.rarity === 'common').slice(0, maxEquipSlots(characterStore.character)).map((item) => item.id);
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: [...full, 'drowned-bell'], equippedItemIds: full });
    useShop().showWon(bell, 'Drowned King');
    mount(ItemBoughtReveal);
    await nextTick();
    expect(document.body.querySelector('.bought-reveal .worn')).toBeNull();
    (document.body.querySelector('.bought-reveal .onward') as HTMLElement).click();
    await nextTick();
    expect(document.body.querySelector('.bought-reveal')).toBeNull();
    expect(useItemDropQueue().current.value?.id).toBe('drowned-bell');
  });
});
