// @vitest-environment jsdom

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { ITEM_CATALOG, MAX_EQUIP_SLOTS, characterGold, sellPrice, slotPrice } from '../../game-engine';
import { useCharacterStore } from '../../store/characterStore';
import ItemDropPopup from './ItemDropPopup.vue';

enableAutoUnmount(afterEach);

describe('ItemDropPopup', () => {
  let pinia: ReturnType<typeof createPinia>;

  beforeEach(() => {
    pinia = createPinia();
    setActivePinia(pinia);
  });

  // The queue is a module-scope singleton, so drain it between tests.
  afterEach(() => {
    const { current, dismiss } = useItemDropQueue();
    while (current.value) dismiss();
  });

  // Every slot full, so each drop waits on Drop or Sell. The real Teleport
  // is kept (not stubbed) so the popup's elements survive re-renders and keep
  // their scroll position, as in the app.
  function mountWithDrops(count: number) {
    const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment').slice(0, 4 + count);
    const equipped = gear.slice(0, 4).map((item) => item.id);
    const characterStore = useCharacterStore();
    // A boss drop is owned (characterStore.addDroppedItems) before it is queued.
    characterStore.character = { ...characterStore.character, ownedItemIds: gear.map((item) => item.id), equippedItemIds: equipped };
    useItemDropQueue().enqueueDrops(gear.slice(4));
    return mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
  }

  const rows = () => [...document.querySelectorAll<HTMLLIElement>('.swap-list > .swap-row:not(.swap-unlock)')];
  const sellOf = (row: HTMLLIElement) => row.querySelector<HTMLButtonElement>('.swap-sell')!;
  const unlockRow = () => document.querySelector<HTMLLIElement>('.swap-unlock');
  const cta = () => document.querySelector<HTMLButtonElement>('.modal-footer .swap-cta')!;
  const gold = () => characterGold(useCharacterStore().character);
  const worn = () => useCharacterStore().character.equippedItemIds.map((id) => ITEM_CATALOG.find((item) => item.id === id)!);
  const amount = (price: number) => price.toLocaleString('en-US');
  const dropped = () => ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
  const rowOf = (itemId: string) => rows().find((row) => row.textContent!.includes(ITEM_CATALOG.find((item) => item.id === itemId)!.name))!;

  it('pins Or and the Drop button in the footer, outside the scrolling area', () => {
    mountWithDrops(1);
    expect(cta()).not.toBeNull();
    expect(document.querySelector('.modal-scroll .swap-cta')).toBeNull();
    expect(document.querySelector('.modal-footer .swap-or')!.textContent).toBe('Or');
    expect(document.querySelectorAll('.modal-footer button')).toHaveLength(1);
  });

  it('opens the next drop scrolled back to the top', async () => {
    mountWithDrops(2);
    const scroller = document.querySelector('.modal-scroll')!;
    scroller.scrollTop = 300;

    cta().click();
    await flushPromises();

    expect(document.querySelector('.modal-scroll')).toBe(scroller);
    expect(scroller.scrollTop).toBe(0);
  });

  it('shows the new item as the big card with a New tag, then Gear full and the slot count', () => {
    mountWithDrops(1);
    expect(document.querySelector('.swap-card .hero')!.textContent).toContain(dropped().name);
    expect(document.querySelector('.swap-card .item-tag')!.textContent).toBe('New');
    expect(document.querySelector('.full-banner')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Gear full! 4/4');
    expect(document.querySelector('.replace-label')!.textContent).toBe('Sell one to make room');
    expect(document.querySelector('.dropped-by')).toBeNull();
  });

  it('lists every worn item with its stats and a Sell button showing its sale price', () => {
    mountWithDrops(1);
    expect(rows()).toHaveLength(4);
    worn().forEach((item) => {
      const row = rowOf(item.id);
      expect(row.querySelector('.gear-text.short')).not.toBeNull();
      expect(row.classList.contains(`rarity-${item.rarity}`)).toBe(true);
      expect(sellOf(row).textContent).toContain(`Sell`);
      expect(sellOf(row).textContent).toContain(`+${amount(sellPrice(item.rarity))}`);
    });
  });

  it('Sell on a worn item sells it and wears the new one', async () => {
    mountWithDrops(1);
    const sold = worn()[3];
    const start = gold();
    sellOf(rowOf(sold.id)).click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(sold.rarity));
    expect(useCharacterStore().character.equippedItemIds).toContain(dropped().id);
    expect(useCharacterStore().character.equippedItemIds).not.toContain(sold.id);
  });

  it('Drop sells the new item and the gear stays', async () => {
    mountWithDrops(1);
    const equipped = [...useCharacterStore().character.equippedItemIds];
    expect(cta().textContent).toContain(`Drop ${dropped().name}`);
    expect(cta().querySelector('.swap-gain')!.textContent).toContain(`+${amount(sellPrice(dropped().rarity))}`);
    const start = gold();
    cta().click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(dropped().rarity));
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
  });

  it('after a sale the next drop lists the gear as it is now', async () => {
    mountWithDrops(2);
    const sold = worn()[0];
    sellOf(rowOf(sold.id)).click();
    await flushPromises();
    expect(rows()).toHaveLength(4);
    expect(rows().some((row) => row.textContent!.includes(sold.name))).toBe(false);
    expect(rows().some((row) => row.textContent!.includes(dropped().name))).toBe(true);
  });

  it('the backdrop does not sell a boss drop', async () => {
    mountWithDrops(1);
    const start = gold();
    document.querySelector<HTMLElement>('.modal-backdrop')!.click();
    await flushPromises();
    expect(gold()).toBe(start);
    expect(useItemDropQueue().current.value).not.toBeNull();
    expect(document.querySelector('.modal-close')).toBeNull();
  });

  it('an enchanted worn item keeps its enchant in the list', async () => {
    mountWithDrops(1);
    const characterStore = useCharacterStore();
    const enchanted = characterStore.character.equippedItemIds[1];
    characterStore.character = { ...characterStore.character, doubledItemIds: [enchanted] };
    await flushPromises();
    expect(rows().map((row) => row.classList.contains('enchanted'))).toEqual(worn().map((item) => item.id === enchanted));
  });

  it('wears a drop that waited out a death once a slot is free, instead of asking what to sell', async () => {
    const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment').slice(0, 5);
    const wornIds = gear.slice(0, 4).map((item) => item.id);
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: gear.map((item) => item.id), equippedItemIds: wornIds };
    const { triggerDeath, dismiss } = useDeathScreen();
    triggerDeath(); // the kill and the fall land in one pass: nothing equips while the hero is down
    useItemDropQueue().enqueueDrops([gear[4]]);
    mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
    // Rise again: the death's setback takes one worn item, freeing a slot.
    characterStore.character = { ...characterStore.character, ownedItemIds: gear.map((item) => item.id).filter((id) => id !== wornIds[3]), equippedItemIds: wornIds.slice(0, 3) };
    const start = gold();
    dismiss();
    await flushPromises();
    expect(characterStore.character.equippedItemIds).toContain(gear[4].id);
    expect(gold()).toBe(start);
    expect(document.querySelector('.swap-list')).toBeNull();
  });

  it('keeps the big item card where nothing needs choosing', () => {
    const item = ITEM_CATALOG.find((i) => i.type === 'equipment')!;
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [item.id], equippedItemIds: [] };
    useItemDropQueue().enqueueDrops([item]); // a slot is open, so it equips and only announces itself
    mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
    expect(characterStore.character.equippedItemIds).toContain(item.id);
    expect(document.querySelector('.hero')).not.toBeNull();
    expect(document.querySelector('.swap-list')).toBeNull();
  });

  const offerOf = (price: number) => {
    let paid = 0;
    return { offer: { price, currency: 'gold' as const, pay: () => (paid++, true) }, paid: () => paid };
  };

  it('a shop item with room asks to Purchase Item and pays only on Buy', async () => {
    const item = ITEM_CATALOG.find((i) => i.type === 'equipment')!;
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [item.id], equippedItemIds: [] };
    const { offer, paid } = offerOf(120);
    useItemDropQueue().offerItem(item, offer);
    mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
    await flushPromises();
    expect(document.body.textContent).toContain('Purchase Item');
    expect(document.querySelector('.dropped-by')).toBeNull();
    expect(characterStore.character.equippedItemIds).not.toContain(item.id);
    expect(paid()).toBe(0);
    document.querySelector<HTMLButtonElement>('.offer-acts .shop-buy')!.click();
    await flushPromises();
    expect(paid()).toBe(1);
    expect(characterStore.character.equippedItemIds).toContain(item.id);
  });

  // Every slot full, then a shop item queued. The shop's pay hands the item over;
  // here it's owned up front.
  function mountWithOffer(price = 120) {
    const wrapper = mountWithDrops(0);
    const item = ITEM_CATALOG.filter((i) => i.type === 'equipment')[5];
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [...characterStore.character.ownedItemIds, item.id] };
    const made = offerOf(price);
    useItemDropQueue().offerItem(item, made.offer);
    return { wrapper, item, ...made };
  }

  it('a shop item with full slots is a Purchase: the price on the card, and Sell pays and swaps it in', async () => {
    const { wrapper, item, paid } = mountWithOffer(120);
    await flushPromises();
    expect(document.querySelector('.modal-header h3')!.textContent).toBe('Purchase');
    expect(document.querySelector('.swap-card .swap-cost')!.textContent!.trim()).toBe('120');
    const sold = worn()[2];
    expect(paid()).toBe(0);
    sellOf(rowOf(sold.id)).click();
    await flushPromises();
    expect(paid()).toBe(1);
    expect(useCharacterStore().character.equippedItemIds).toContain(item.id);
    expect(useCharacterStore().character.equippedItemIds).not.toContain(sold.id);
    wrapper.unmount();
  });

  it('Cancel on a purchase pays and sells nothing', async () => {
    const { wrapper, paid } = mountWithOffer(120);
    await flushPromises();
    const equipped = [...useCharacterStore().character.equippedItemIds];
    const start = gold();
    expect(cta().textContent!.trim()).toBe('Cancel');
    expect(document.querySelector('.swap-or')).toBeNull(); // Or is a boss drop's only
    cta().click();
    await flushPromises();
    expect(paid()).toBe(0);
    expect(gold()).toBe(start);
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
    expect(useItemDropQueue().current.value).toBeNull();
    wrapper.unmount();
  });

  it('the X on a purchase cancels it without paying or selling', async () => {
    const { wrapper, paid } = mountWithOffer(120);
    await flushPromises();
    const start = gold();
    document.querySelector<HTMLButtonElement>('.modal-close')!.click();
    await flushPromises();
    expect(paid()).toBe(0);
    expect(gold()).toBe(start);
    expect(useItemDropQueue().current.value).toBeNull();
    wrapper.unmount();
  });

  describe('Unlock a slot', () => {
    // A buy within half a second of the last is a double tap (useServices), so each test starts later.
    let day = 1;
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2027, 0, day++));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    // A hero whose level has opened Item slots, with `gold` to spend.
    function richHero(gold: number) {
      const characterStore = useCharacterStore();
      characterStore.character = { ...characterStore.character, level: 30, gold };
    }

    it('shows when the hero can afford a slot, at its price', () => {
      mountWithDrops(1);
      richHero(1000);
      return flushPromises().then(() => {
        expect(unlockRow()!.textContent).toContain('Unlock a slot');
        expect(unlockRow()!.querySelector('.swap-sell')!.textContent!.trim()).toBe(amount(slotPrice(0)!));
      });
    });

    it('is hidden when the hero cannot afford it', async () => {
      mountWithDrops(1);
      richHero(slotPrice(0)! - 1);
      await flushPromises();
      expect(unlockRow()).toBeNull();
    });

    it('is hidden when every slot is bought', async () => {
      mountWithDrops(1);
      richHero(100000);
      const characterStore = useCharacterStore();
      characterStore.character = { ...characterStore.character, slotUpgrades: MAX_EQUIP_SLOTS - 4 };
      await flushPromises();
      expect(unlockRow()).toBeNull();
    });

    it('is hidden before the shop sells slots', async () => {
      mountWithDrops(1);
      const characterStore = useCharacterStore();
      characterStore.character = { ...characterStore.character, level: 1, gold: 100000 };
      await flushPromises();
      expect(unlockRow()).toBeNull();
    });

    it('buys a slot and wears the boss drop in it, keeping all the gear', async () => {
      mountWithDrops(1);
      richHero(1000);
      await flushPromises();
      const equipped = [...useCharacterStore().character.equippedItemIds];
      unlockRow()!.querySelector<HTMLButtonElement>('.swap-sell')!.click();
      await flushPromises();
      expect(gold()).toBe(1000 - slotPrice(0)!);
      expect(useCharacterStore().character.equippedItemIds).toEqual([...equipped, dropped().id]);
      expect(useItemDropQueue().current.value).toBeNull();
    });

    it('on a purchase needs the slot and the item together', async () => {
      const { wrapper } = mountWithOffer(500);
      richHero(slotPrice(0)! + 499);
      await flushPromises();
      expect(unlockRow()).toBeNull();
      richHero(slotPrice(0)! + 500);
      await flushPromises();
      expect(unlockRow()).not.toBeNull();
      wrapper.unmount();
    });

    it('on a purchase buys the slot, then the item, and wears it', async () => {
      const { wrapper, item, paid } = mountWithOffer(500);
      richHero(2000);
      await flushPromises();
      unlockRow()!.querySelector<HTMLButtonElement>('.swap-sell')!.click();
      await flushPromises();
      expect(paid()).toBe(1);
      expect(gold()).toBe(2000 - slotPrice(0)!);
      expect(useCharacterStore().character.equippedItemIds).toContain(item.id);
      expect(useItemDropQueue().current.value).toBeNull();
      wrapper.unmount();
    });
  });
});
