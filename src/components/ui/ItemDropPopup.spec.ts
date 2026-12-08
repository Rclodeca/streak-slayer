// @vitest-environment jsdom

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { useToast } from '../../composables/useToast';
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

  // Every slot full, so each drop waits on the key. The real Teleport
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

  const itemOf = (itemId: string) => ITEM_CATALOG.find((item) => item.id === itemId)!;

  // Every slot full with `wornIds` (`doubled` enchanted), then `dropId` from a boss.
  function mountWith(wornIds: string[], dropId: string, doubled: string[] = []) {
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [...wornIds, dropId], equippedItemIds: wornIds, doubledItemIds: doubled };
    useItemDropQueue().enqueueDrops([itemOf(dropId)]);
    return mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
  }

  const rows = () => [...document.querySelectorAll<HTMLLIElement>('.room-list > .room-row')];
  const wornRows = () => rows().filter((row) => !row.classList.contains('room-new'));
  const newRow = () => document.querySelector<HTMLLIElement>('.room-list > .room-new');
  const unlockRow = () => document.querySelector<HTMLLIElement>('.room-unlock');
  const picked = () => document.querySelector<HTMLElement>('.room-list [aria-checked="true"]');
  const key = () => document.querySelector<HTMLButtonElement>('.modal-footer .room-key')!;
  const keyText = () => key().textContent!.replace(/\s+/g, ' ').trim();
  const gold = () => characterGold(useCharacterStore().character);
  const worn = () => useCharacterStore().character.equippedItemIds.map((id) => itemOf(id));
  const amount = (price: number) => price.toLocaleString('en-US');
  const dropped = () => ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
  const rowOf = (itemId: string) => wornRows().find((row) => row.textContent!.includes(itemOf(itemId).name))!;
  const leastWorn = () => worn().reduce((low, item) => (sellPrice(item.rarity) < sellPrice(low.rarity) ? item : low));

  it('pins the one key in the footer, outside the scrolling area', () => {
    mountWithDrops(1);
    expect(key()).not.toBeNull();
    expect(document.querySelector('.modal-scroll .room-key')).toBeNull();
    expect(document.querySelectorAll('.modal-footer button')).toHaveLength(1);
  });

  it('opens the next drop with its list back at the top', async () => {
    mountWithDrops(2);
    const list = document.querySelector('.room-list')!;
    list.scrollTop = 300;

    key().click();
    await flushPromises();

    expect(document.querySelector('.room-list')).toBe(list);
    expect(list.scrollTop).toBe(0);
  });

  it('shows a boss drop as the list\'s first row, in full, with a New tag, then Scrap one to make room', () => {
    mountWithDrops(1);
    expect(document.querySelector('.room-card')).toBeNull();
    expect(newRow()!.textContent).toContain(dropped().name);
    expect(newRow()!.querySelector('.item-tag')!.textContent).toBe('New');
    expect(newRow()!.querySelector('.gear-text.short')).toBeNull();
    expect(newRow()!.querySelector('.gear-bonus-label')).not.toBeNull();
    expect(document.querySelector('.room-label')!.textContent).toBe('Scrap one to make room');
    expect(document.querySelector('.dropped-by')).toBeNull();
  });

  it('the new row says what its radio does, and follows the pick', async () => {
    mountWithDrops(1);
    expect(newRow()!.querySelector('.room-keep')!.textContent).toBe('Keep your gear instead');
    expect(newRow()!.getAttribute('aria-label')).toBe(`Keep my gear, scrap ${dropped().name}`);
    newRow()!.click();
    await flushPromises();
    expect(newRow()!.querySelector('.room-keep')!.textContent).toBe(`Will be scrapped +${amount(sellPrice(dropped().rarity))}`);
  });

  it('lists the new item first, then the pick moved up with the rest in slot order, each a radio', () => {
    mountWithDrops(1);
    expect(rows()[0]).toBe(newRow());
    const least = leastWorn();
    expect(wornRows().map((row) => row.querySelector('.gear-name')!.textContent)).toEqual([least, ...worn().filter((item) => item !== least)].map((item) => item.name));
    worn().forEach((item) => {
      expect(rowOf(item.id).querySelector('.gear-text.short')).not.toBeNull();
      expect(rowOf(item.id).classList.contains(`rarity-${item.rarity}`)).toBe(true);
    });
    rows().forEach((row) => expect(row.getAttribute('role')).toBe('radio'));
    expect(document.querySelectorAll('.room-list [aria-checked="true"]')).toHaveLength(1);
  });

  it('opens on the worn item that sells for least, the first in slot order on a tie', () => {
    mountWithDrops(1);
    const least = leastWorn();
    expect(picked()).toBe(rowOf(least.id));
    expect(keyText()).toBe(`Scrap ${least.name} +${amount(sellPrice(least.rarity))}`);
    expect(key().classList.contains('primary-button')).toBe(true);
  });

  it('moves the pick up under the new item once, and tapping another row does not reshuffle', async () => {
    mountWith(['warlords-greatsword', 'runed-warblade', 'executioners-axe', 'rusty-blade'], 'vampiric-fang');
    expect(wornRows().map((row) => row.querySelector('.gear-name')!.textContent)).toEqual(
      ['rusty-blade', 'warlords-greatsword', 'runed-warblade', 'executioners-axe'].map((id) => itemOf(id).name),
    );
    rowOf('executioners-axe').click();
    await flushPromises();
    expect(wornRows().map((row) => row.querySelector('.gear-name')!.textContent)).toEqual(
      ['rusty-blade', 'warlords-greatsword', 'runed-warblade', 'executioners-axe'].map((id) => itemOf(id).name),
    );
  });

  it('keeps slot order when the new item is the first pick', () => {
    mountWith(['warlords-greatsword', 'runed-warblade', 'executioners-axe', 'berserkers-fury'], 'rusty-blade');
    expect(wornRows().map((row) => row.querySelector('.gear-name')!.textContent)).toEqual(
      ['warlords-greatsword', 'runed-warblade', 'executioners-axe', 'berserkers-fury'].map((id) => itemOf(id).name),
    );
  });

  it('never opens on an enchanted item', () => {
    mountWith(['rusty-blade', 'steel-sword', 'warlords-greatsword', 'runed-warblade'], 'vampiric-fang', ['rusty-blade']);
    expect(picked()).toBe(rowOf('steel-sword'));
  });

  it('opens on the new item when it sells for least, and its key keeps the gear', async () => {
    mountWith(['warlords-greatsword', 'runed-warblade', 'executioners-axe', 'berserkers-fury'], 'rusty-blade');
    expect(picked()).toBe(newRow());
    expect(keyText()).toBe(`Scrap ${itemOf('rusty-blade').name} +${amount(sellPrice('common'))}`);
    expect(key().classList.contains('drop-button')).toBe(true);
    const equipped = [...useCharacterStore().character.equippedItemIds];
    const start = gold();
    key().click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice('common'));
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
  });

  it('the new item wins a tie', () => {
    mountWith(['rusty-blade', 'warlords-greatsword', 'runed-warblade', 'executioners-axe'], 'steel-sword');
    expect(picked()).toBe(newRow());
  });

  it('tapping a row picks it, and the key scraps it and wears the new one', async () => {
    mountWithDrops(1);
    const sold = worn()[3];
    rowOf(sold.id).click();
    await flushPromises();
    expect(picked()).toBe(rowOf(sold.id));
    expect(keyText()).toBe(`Scrap ${sold.name} +${amount(sellPrice(sold.rarity))}`);
    const start = gold();
    key().click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(sold.rarity));
    expect(useCharacterStore().character.equippedItemIds).toContain(dropped().id);
    expect(useCharacterStore().character.equippedItemIds).not.toContain(sold.id);
  });

  it('picking the new item turns the key to scrap the new item', async () => {
    mountWithDrops(1);
    newRow()!.click();
    await flushPromises();
    expect(keyText()).toBe(`Scrap ${dropped().name} +${amount(sellPrice(dropped().rarity))}`);
    expect(key().classList.contains('drop-button')).toBe(true);
    const equipped = [...useCharacterStore().character.equippedItemIds];
    key().click();
    await flushPromises();
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
  });

  it('nothing is scrapped until the key', async () => {
    mountWithDrops(1);
    const equipped = [...useCharacterStore().character.equippedItemIds];
    const start = gold();
    rowOf(worn()[2].id).click();
    newRow()!.click();
    await flushPromises();
    expect(gold()).toBe(start);
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
    expect(useItemDropQueue().current.value).not.toBeNull();
  });

  it('after a scrap the next drop lists the gear as it is now', async () => {
    mountWithDrops(2);
    const sold = worn()[0];
    rowOf(sold.id).click();
    await flushPromises();
    key().click();
    await flushPromises();
    expect(wornRows()).toHaveLength(4);
    expect(wornRows().some((row) => row.textContent!.includes(sold.name))).toBe(false);
    expect(wornRows().some((row) => row.textContent!.includes(dropped().name))).toBe(true);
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
    expect(wornRows().map((row) => row.classList.contains('enchanted'))).toEqual(worn().map((item) => item.id === enchanted));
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
    expect(document.querySelector('.make-room')).toBeNull();
  });

  it('keeps the big item card where nothing needs choosing', () => {
    const item = ITEM_CATALOG.find((i) => i.type === 'equipment')!;
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [item.id], equippedItemIds: [] };
    useItemDropQueue().enqueueDrops([item]); // a slot is open, so it equips and only announces itself
    mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
    expect(characterStore.character.equippedItemIds).toContain(item.id);
    expect(document.querySelector('.hero')).not.toBeNull();
    expect(document.querySelector('.make-room')).toBeNull();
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

  it('a shop item with full slots is a Purchase: the price on the card, worn items only, and the key pays and swaps it in', async () => {
    const { wrapper, item, paid } = mountWithOffer(120);
    await flushPromises();
    expect(document.querySelector('.modal-header h3')!.textContent).toBe('Purchase');
    expect(document.querySelector('.room-card .room-cost')!.textContent!.trim()).toBe('120');
    expect(newRow()).toBeNull();
    expect(wornRows()).toHaveLength(4);
    expect(document.querySelectorAll('.modal-footer button')).toHaveLength(1);
    const sold = worn()[2];
    rowOf(sold.id).click();
    await flushPromises();
    expect(keyText()).toBe(`Scrap ${sold.name} +${amount(sellPrice(sold.rarity))}`);
    expect(paid()).toBe(0);
    key().click();
    await flushPromises();
    expect(paid()).toBe(1);
    expect(useCharacterStore().character.equippedItemIds).toContain(item.id);
    expect(useCharacterStore().character.equippedItemIds).not.toContain(sold.id);
    wrapper.unmount();
  });

  it('a purchase opens on the worn item that sells for least', async () => {
    const { wrapper } = mountWithOffer(120);
    await flushPromises();
    expect(picked()).toBe(rowOf(leastWorn().id));
    wrapper.unmount();
  });

  it('the X on a purchase cancels it without paying or selling', async () => {
    const { wrapper, paid } = mountWithOffer(120);
    await flushPromises();
    const equipped = [...useCharacterStore().character.equippedItemIds];
    const start = gold();
    document.querySelector<HTMLButtonElement>('.modal-close')!.click();
    await flushPromises();
    expect(paid()).toBe(0);
    expect(gold()).toBe(start);
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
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

    it('shows at the foot of the list when the hero can afford a slot, at its price', async () => {
      mountWithDrops(1);
      richHero(1000);
      await flushPromises();
      expect(unlockRow()!.textContent!.replace(/\s+/g, ' ').trim()).toBe(`Unlock a slot for ${amount(slotPrice(0)!)}`);
      expect(document.querySelector('.room-list')!.lastElementChild).toBe(unlockRow());
      expect(unlockRow()!.getAttribute('aria-checked')).toBe('false');
    });

    it('picked, turns the key to Unlock a slot and spends nothing yet', async () => {
      mountWithDrops(1);
      richHero(1000);
      await flushPromises();
      unlockRow()!.click();
      await flushPromises();
      expect(unlockRow()!.classList.contains('on')).toBe(true);
      expect(picked()).toBe(unlockRow());
      expect(keyText()).toBe(`Unlock a slot ${amount(slotPrice(0)!)}`);
      expect(key().classList.contains('primary-button')).toBe(true);
      expect(gold()).toBe(1000);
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

    it('the key buys a slot and wears the boss drop in it, keeping all the gear', async () => {
      mountWithDrops(1);
      richHero(1000);
      await flushPromises();
      const equipped = [...useCharacterStore().character.equippedItemIds];
      unlockRow()!.click();
      await flushPromises();
      key().click();
      await flushPromises();
      expect(gold()).toBe(1000 - slotPrice(0)!);
      expect(useCharacterStore().character.equippedItemIds).toEqual([...equipped, dropped().id]);
      expect(useItemDropQueue().current.value).toBeNull();
      expect(useToast().current.value).toMatchObject({ title: 'Slot unlocked', text: `Wearing ${dropped().name}` });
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

    it('on a purchase the key buys the slot, then the item, and wears it', async () => {
      const { wrapper, item, paid } = mountWithOffer(500);
      richHero(2000);
      await flushPromises();
      unlockRow()!.click();
      await flushPromises();
      expect(paid()).toBe(0);
      key().click();
      await flushPromises();
      expect(paid()).toBe(1);
      expect(gold()).toBe(2000 - slotPrice(0)!);
      expect(useCharacterStore().character.equippedItemIds).toContain(item.id);
      expect(useItemDropQueue().current.value).toBeNull();
      wrapper.unmount();
    });
  });
});
