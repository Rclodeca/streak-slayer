// The permanent shop's view: the icon grid (the default) or one row per item
// (docs/mockups/shop-list-view.html, D). A UI setting, not game state: like
// logVisibleStore it has its own key, so it survives death resets and SaveState bumps.

import { defineStore } from 'pinia';
import { storage } from './storage';

export const STORAGE_KEY = 'streak-slayer:shop-view:v1';

export type ShopView = 'grid' | 'list';

function loadShopView(): ShopView {
  return storage.getItem(STORAGE_KEY) === 'list' ? 'list' : 'grid';
}

export const useShopViewStore = defineStore('shopView', {
  state: () => ({ view: loadShopView() }),
  actions: {
    setView(view: ShopView) {
      this.view = view;
      storage.setItem(STORAGE_KEY, view);
    },
  },
});
