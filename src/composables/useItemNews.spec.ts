// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { beforeEach, describe, expect, it } from 'vitest';
import { ITEM_CATALOG } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';
import { useItemNewsStore } from '../store/itemNewsStore';
import { useTabStore } from '../store/tabStore';
import { useItemNews } from './useItemNews';

describe('useItemNews', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  function gain(count: number) {
    const characterStore = useCharacterStore();
    const items = ITEM_CATALOG.filter((item) => item.rarity === 'common').slice(0, count);
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: items.map((item) => item.id), equippedItemIds: [] });
    items.forEach((item) => characterStore.equipItem(item.id));
    return items;
  }

  it('marks each item worn as new, the last one gained the latest, with the Hero tab dotted', () => {
    const items = gain(2);
    const news = useItemNews();
    expect(news.newIds.value).toEqual(items.map((item) => item.id));
    expect(news.latest.value).toBe(items[1].id);
    expect(news.isNew.value).toBe(true);
  });

  it('hides the dot on the Hero tab, and clears them all once the player leaves it', async () => {
    gain(2);
    const news = useItemNews();
    news.watchHeroView();
    useTabStore().select('hero');
    await nextTick();
    expect(news.isNew.value).toBe(false);
    expect(news.newIds.value).toHaveLength(2);
    useTabStore().select('shop');
    await nextTick();
    expect(news.newIds.value).toEqual([]);
    expect(news.isNew.value).toBe(false);
  });

  it('skips an item no longer worn', () => {
    const [first, second] = gain(2);
    useCharacterStore().discardItem(second.id);
    expect(useItemNews().latest.value).toBe(first.id);
  });

  it('keeps them through a reload', () => {
    const items = gain(1);
    setActivePinia(createPinia());
    expect(useItemNewsStore().ids).toEqual([items[0].id]);
  });
});
