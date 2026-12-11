// @vitest-environment jsdom

import { enableAutoUnmount, mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { ITEM_CATALOG, createCharacter, createRng, dailyPeriodKey, weekDaysLeft, weekStartOf } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugClockStore } from '../../store/debugClockStore';
import ShopWares from './ShopWares.vue';

/** Presses Restock and waits out the rows' sweep. */
async function restock(wrapper: ReturnType<typeof mount>) {
  vi.useFakeTimers();
  await wrapper.find('.shop-restock-key').trigger('click');
  await vi.advanceTimersByTimeAsync(1000);
  vi.useRealTimers();
}

enableAutoUnmount(afterEach);

describe('ShopWares', () => {
  const of = (rarity: string) => ITEM_CATALOG.filter((item) => item.rarity === rarity);
  const [epicA, epicB, epicC] = of('epic');
  const [rareA, rareB, rareC] = of('rare');
  const worn = of('uncommon')[0];
  let today = '';

  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    today = dailyPeriodKey(useDebugClockStore().now());
    const hero = { ...createCharacter(createRng(1), 'warrior'), level: 12, gold: 100000, ownedItemIds: [worn.id], equippedItemIds: [worn.id] };
    useCharacterStore().setCharacter(hero);
    const accountStore = useAccountStore();
    accountStore.recordFound([epicB.id, epicC.id, worn.id]);
    accountStore.setWeeklyStock({
      weekKey: weekStartOf(today),
      wares: [{ itemId: epicA.id }, { itemId: epicB.id, deal: true }, { itemId: rareA.id, sold: true }, { itemId: rareB.id }],
      dryStocks: 0,
    });
  });

  afterEach(() => {
    const { current, dismiss } = useItemDropQueue();
    while (current.value) dismiss();
  });

  it("shows the weekly shop's four as item rows, the days left, a deal's tag and a sold one", () => {
    const wrapper = mount(ShopWares);
    const tiles = wrapper.findAll('.shop-week-row');
    expect(tiles.map((tile) => tile.attributes('aria-label'))).toEqual([epicA.name, epicB.name, rareA.name, rareB.name]);
    expect(tiles.every((tile) => tile.classes('shop-item-row'))).toBe(true);
    expect(tiles[0].find('.shop-name').text()).toBe(epicA.name);
    expect(wrapper.find('.week-head .cloth-aside').text()).toBe(`${weekDaysLeft(today)}d left`);
    expect(tiles[1].find('.deal-tag').text()).toBe('30%');
    expect(tiles[1].find('.catalog-price').attributes('aria-label')).toBe('370 gold');
    expect(tiles[0].find('.deal-tag').exists()).toBe(false);
    expect(tiles[0].find('.catalog-price').attributes('aria-label')).toBe('1235 gold');
    expect(tiles[2].find('.catalog-price').text()).toBe('Sold');
  });

  it('drops the deal tag once a ware is bought, though it is found now', () => {
    useAccountStore().recordFound([rareA.id]);
    const wrapper = mount(ShopWares);
    expect(wrapper.findAll('.shop-week-row')[2].find('.deal-tag').exists()).toBe(false);
  });

  it('opens a tapped weekly ware on its card, and Buy wears it with a slot open', async () => {
    const wrapper = mount(ShopWares, { attachTo: document.body });
    await wrapper.findAll('.shop-week-row')[0].trigger('click');
    const buy = document.body.querySelector<HTMLButtonElement>('.shop-card .shop-buy')!;
    expect(buy.textContent).toContain('1,235');
    buy.click();
    await wrapper.vm.$nextTick();
    expect(useCharacterStore().character.equippedItemIds).toContain(epicA.id);
    expect(wrapper.findAll('.shop-week-row')[0].find('.catalog-price').text()).toBe('Sold');
  });

  it('lists the permanent shop in one grid, best first, priced: a found epic at 740, no unfound rare, the worn item Owned', () => {
    const wrapper = mount(ShopWares);
    expect(wrapper.find('#catalog').text()).toContain('Permanent shop');
    const tile = (id: string) => wrapper.find(`.catalog-tile[data-item="${id}"]`);
    expect(tile(rareC.id).exists()).toBe(false);
    const rarities = wrapper.findAll('#catalog ~ .catalog-grid .catalog-tile').map((t) => ITEM_CATALOG.find((item) => item.id === t.attributes('data-item'))!.rarity);
    expect([...new Set(rarities)]).toEqual(['epic', 'uncommon', 'common']);
    expect(tile(epicC.id).find('.catalog-price').attributes('aria-label')).toBe('740 gold');
    expect(tile(worn.id).find('.catalog-price').text()).toBe('Owned');
  });

  it('switches the permanent shop to rows and back, and remembers the pick', async () => {
    const wrapper = mount(ShopWares);
    const key = (name: string) => wrapper.find(`.shop-view-key[aria-label="${name}"]`);
    expect(key('Grid').attributes('aria-pressed')).toBe('true');
    expect(wrapper.find('.catalog-list').exists()).toBe(false);
    await key('List').trigger('click');
    const row = (id: string) => wrapper.find(`.catalog-list .shop-item-row[data-item="${id}"]`);
    expect(wrapper.find('.catalog-grid').exists()).toBe(false);
    expect(row(epicC.id).find('.shop-name').text()).toBe(epicC.name);
    expect(row(epicC.id).find('.catalog-price').attributes('aria-label')).toBe('740 gold');
    expect(row(worn.id).find('.catalog-price').text()).toBe('Owned');
    expect(mount(ShopWares).find('.catalog-list').exists()).toBe(true);
    await key('Grid').trigger('click');
    expect(wrapper.find('.catalog-grid').exists()).toBe(true);
  });

  it('opens a tapped item on its card, and Buy wears it with a slot open', async () => {
    const wrapper = mount(ShopWares, { attachTo: document.body });
    await wrapper.find(`.catalog-tile[data-item="${epicC.id}"]`).trigger('click');
    const buy = () => document.body.querySelector<HTMLButtonElement>('.offer-acts .shop-buy');
    expect(buy()?.textContent).toContain('740');
    buy()!.click();
    await flushPromises();
    expect(useCharacterStore().character.equippedItemIds).toContain(epicC.id);
    expect(useCharacterStore().character.gold).toBe(100000 - 740);
    expect(buy()).toBeNull();
  });

  it('reads Owned on the card of a worn item', async () => {
    const wrapper = mount(ShopWares, { attachTo: document.body });
    await wrapper.find(`.catalog-tile[data-item="${worn.id}"]`).trigger('click');
    expect(document.body.querySelector('.offer-acts .shop-buy')?.textContent).toBe('Owned');
    expect(document.body.querySelector('.card-note')?.textContent).toBe('You wear this.');
  });

  it('prices the restock key in gold first, then gems, and greys it once both are used', async () => {
    const accountStore = useAccountStore();
    accountStore.account.gems = 30;
    const wrapper = mount(ShopWares);
    const key = () => wrapper.find('.shop-restock-key');
    expect(key().find('.price').attributes('aria-label')).toBe('250 gold');
    await restock(wrapper);
    expect(useCharacterStore().character.gold).toBe(99750);
    expect(key().find('.price').attributes('aria-label')).toBe('15 gems');
    expect(key().attributes('disabled')).toBeUndefined();
    await restock(wrapper);
    expect(accountStore.account.gems).toBe(15);
    expect(key().attributes('disabled')).toBeDefined();
    expect(key().text()).toBe('Restock');
  });

  describe('pinning', () => {
    const pinKey = () => document.body.querySelector<HTMLButtonElement>('.shop-card .pin-key');

    it('puts a pin key on a weekly ware\'s card, and pinning marks its row and the card', async () => {
      const wrapper = mount(ShopWares, { attachTo: document.body });
      await wrapper.findAll('.shop-week-row')[0].trigger('click');
      expect(pinKey()!.getAttribute('aria-pressed')).toBe('false');
      expect(document.body.querySelector('.shop-card .card-pinned')).toBeNull();
      pinKey()!.click();
      await wrapper.vm.$nextTick();
      expect(pinKey()!.getAttribute('aria-pressed')).toBe('true');
      expect(document.body.querySelector('.shop-card .card-pinned')!.textContent).toContain('Pinned');
      expect(wrapper.findAll('.shop-week-row')[0].find('.pin-strip').exists()).toBe(true);
      expect(wrapper.findAll('.shop-week-row')[1].find('.pin-strip').exists()).toBe(false);
      expect(useAccountStore().account.weeklyStock!.wares[0]).toMatchObject({ itemId: epicA.id, pinned: true });
      pinKey()!.click();
      await wrapper.vm.$nextTick();
      expect(wrapper.findAll('.shop-week-row')[0].find('.pin-strip').exists()).toBe(false);
    });

    it('has no pin key on a sold ware, a permanent shop item, and no close ×', async () => {
      const wrapper = mount(ShopWares, { attachTo: document.body });
      await wrapper.findAll('.shop-week-row')[2].trigger('click');
      expect(pinKey()).toBeNull();
      expect(document.body.querySelector('.shop-card .modal-close')).toBeNull();
      await wrapper.find(`.catalog-tile[data-item="${epicC.id}"]`).trigger('click');
      expect(pinKey()).toBeNull();
    });

    it('keeps pinned wares through the restock key, and greys the key with every ware pinned', async () => {
      const accountStore = useAccountStore();
      accountStore.account.gems = 30;
      accountStore.setWeeklyStock({ ...accountStore.account.weeklyStock!, wares: accountStore.account.weeklyStock!.wares.map((w) => (w.itemId === epicA.id ? { ...w, pinned: true as const } : w)) });
      const wrapper = mount(ShopWares);
      await restock(wrapper);
      expect(wrapper.findAll('.shop-week-row')[0].attributes('data-item')).toBe(epicA.id);
      expect(wrapper.findAll('.shop-week-row')[0].find('.pin-strip').exists()).toBe(true);
      expect(wrapper.findAll('.shop-week-row')).toHaveLength(4);
      accountStore.setWeeklyStock({ ...accountStore.account.weeklyStock!, wares: accountStore.account.weeklyStock!.wares.map((w) => ({ ...w, pinned: true as const })) });
      await wrapper.vm.$nextTick();
      expect(wrapper.find('.shop-restock-key').attributes('disabled')).toBeDefined();
      expect(wrapper.find('.shop-restock-key .price').exists()).toBe(false);
      expect(wrapper.find('.shop-restock-note').text()).toBe('Every item is pinned');
    });

    it('greys the pin key, and says why, once the limit is pinned', async () => {
      const accountStore = useAccountStore();
      accountStore.setWeeklyStock({ ...accountStore.account.weeklyStock!, wares: accountStore.account.weeklyStock!.wares.map((w) => (w.itemId === epicA.id || w.itemId === epicB.id ? { ...w, pinned: true as const } : w)) });
      const wrapper = mount(ShopWares, { attachTo: document.body });
      await wrapper.findAll('.shop-week-row')[3].trigger('click');
      expect(pinKey()!.disabled).toBe(true);
      expect(document.body.querySelector('.shop-card')!.textContent).toContain('Pin limit reached');
      await wrapper.findAll('.shop-week-row')[0].trigger('click');
      expect(pinKey()!.disabled).toBe(false);
    });
  });
});
