// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, useShopViewStore } from './shopViewStore';

describe('shopViewStore', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('is the grid with no saved choice', () => {
    expect(useShopViewStore().view).toBe('grid');
  });

  it('saves the choice and loads it back', () => {
    useShopViewStore().setView('list');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('list');
    setActivePinia(createPinia());
    expect(useShopViewStore().view).toBe('list');
  });

  it('goes back to the grid', () => {
    const store = useShopViewStore();
    store.setView('list');
    store.setView('grid');
    setActivePinia(createPinia());
    expect(useShopViewStore().view).toBe('grid');
  });
});
