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

  it('pins Drop in the footer, outside the scrolling replace list', () => {
    mountWithDrops(1);
    expect(document.querySelector('.modal-footer .drop-button')).not.toBeNull();
    expect(document.querySelector('.modal-footer .swap-sell')).not.toBeNull();
    expect(document.querySelector('.modal-scroll .drop-button')).toBeNull();
  });

  it('opens the next drop scrolled back to the top', async () => {
    mountWithDrops(2);
    const scroller = document.querySelector('.modal-scroll')!;
    scroller.scrollTop = 300;

    document.querySelector<HTMLButtonElement>('.drop-button')!.click();
    await flushPromises();

    expect(document.querySelector('.modal-scroll')).toBe(scroller);
    expect(scroller.scrollTop).toBe(0);
  });

  const sockets = () => [...document.querySelectorAll<HTMLButtonElement>('.swap-socket')];
  const gold = () => characterGold(useCharacterStore().character);
  const worn = () => useCharacterStore().character.equippedItemIds.map((id) => ITEM_CATALOG.find((item) => item.id === id)!);
  const amount = (price: number) => price.toLocaleString('en-US');

  it('each socket shows what the worn item sells for', () => {
    mountWithDrops(1);
    expect(sockets()).toHaveLength(4);
    sockets().forEach((socket, i) => expect(socket.querySelector('.swap-price')!.textContent!.trim()).toBe(amount(sellPrice(worn()[i].rarity))));
  });

  it('starts on the worn item that sells for least, and Sell sells the picked one', async () => {
    mountWithDrops(1);
    const before = worn();
    const dropped = ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
    const cheapest = before.reduce((low, item) => (sellPrice(item.rarity) < sellPrice(low.rarity) ? item : low));
    expect(sockets().findIndex((s) => s.classList.contains('selected'))).toBe(before.indexOf(cheapest));
    expect(document.querySelector('.swap-sell')!.textContent).toContain(`Sell ${cheapest.name}`);

    sockets()[3].click();
    await flushPromises();
    expect(sockets().filter((s) => s.classList.contains('selected'))).toEqual([sockets()[3]]);
    expect(document.querySelector('.swap-sell')!.textContent).toContain(`Sell ${before[3].name}`);

    const start = gold();
    document.querySelector<HTMLButtonElement>('.swap-sell')!.click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(before[3].rarity));
    expect(useCharacterStore().character.equippedItemIds).toContain(dropped.id);
    expect(useCharacterStore().character.equippedItemIds).not.toContain(before[3].id);
  });

  it('Drop sells the new item and shows what it sells for', async () => {
    mountWithDrops(1);
    const dropped = ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
    const button = document.querySelector<HTMLButtonElement>('.modal-footer .drop-button')!;
    expect(button.textContent).toContain(`Drop ${dropped.name}`);
    expect(button.querySelector('.swap-gain')!.textContent).toContain(`+${amount(sellPrice(dropped.rarity))}`);
    const start = gold();
    const equipped = [...useCharacterStore().character.equippedItemIds];
    button.click();
    await flushPromises();
    expect(gold()).toBe(start + sellPrice(dropped.rarity));
    expect(useCharacterStore().character.equippedItemIds).toEqual(equipped);
  });

  it('a second queued drop opens on the default selection, not the last pick', async () => {
    mountWithDrops(2);
    const first = sockets().findIndex((s) => s.classList.contains('selected'));
    sockets()[3].click();
    await flushPromises();
    document.querySelector<HTMLButtonElement>('.modal-footer .drop-button')!.click();
    await flushPromises();
    expect(sockets().map((s) => s.classList.contains('selected')).indexOf(true)).toBe(first);
  });

  it('after the picked item is sold, the next drop has exactly one socket selected', async () => {
    mountWithDrops(2);
    sockets()[2].click();
    await flushPromises();
    document.querySelector<HTMLButtonElement>('.swap-sell')!.click();
    await flushPromises();
    expect(sockets()).toHaveLength(4);
    expect(sockets().filter((s) => s.classList.contains('selected'))).toHaveLength(1);
  });

  it('shows the new item as a compact row on the replace screen so it fits without scrolling', () => {
    mountWithDrops(1);
    const dropped = ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
    expect(document.querySelector('.found-row')!.textContent).toContain(dropped.name);
    expect(document.querySelector('.hero')).toBeNull();
  });

  it('puts the item row in its rarity so the theme can tint its card and socket', () => {
    mountWithDrops(1);
    const dropped = ITEM_CATALOG.filter((item) => item.type === 'equipment')[4];
    expect(document.querySelector('.found-row')!.classList.contains(`rarity-${dropped.rarity}`)).toBe(true);
  });

  it('wears a drop that waited out a death once a slot is free, instead of asking what to sell', async () => {
    const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment').slice(0, 5);
    const worn = gear.slice(0, 4).map((item) => item.id);
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: gear.map((item) => item.id), equippedItemIds: worn };
    const { triggerDeath, dismiss } = useDeathScreen();
    triggerDeath(); // the kill and the fall land in one pass: nothing equips while the hero is down
    useItemDropQueue().enqueueDrops([gear[4]]);
    mount(ItemDropPopup, { attachTo: document.body, global: { plugins: [pinia] } });
    // Rise again: the death's setback takes one worn item, freeing a slot.
    characterStore.character = { ...characterStore.character, ownedItemIds: gear.map((item) => item.id).filter((id) => id !== worn[3]), equippedItemIds: worn.slice(0, 3) };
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
    expect(document.querySelector('.found-row')).toBeNull();
  });

  it('the backdrop does not sell a boss drop', async () => {
    mountWithDrops(1);
    const start = gold();
    document.querySelector<HTMLElement>('.modal-backdrop')!.click();
    await flushPromises();
    expect(gold()).toBe(start);
    expect(useItemDropQueue().current.value).not.toBeNull();
  });

  it('an enchanted worn item keeps its enchant in the grid', async () => {
    mountWithDrops(1);
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, doubledItemIds: [characterStore.character.equippedItemIds[1]] };
    await flushPromises();
    expect(sockets().map((s) => s.classList.contains('enchanted'))).toEqual([false, true, false, false]);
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

  it('a shop item with full slots pays on Sell, and Cancel pays nothing', async () => {
    const wrapper = mountWithDrops(0);
    const item = ITEM_CATALOG.filter((i) => i.type === 'equipment')[5];
    // The shop's pay hands the item over; here it's owned up front.
    const characterStore = useCharacterStore();
    characterStore.character = { ...characterStore.character, ownedItemIds: [...characterStore.character.ownedItemIds, item.id] };
    const first = offerOf(120);
    useItemDropQueue().offerItem(item, first.offer);
    await flushPromises();
    expect(document.body.textContent).toContain('Make room');
    expect(document.querySelector('.modal-footer .drop-button')!.textContent!.trim()).toBe('Cancel');
    document.querySelector<HTMLButtonElement>('.modal-footer .drop-button')!.click();
    await flushPromises();
    expect(first.paid()).toBe(0);
    const second = offerOf(120);
    useItemDropQueue().offerItem(item, second.offer);
    await flushPromises();
    document.querySelector<HTMLButtonElement>('.swap-sell')!.click();
    await flushPromises();
    expect(second.paid()).toBe(1);
    expect(useCharacterStore().character.equippedItemIds).toContain(item.id);
    wrapper.unmount();
  });
});
