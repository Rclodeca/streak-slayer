// @vitest-environment jsdom

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { SKIN_CATALOG, addDaysToDayKey, applyCritBoostEffect, createCharacter, createHabit, createRng, dailyPeriodKey, heroArt, GOLD_POUCHES, ITEM_CATALOG, ITEM_PRICES, maxEquipSlots, pouchGold, weekDaysLeft } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugClockStore } from '../../store/debugClockStore';
import { useHabitStore } from '../../store/habitStore';
import ShopSection from './ShopSection.vue';

enableAutoUnmount(afterEach);

describe('ShopSection', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    useCharacterStore().setCharacter(createCharacter(createRng(1), 'warrior'));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    const { current, dismiss } = useItemDropQueue();
    while (current.value) dismiss();
  });

  const stubPhone = () => vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));

  // Every Shop gate open, as for a hero who has reached them all.
  const OPEN_GATES = { shopUnlocked: true, servicesUnlocked: true, skillworkUnlocked: true, looksUnlocked: true, enchantUnlocked: true };
  function hero(gold: number, extra = {}) {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, level: 12, gold, ...OPEN_GATES, ...extra });
    return characterStore;
  }

  describe('on a phone', () => {
    beforeEach(stubPhone);

    it('dots the sides with something new, and clears each one once it is shown', async () => {
      hero(1000);
      const wrapper = mount(ShopSection);
      const dotted = () => wrapper.findAll('.shop-side').filter((side) => side.find('.side-new').exists()).map((side) => side.text());
      // Wares is showing, so it is already seen; Upgrades and Looks wait; Supplies never dots.
      expect(dotted()).toEqual(['Upgrades', 'Looks']);

      await wrapper.findAll('.shop-side')[2]!.trigger('click');
      expect(dotted()).toEqual(['Looks']);
      await wrapper.findAll('.shop-side')[3]!.trigger('click');
      expect(dotted()).toEqual([]);

      // A new day alone lights nothing; a new week lights Wares.
      const clock = useDebugClockStore();
      const daysLeft = weekDaysLeft(dailyPeriodKey(clock.now()));
      for (let day = 1; day < daysLeft; day++) clock.skipToNextDay();
      await wrapper.vm.$nextTick();
      expect(dotted()).toEqual([]);
      clock.skipToNextDay();
      await wrapper.vm.$nextTick();
      expect(dotted()).toEqual(['Wares']);
      await wrapper.findAll('.shop-side')[0]!.trigger('click');
      expect(dotted()).toEqual([]);
    });

    it('has four sides: Wares, Supplies, Upgrades and Looks', () => {
      hero(1000);
      const wrapper = mount(ShopSection);
      expect(wrapper.findAll('.shop-side').map((side) => side.text())).toEqual(['Wares', 'Supplies', 'Upgrades', 'Looks']);
      expect(wrapper.find('.shop-switch').attributes('aria-label')).toBe('Wares, Supplies, Upgrades or Looks');
    });

    it('opens Supplies with the Shop at level 7, while Upgrades is still sealed', async () => {
      hero(1000, { level: 7, servicesUnlocked: false, looksUnlocked: false });
      const wrapper = mount(ShopSection);
      expect(wrapper.find('.side-services').attributes('disabled')).toBeDefined();
      expect(wrapper.find('.side-supplies').attributes('disabled')).toBeUndefined();
      await wrapper.find('.side-supplies').trigger('click');
      expect(wrapper.findAll('.shop-ware-row').map((row) => row.find('.shop-name').text()).slice(-3)).toEqual(['Streak Freeze', 'Small Gold Pouch', 'Large Gold Pouch']);
    });

    describe('supplies', () => {
      const open = async () => {
        const wrapper = mount(ShopSection, { attachTo: document.body });
        await wrapper.find('.side-supplies').trigger('click');
        return wrapper;
      };
      const potion = (wrapper: ReturnType<typeof mount>, name: string) => wrapper.findAll('.shop-ware-row.tonic').find((row) => row.text().includes(name))!;

      it('lists the six potions, then the streak freeze and the two Gold Pouches for gems, in one list', async () => {
        hero(100000);
        const wrapper = await open();
        const rows = wrapper.findAll('.shop-ware-row');
        expect(rows.map((row) => row.find('.shop-name').text())).toEqual(['Health Potion', 'Crit Potion', 'Mending Potion', 'Antidote', 'Small EXP Potion', 'Large EXP Potion', 'Streak Freeze', 'Small Gold Pouch', 'Large Gold Pouch']);
        expect(rows.slice(-3).every((row) => row.find('.price').attributes('aria-label')?.endsWith('gems'))).toBe(true);
      });

      it('the EXP potions are priced in gems', async () => {
        hero(100000);
        const wrapper = await open();
        expect(potion(wrapper, 'Small EXP Potion').find('.price').attributes('aria-label')).toBe('30 gems');
        expect(potion(wrapper, 'Large EXP Potion').find('.price').attributes('aria-label')).toBe('80 gems');
      });

      it('an active boost shows days left', async () => {
        const today = dailyPeriodKey(useDebugClockStore().now());
        const characterStore = hero(100000);
        characterStore.setCharacter(applyCritBoostEffect(characterStore.character, today));
        const wrapper = await open();
        expect(potion(wrapper, 'Crit Potion').find('.shop-buy').text()).toBe('3d left');
        expect(potion(wrapper, 'Crit Potion').find('.shop-buy').attributes('disabled')).toBeDefined();
      });

      it('a bought potion reads Sold', async () => {
        const characterStore = hero(100000, { currentHealth: 1 });
        const wrapper = await open();
        await potion(wrapper, 'Health Potion').find('.shop-buy').trigger('click');
        expect(characterStore.character.gold).toBe(100000 - 60);
        expect(potion(wrapper, 'Health Potion').find('.shop-buy').text()).toBe('Sold');
      });

      it("each Gold Pouch adds its gold and takes its gems, once a day", async () => {
        const characterStore = hero(100);
        useAccountStore().account.gems = GOLD_POUCHES.small.gems + GOLD_POUCHES.large.gems + 2;
        const wrapper = await open();
        const row = (name: string) => wrapper.findAll('.shop-ware-row').find((r) => r.find('.shop-name').text() === name)!;
        await row('Small Gold Pouch').find('.shop-buy').trigger('click');
        await row('Large Gold Pouch').find('.shop-buy').trigger('click');
        const index = useBossStore().boss.index;
        expect(characterStore.character.gold).toBe(100 + pouchGold('small', index) + pouchGold('large', index));
        expect(useAccountStore().account.gems).toBe(2);
        expect(row('Small Gold Pouch').find('.shop-buy').text()).toBe('Sold');
      });
    });

    it("opens on Wares: this week's four, the restock, then the catalog", () => {
      hero(1000);
      const wrapper = mount(ShopSection);
      expect(wrapper.findAll('.shop-week-row')).toHaveLength(4);
      const html = wrapper.html();
      const order = ['shop-week', 'shop-restock', 'id="catalog"'].map((mark) => html.indexOf(mark));
      expect(order.every((at) => at >= 0)).toBe(true);
      expect([...order].sort((a, b) => a - b)).toEqual(order);
    });

    const weekTile = (wrapper: ReturnType<typeof mount>, i: number) => wrapper.findAll('.shop-week-row')[i];
    /** Taps a weekly tile, then Buy on its card. */
    const buyWeek = async (wrapper: ReturnType<typeof mount>, i: number) => {
      await weekTile(wrapper, i).trigger('click');
      document.body.querySelector<HTMLButtonElement>('.shop-card .shop-buy')!.click();
      await flushPromises();
    };

    it('Buy on a weekly card buys the ware and marks it Sold', async () => {
      const characterStore = hero(100000);
      const wrapper = mount(ShopSection, { attachTo: document.body });
      const ware = useAccountStore().account.weeklyStock!.wares[0];
      const price = ITEM_PRICES[ITEM_CATALOG.find((item) => item.id === ware.itemId)!.rarity];
      await buyWeek(wrapper, 0);
      expect(characterStore.character.gold).toBe(100000 - price);
      expect(weekTile(wrapper, 0).find('.catalog-price').text()).toBe('Sold');
    });

    it('too little gold marks the tiles short and disables Buy on the card', async () => {
      hero(0);
      const wrapper = mount(ShopSection, { attachTo: document.body });
      const tiles = wrapper.findAll('.shop-week-row');
      expect(tiles).toHaveLength(4);
      for (const tile of tiles) expect(tile.classes()).toContain('short');
      await tiles[0].trigger('click');
      expect(document.body.querySelector('.shop-card .shop-buy')!.hasAttribute('disabled')).toBe(true);
    });

    it('with full slots, Buy offers the swap and charges nothing yet', async () => {
      const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment').slice(0, 4).map((item) => item.id);
      const characterStore = hero(100000, { ownedItemIds: gear, equippedItemIds: gear });
      expect(gear.length).toBe(maxEquipSlots(characterStore.character));
      const wrapper = mount(ShopSection, { attachTo: document.body });
      await buyWeek(wrapper, 0);
      expect(useItemDropQueue().offer.value).not.toBeNull();
      expect(characterStore.character.gold).toBe(100000);
    });

    describe('services', () => {
      const services = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('.shop-ware-row.service');
      const cards = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('.upgrade-card');
      const card = (wrapper: ReturnType<typeof mount>, name: string) => cards(wrapper).find((c) => c.find('.shop-name').text() === name)!;
      const worn = ITEM_CATALOG.filter((item) => item.type === 'equipment').slice(0, 1).map((item) => item.id);
      const wearing = { ownedItemIds: worn, equippedItemIds: worn };
      const open = async () => {
        const wrapper = mount(ShopSection, { attachTo: document.body });
        await wrapper.find('.side-services').trigger('click');
        return wrapper;
      };

      it('all four upgrades are open at once, each with its own price, and nothing for gems', async () => {
        useHabitStore().setHabits([createHabit('Read', 'daily', 'easy', false, createRng(3))]);
        hero(100000, wearing);
        const wrapper = await open();
        expect(cards(wrapper).map((c) => c.find('.shop-name').text())).toEqual(['Item slots', 'Overdrive', 'Reroll', 'Enchant']);
        expect(cards(wrapper).map((c) => c.find('.shop-buy .price').attributes('aria-label'))).toEqual(['255 gold', '385 gold', '145 gold', '1370 gold']);
        expect(cards(wrapper).every((c) => c.find('.shop-buy').attributes('disabled') === undefined)).toBe(true);
        expect(card(wrapper, 'Item slots').find('.shop-text').text()).toBe('Increase item slots by one.');
        expect(card(wrapper, 'Item slots').find('.service-change').text()).toBe('4 → 5 slots');
        expect(card(wrapper, 'Reroll').find('.service-scene').attributes('src')).toMatch(/sprites\/services\/reroll-scene\.png$/);
        expect(wrapper.find('.upgrade-card .ribbon').exists()).toBe(false);
        expect(wrapper.find('.service-next').exists()).toBe(false);
        expect(wrapper.text()).not.toMatch(/\dd left/);
        expect(services(wrapper)).toHaveLength(0);
      });

      it('is called Upgrades, its title above the four cards; no Services anywhere on the Shop tab', async () => {
        hero(100000);
        const wrapper = await open();
        const titles = wrapper.findAll('.section-title').map((t) => t.text());
        expect(titles[0]).toBe('Upgrades');
        const html = wrapper.html();
        expect(html.indexOf('section-title')).toBeLessThan(html.indexOf('upgrade-card'));
        expect(wrapper.text()).not.toContain('Services');
        expect(wrapper.find('.shop-switch').attributes('aria-label')).not.toContain('Services');
      });

      it('with nothing to work on, the price shows greyed and dead', async () => {
        useHabitStore().setHabits([]);
        hero(100000);
        const wrapper = await open();
        for (const name of ['Enchant', 'Reroll']) {
          const buy = card(wrapper, name).find('.shop-buy');
          expect(buy.find('.price').exists()).toBe(true);
          expect(buy.classes()).not.toContain('short');
          expect(buy.attributes('disabled')).toBeDefined();
        }
      });

      it('short on gold is disabled and slots at 8 read Full', async () => {
        hero(0);
        const wrapper = await open();
        expect(card(wrapper, 'Item slots').find('.shop-buy').attributes('disabled')).toBeDefined();
        wrapper.unmount();
        hero(100000, { slotUpgrades: 4 });
        const full = await open();
        expect(card(full, 'Item slots').find('.shop-buy').text()).toBe('Full');
        expect(card(full, 'Item slots').find('.service-change').exists()).toBe(false);
      });

      it('Item slots buys one slot in one tap', async () => {
        useHabitStore().setHabits([]);
        const characterStore = hero(100000);
        const wrapper = await open();
        await card(wrapper, 'Item slots').find('.shop-buy').trigger('click');
        expect(maxEquipSlots(characterStore.character)).toBe(5);
      });

      it('Reroll opens the picker instead of buying', async () => {
        useHabitStore().setHabits([createHabit('Read', 'daily', 'easy', false, createRng(3))]);
        const characterStore = hero(100000);
        const wrapper = await open();
        await card(wrapper, 'Reroll').find('.shop-buy').trigger('click');
        await flushPromises();
        expect(characterStore.character.gold).toBe(100000);
        expect(document.querySelector('.reroll-row')).not.toBeNull();
        wrapper.unmount();
      });
    });

    describe('the Vault', () => {
      const warrior = SKIN_CATALOG.filter((skin) => skin.heroClass === 'warrior');
      const mage = SKIN_CATALOG.find((skin) => skin.heroClass === 'cleric')!;
      const open = async () => {
        const wrapper = mount(ShopSection, { attachTo: document.body });
        await wrapper.find('.side-vault').trigger('click');
        return wrapper;
      };
      const card = (name: string, root: Document | HTMLElement = document) => [...root.querySelectorAll<HTMLElement>('.skin-card')].find((c) => c.querySelector('.shop-name')!.textContent === name)!;
      const tap = async (el: HTMLElement) => {
        el.click();
        await flushPromises();
      };

      it("shows the class being played under its name, Browse more, then the home base and arena", async () => {
        hero(0);
        const wrapper = await open();
        const html = wrapper.html();
        const order = ['Warrior', 'skin-more', 'Home base', 'Arena'].map((mark) => html.indexOf(mark));
        expect(order.every((at) => at >= 0)).toBe(true);
        expect([...order].sort((a, b) => a - b)).toEqual(order);
        expect(wrapper.find('.skin-more').text()).toContain('Mage · Ranger');
        expect(card('Starter').textContent).toContain('Worn');
        expect(card(warrior[0].name).querySelector('.price')!.getAttribute('aria-label')).toBe(`${warrior[0].gems} gems`);
        expect(wrapper.text()).not.toContain(mage.name);
      });

      it('a card opens its popup, and Buy spends the gems and wears it', async () => {
        hero(0);
        useAccountStore().account.gems = warrior[0].gems;
        await open();
        await tap(card(warrior[0].name));
        const popup = document.querySelector<HTMLElement>('.skin-popup')!;
        expect(popup.textContent).toContain('Warrior skin.');
        expect(popup.querySelector('.skin-close')!.textContent).toBe('Cancel');
        await tap(popup.querySelector<HTMLElement>('.shop-buy')!);
        expect(useAccountStore().account.gems).toBe(0);
        expect(heroArt(useAccountStore().account, 'warrior')).toBe(warrior[0].art);
        expect(document.querySelector('.skin-popup')).toBeNull();
        expect(card(warrior[0].name).textContent).toContain('Worn');
        expect(card('Starter').textContent).toContain('Owned');
      });

      it('too few gems grey out Buy, with no shortfall line', async () => {
        hero(0);
        useAccountStore().account.gems = warrior[0].gems - 3;
        await open();
        await tap(card(warrior[0].name));
        const popup = document.querySelector<HTMLElement>('.skin-popup')!;
        expect(popup.querySelector<HTMLButtonElement>('.shop-buy')!.disabled).toBe(true);
        expect(popup.textContent).not.toContain('more gems needed');
      });

      it('an owned look is worn from its popup', async () => {
        hero(0);
        useAccountStore().account.gems = warrior[0].gems;
        useAccountStore().buySkin(warrior[0].id);
        await open();
        await tap(card('Starter'));
        await tap(document.querySelector<HTMLElement>('.skin-popup .skin-wear')!);
        expect(heroArt(useAccountStore().account, 'warrior')).toBe('player/warrior');
        expect(card(warrior[0].name).textContent).toContain('Owned');
      });

      it("Browse more opens the other classes' skins, bought now and worn on their next run", async () => {
        hero(0);
        useAccountStore().account.gems = mage.gems;
        const wrapper = await open();
        await wrapper.find('.skin-more').trigger('click');
        await flushPromises();
        const sheet = document.querySelector<HTMLElement>('.modal-content.sheet')!;
        expect(sheet.textContent).toContain('More heroes');
        expect(sheet.textContent).toContain('Mage');
        expect(sheet.textContent).toContain('Ranger');
        await tap(card(mage.name, sheet));
        expect(document.querySelector('.skin-popup')!.textContent).toContain('Worn on your next Mage run.');
        await tap(document.querySelector<HTMLElement>('.skin-popup .shop-buy')!);
        expect(heroArt(useAccountStore().account, 'cleric')).toBe(mage.art);
        expect(heroArt(useAccountStore().account, 'warrior')).toBe('player/warrior');
        await tap(card(mage.name, sheet));
        const popup = document.querySelector<HTMLElement>('.skin-popup')!;
        expect(popup.querySelector('.skin-wear')).toBeNull();
        expect(popup.querySelector('.skin-close')!.textContent).toBe('Close');
      });
    });

    it('a new week redraws the stock, and a new day does not', async () => {
      hero(1000);
      mount(ShopSection);
      const clock = useDebugClockStore();
      const week = () => useAccountStore().account.weeklyStock!;
      const first = week();
      const daysLeft = weekDaysLeft(dailyPeriodKey(clock.now()));
      for (let day = 1; day < daysLeft; day++) clock.skipToNextDay();
      await flushPromises();
      expect(week()).toBe(first);
      clock.skipToNextDay();
      await flushPromises();
      expect(week().weekKey).toBe(addDaysToDayKey(first.weekKey, 7));
    });
  });

  it('desktop shows an Open shop button that opens the modal', async () => {
    hero(1000);
    const wrapper = mount(ShopSection, { attachTo: document.body });
    expect(wrapper.find('.shop-week').exists()).toBe(false);
    await wrapper.find('.open-shop').trigger('click');
    await flushPromises();
    expect(document.querySelector('.shop-scene')).not.toBeNull();
    expect(document.querySelector('.shop-week')).not.toBeNull();
  });

  it('on desktop, buying an item with every slot full closes the shop so its popup is on top', async () => {
    const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment').slice(0, 4).map((item) => item.id);
    hero(100000, { ownedItemIds: gear, equippedItemIds: gear });
    const wrapper = mount(ShopSection, { attachTo: document.body });
    await wrapper.find('.open-shop').trigger('click');
    await flushPromises();
    document.querySelector<HTMLElement>('.shop-week-row')!.click();
    await flushPromises();
    document.querySelector<HTMLButtonElement>('.shop-card .shop-buy')!.click();
    await flushPromises();
    expect(useItemDropQueue().current.value).not.toBeNull();
    expect(document.querySelector('.shop-scene')).toBeNull();
  });
});
