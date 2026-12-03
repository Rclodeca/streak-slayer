// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { useCharacterStore } from '../store/characterStore';
import { useShopNews } from './useShopNews';

describe('useShopNews', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    localStorage.clear();
  });

  const servicesOpen = () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, servicesUnlocked: true });
  };

  it('Services is new for a fresh player once its gate is open', () => {
    servicesOpen();
    expect(useShopNews().isNew('services')).toBe(true);
  });

  it('Services is not new once seen, and stays seen', () => {
    servicesOpen();
    const news = useShopNews();
    news.see('services');
    expect(news.isNew('services')).toBe(false);
    expect('turnStart' in news).toBe(false);
  });

  it('Services is not new while its gate is sealed', () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, level: 1, servicesUnlocked: false });
    expect(useShopNews().isNew('services')).toBe(false);
  });
});
