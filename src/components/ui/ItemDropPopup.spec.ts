// @vitest-environment jsdom

import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useItemDropQueue } from '../../composables/useItemDropQueue';
import { ITEM_CATALOG, characterGold, sellPrice } from '../../game-engine';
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

  // Every slot full, so each drop waits on Drop or Replace. The real Teleport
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

  const sockets = () => [...document.querySelectorAll<HTMLButtonElement>('.swap-socket')];
  const cta = () => document.querySelector<HTMLButtonElement>('.modal-footer .swap-cta')!;
  const gold = () => characterGold(useCharacterStore().character);
  const worn = () => useCharacterStore().character.equippedItemIds.map((id) => ITEM_CATALOG.find((item) => item.id === id)!);
  const amount = (price: number) => price.toLocaleString('en-US');
  const dropped = () => ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
  const cheapest = () => worn().reduce((low, item) => (sellPrice(item.rarity) < sellPrice(low.rarity) ? item : low));
  const selectedIndex = () => sockets().findIndex((s) => s.classList.contains('selected'));

  it('pins the choice in the footer, outside the scrolling area', () => {
    mountWithDrops(1);
    expect(cta()).not.toBeNull();
    expect(document.querySelector('.modal-scroll .swap-cta')).toBeNull();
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

  it('asks what to drop, with the new item as the first socket and every socket showing its sale price', () => {
    mountWithDrops(1);
    expect(document.querySelector('.replace-label')!.textContent).toBe('Drop one to make room');
    expect(sockets()).toHaveLength(5);
    expect(sockets()[0].classList.contains('new')).toBe(true);
    expect(sockets()[0].textContent).toContain('New');
    const items = [dropped(), ...worn()];
    sockets().forEach((socket, i) => expect(socket.querySelector('.swap-price')!.textContent!.trim()).toBe(amount(sellPrice(items[i].rarity))));
  });

  it('starts on the worn item that sells for least when the new item is dearer', () => {
    mountWithDrops(1);
    expect(selectedIndex()).toBe(1 + worn().indexOf(cheapest()));
    expect(cta().textContent).toContain(`Drop ${cheapest().name}`);
    expect(document.querySelector('.swap-detail')!.textContent).toContain(cheapest().name);
  });

  // Full slots with named gear, then one queued boss drop or shop offer.
  function mountWith(wornIds: string[], newId: string, price?: number) {
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [...wornIds, newId], equippedItemIds: wornIds };
    const item = ITEM_CATALOG.find((i) => i.id === newId)!;
    if (price === undefined) useItemDropQueue().enqueueDrops([item]);
    else useItemDropQueue().offerItem(item, offerOf(price).offer);
    return mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
  }
  const UPPER = ['warlords-greatsword', 'runed-warblade', 'vampiric-fang', 'executioners-axe']; // uncommon and rare

  it('a boss drop that is cheaper than all the gear starts picked: dropping it loses nothing', () => {
    mountWith(UPPER, 'rusty-blade');
    expect(selectedIndex()).toBe(0);
    expect(cta().textContent).toContain('Drop Rusty Hatchet');
    expect(cta().classList.contains('drop-button')).toBe(true);
  });

  it('a boss drop that ties the cheapest worn item starts on the new item', () => {
    mountWith(['rusty-blade', 'warlords-greatsword', 'runed-warblade', 'vampiric-fang'], 'steel-sword');
    expect(selectedIndex()).toBe(0);
  });

  it('a purchase starts on the cheapest worn item even when the new item is cheaper', () => {
    mountWith(UPPER, 'rusty-blade', 120);
    expect(selectedIndex()).toBe(1);
    expect(cta().textContent).toContain('Drop Warlord');
  });

  it('Drop on a picked worn item sells it and wears the new one', async () => {
    mountWithDrops(1);
    const before = worn();
    sockets()[4].click();
    await flushPromises();
    expect(selectedIndex()).toBe(4);
    expect(cta().textContent).toContain(`Drop ${before[3].name}`);
    expect(cta().querySelector('.swap-gain')!.textContent).toContain(`+${amount(sellPrice(before[3].rarity))}`);

    const start = gold();
    cta().click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(before[3].rarity));
    expect(useCharacterStore().character.equippedItemIds).toContain(dropped().id);
    expect(useCharacterStore().character.equippedItemIds).not.toContain(before[3].id);
  });

  it('picking the new item makes the button Drop it: it sells and the gear stays', async () => {
    mountWithDrops(1);
    const equipped = [...useCharacterStore().character.equippedItemIds];
    sockets()[0].click();
    await flushPromises();
    expect(cta().textContent).toContain(`Drop ${dropped().name}`);
    expect(cta().querySelector('.swap-gain')!.textContent).toContain(`+${amount(sellPrice(dropped().rarity))}`);
    const start = gold();
    cta().click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(dropped().rarity));
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
  });

  it('a second queued drop opens on the default selection, not the last pick', async () => {
    mountWithDrops(2);
    const first = selectedIndex();
    sockets()[0].click();
    await flushPromises();
    cta().click(); // drops the first new item
    await flushPromises();
    expect(selectedIndex()).toBe(first);
  });

  it('after the picked item is sold, the next drop has exactly one socket selected', async () => {
    mountWithDrops(2);
    sockets()[3].click();
    await flushPromises();
    cta().click();
    await flushPromises();
    expect(sockets()).toHaveLength(5);
    expect(sockets().filter((s) => s.classList.contains('selected'))).toHaveLength(1);
  });

  it('keeps every item in the stats plate and shows only the picked one, so the plate never changes size', async () => {
    mountWithDrops(1);
    const lines = () => [...document.querySelectorAll('.swap-detail > .gear-text')];
    const shown = () => lines().filter((el) => el.classList.contains('shown'));
    expect(lines()).toHaveLength(5);
    expect(shown()).toHaveLength(1);
    expect(shown()[0].textContent).toContain(cheapest().name);
    lines().filter((el) => !el.classList.contains('shown')).forEach((el) => expect(el.getAttribute('aria-hidden')).toBe('true'));

    sockets()[0].click();
    await flushPromises();
    expect(shown()).toHaveLength(1);
    expect(shown()[0].textContent).toContain(dropped().name);
  });

  it('tells the new item from a worn one: stone button and a New tag on the plate when the new item is picked', async () => {
    mountWithDrops(1);
    const shownLines = () => document.querySelector('.swap-detail > .shown')!;
    // A worn item picked: your gear changes, so the pale button and no New tag.
    expect(cta().classList.contains('primary-button')).toBe(true);
    expect(cta().classList.contains('drop-button')).toBe(false);
    expect(shownLines().querySelector('.item-tag')).toBeNull();
    // The new item picked: nothing about your gear changes, so the stone button and a New tag.
    sockets()[0].click();
    await flushPromises();
    expect(cta().classList.contains('drop-button')).toBe(true);
    expect(cta().classList.contains('primary-button')).toBe(false);
    expect(shownLines().querySelector('.item-tag')!.textContent).toBe('New');
  });

  it('puts the sockets in their rarity so the theme can tint them', () => {
    mountWithDrops(1);
    expect(sockets()[0].classList.contains(`rarity-${dropped().rarity}`)).toBe(true);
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

  it('an enchanted worn item keeps its enchant in the grid', async () => {
    mountWithDrops(1);
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, doubledItemIds: [characterStore.character.equippedItemIds[1]] };
    await flushPromises();
    expect(sockets().map((s) => s.classList.contains('enchanted'))).toEqual([false, false, true, false, false]);
  });

  it('wears a drop that waited out a death once a slot is free, instead of asking what to drop', async () => {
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
    expect(document.querySelector('.swap-sockets')).toBeNull();
  });

  it('keeps the big item card where nothing needs choosing', () => {
    const item = ITEM_CATALOG.find((i) => i.type === 'equipment')!;
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [item.id], equippedItemIds: [] };
    useItemDropQueue().enqueueDrops([item]); // a slot is open, so it equips and only announces itself
    mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
    expect(characterStore.character.equippedItemIds).toContain(item.id);
    expect(document.querySelector('.hero')).not.toBeNull();
    expect(document.querySelector('.swap-sockets')).toBeNull();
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

  it('a shop item with full slots is Make room: the new socket shows its price, and the button drops a worn item and pays', async () => {
    const { wrapper, item, paid } = mountWithOffer(120);
    await flushPromises();
    expect(document.body.textContent).toContain('Make room');
    expect(sockets()[0].classList.contains('new')).toBe(true);
    expect(sockets()[0].querySelector('.swap-price')!.textContent!.trim()).toBe('120');
    expect(selectedIndex()).toBeGreaterThan(0);
    expect(cta().textContent).toContain(`Drop ${cheapest().name}`);
    expect(paid()).toBe(0);
    cta().click();
    await flushPromises();
    expect(paid()).toBe(1);
    expect(useCharacterStore().character.equippedItemIds).toContain(item.id);
    wrapper.unmount();
  });

  it("picking the item being bought makes the button Don't buy, which pays and sells nothing", async () => {
    const { wrapper, paid } = mountWithOffer(120);
    await flushPromises();
    const equipped = [...useCharacterStore().character.equippedItemIds];
    const start = gold();
    sockets()[0].click();
    await flushPromises();
    expect(cta().textContent!.trim()).toBe("Don't buy");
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
});
