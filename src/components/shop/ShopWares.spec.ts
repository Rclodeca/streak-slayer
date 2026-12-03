// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { ITEM_CATALOG, createCharacter, createRng, dailyPeriodKey, weekDaysLeft, weekStartOf } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugClockStore } from '../../store/debugClockStore';
import ShopWares from './ShopWares.vue';

enableAutoUnmount(afterEach);

describe('ShopWares', () => {
  const of = (rarity: string) => ITEM_CATALOG.filter((item) => item.rarity === rarity);
  const [epicA, epicB, epicC] = of('epic');
  const [rareA, rareB, rareC] = of('rare');
  const worn = of('uncommon')[0];
  let today = '';

  beforeEach(() => {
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

  it("shows this week's four on velvet, the days left, a deal's tag and a sold one", () => {
    const wrapper = mount(ShopWares);
    const tiles = wrapper.findAll('.shop-week-tile');
    expect(tiles.map((tile) => tile.find('.shop-name').text())).toEqual([epicA.name, epicB.name, rareA.name, rareB.name]);
    expect(wrapper.find('.week-head .cloth-aside').text()).toBe(`${weekDaysLeft(today)}d left`);
    expect(tiles[1].find('.deal-tag').text()).toBe('30%');
    expect(tiles[1].find('.price').attributes('aria-label')).toBe('370 gold');
    expect(tiles[0].find('.deal-tag').exists()).toBe(false);
    expect(tiles[0].find('.price').attributes('aria-label')).toBe('1235 gold');
    expect(tiles[2].find('.shop-buy').text()).toBe('Out of stock');
  });

  it('buys a weekly ware through the drop popup', async () => {
    const wrapper = mount(ShopWares);
    await wrapper.findAll('.shop-week-tile')[0].find('.shop-buy').trigger('click');
    expect(useItemDropQueue().current.value?.id).toBe(epicA.id);
  });

  it('lists the permanent shop by rarity: a found epic to tap and buy, an unfound rare as a dark shape, the worn item Owned', async () => {
    const wrapper = mount(ShopWares);
    expect(wrapper.find('#catalog').exists()).toBe(true);
    const tile = (id: string) => wrapper.find(`.catalog-tile[data-item="${id}"]`);
    expect(tile(rareC.id).classes()).toContain('unfound');
    expect(tile(rareC.id).element.tagName).not.toBe('BUTTON');
    expect(tile(worn.id).text()).toBe('Owned');
    expect(wrapper.find('.catalog-peek').exists()).toBe(false);
    await tile(epicC.id).trigger('click');
    const peek = wrapper.find('.catalog-peek');
    expect(peek.find('.shop-name').text()).toBe(epicC.name);
    expect(peek.find('.price').attributes('aria-label')).toBe('740 gold');
    await peek.find('.shop-buy').trigger('click');
    expect(useItemDropQueue().offer.value).toMatchObject({ price: 740 });
  });

  it('counts each rarity found', () => {
    const wrapper = mount(ShopWares);
    const head = wrapper.findAll('.catalog-rarity').find((h) => h.text().startsWith('Epics'))!;
    expect(head.text()).toContain(`2 of ${of('epic').length} found`);
  });

  it('greys the restock key once it has been used today', async () => {
    const accountStore = useAccountStore();
    accountStore.account.gems = 30;
    const wrapper = mount(ShopWares);
    const key = () => wrapper.find('.shop-restock-key');
    expect(key().attributes('disabled')).toBeUndefined();
    await key().trigger('click');
    expect(accountStore.account.gems).toBe(20);
    expect(key().attributes('disabled')).toBeDefined();
    expect(key().text()).toBe('Restocked today');
  });
});
