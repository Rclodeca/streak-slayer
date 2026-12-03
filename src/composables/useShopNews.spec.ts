// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { dailyPeriodKey, weekDaysLeft } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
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

  it('Wares is new when the week has turned since it was seen, not when only the day has', () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, shopUnlocked: true });
    const clock = useDebugClockStore();
    const news = useShopNews();
    expect(news.isNew('items')).toBe(true);
    news.see('items');
    expect(news.isNew('items')).toBe(false);
    const daysLeft = weekDaysLeft(dailyPeriodKey(clock.now()));
    for (let day = 1; day < daysLeft; day++) clock.skipToNextDay();
    expect(news.isNew('items')).toBe(false);
    clock.skipToNextDay();
    expect(news.isNew('items')).toBe(true);
  });

  it('Supplies never has a dot', () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, shopUnlocked: true });
    expect(useShopNews().isNew('supplies')).toBe(false);
  });
});
