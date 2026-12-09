// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ITEM_CATALOG, ITEM_PRICES, createRng, maxEquipSlots, dailyPeriodKey, sellPrice, weekStartOf } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useBossStore } from '../store/bossStore';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
import { useItemDropQueue } from './useItemDropQueue';
import { useMissedSkillsGate } from './useMissedSkillsGate';
import { useRolloverWatch } from './useRolloverWatch';
import { useShop } from './useShop';
import { useToast } from './useToast';

describe('useShop', () => {
  beforeEach(() => setActivePinia(createPinia()));

  // The drop queue, the toast and the bought reveal are module-scope singletons, so clear them between tests.
  afterEach(() => {
    const { current, dismiss } = useItemDropQueue();
    while (current.value) dismiss();
    useToast().dismiss();
    useShop().dismissBought();
  });

  function stocked(gold = 100000) {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, level: 12, gold });
    const shop = useShop();
    shop.ensureStock();
    return { characterStore, shop };
  }
  const priceOf = (itemId: string) => ITEM_PRICES[ITEM_CATALOG.find((item) => item.id === itemId)!.rarity];

  it("draws this week's four onto the account once", () => {
    const { shop } = stocked();
    const account = useAccountStore().account;
    expect(account.weeklyStock).toMatchObject({ weekKey: weekStartOf(dailyPeriodKey(useDebugClockStore().now())) });
    expect(shop.week.value!.wares).toHaveLength(4);
    shop.ensureStock();
    expect(useAccountStore().account).toBe(account);
  });

  it('buying a weekly ware with a slot open pays and wears it at once', () => {
    const { characterStore, shop } = stocked(100000);
    const ware = shop.week.value!.wares[0];
    expect(shop.buy(ware.itemId)).toBe(true);
    expect(useItemDropQueue().current.value).toBeNull();
    expect(characterStore.character.gold).toBe(100000 - priceOf(ware.itemId));
    expect(characterStore.character.equippedItemIds).toContain(ware.itemId);
    expect(shop.week.value!.wares[0].sold).toBe(true);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'shop-bought', gold: priceOf(ware.itemId) });
  });

  it('with every slot full, turning the offer down costs nothing, leaves it in stock and unfound', () => {
    const { characterStore, shop } = stocked(100000);
    const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment' && !shop.week.value!.wares.some((w) => w.itemId === item.id)).slice(0, 4).map((item) => item.id);
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: gear, equippedItemIds: gear });
    const ware = shop.week.value!.wares[0];
    shop.buy(ware.itemId);
    expect(useItemDropQueue().offer.value).toMatchObject({ price: priceOf(ware.itemId), currency: 'gold' });
    useItemDropQueue().dismiss();
    expect(characterStore.character.gold).toBe(100000);
    expect(characterStore.character.ownedItemIds).not.toContain(ware.itemId);
    expect(shop.week.value!.wares[0].sold).toBeFalsy();
    expect(useAccountStore().account.foundItemIds ?? []).not.toContain(ware.itemId);
  });

  it('with every slot full, Replace pays, sells the old item and swaps the new one in', () => {
    const { characterStore, shop } = stocked(100000);
    const gear = ITEM_CATALOG.filter((item) => item.type === 'equipment' && !shop.week.value!.wares.some((w) => w.itemId === item.id)).slice(0, 4).map((item) => item.id);
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: gear, equippedItemIds: gear });
    const ware = shop.week.value!.wares[0];
    shop.buy(ware.itemId);
    const queue = useItemDropQueue();
    expect(characterStore.character.gold).toBe(100000);
    queue.replace(gear[0]);
    const sold = sellPrice(ITEM_CATALOG.find((item) => item.id === gear[0])!.rarity);
    expect(characterStore.character.gold).toBe(100000 - priceOf(ware.itemId) + sold);
    expect(characterStore.character.equippedItemIds).toContain(ware.itemId);
    expect(characterStore.character.equippedItemIds).not.toContain(gear[0]);
  });

  it('a quick double tap buys once', () => {
    const { characterStore, shop } = stocked(100000);
    const ware = shop.week.value!.wares[0];
    expect(shop.buy(ware.itemId)).toBe(true);
    expect(shop.buy(ware.itemId)).toBe(false);
    expect(characterStore.character.gold).toBe(100000 - priceOf(ware.itemId));
    expect(useActivityLogStore().entries.filter((e) => e.kind === 'shop-bought')).toHaveLength(1);
  });

  it('buys a found epic from the permanent shop at 740, worn at once with a slot open', () => {
    const { characterStore, shop } = stocked(1000);
    const epic = ITEM_CATALOG.find((item) => item.rarity === 'epic' && !shop.week.value!.wares.some((w) => w.itemId === item.id))!;
    expect(shop.buyFromCatalog(epic.id)).toBe(false);
    useAccountStore().recordFound([epic.id]);
    expect(shop.buyFromCatalog(epic.id)).toBe(true);
    expect(useItemDropQueue().current.value).toBeNull();
    expect(characterStore.character.gold).toBe(260);
    expect(characterStore.character.equippedItemIds).toContain(epic.id);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'shop-bought', name: epic.name, gold: 740 });
  });

  it('shows an item bought: a common or uncommon in the toast, a rare and up on the reveal screen', () => {
    const { shop } = stocked();
    const common = ITEM_CATALOG.find((item) => item.rarity === 'common' && !shop.week.value!.wares.some((w) => w.itemId === item.id))!;
    expect(shop.buyFromCatalog(common.id)).toBe(true);
    expect(useToast().current.value).toMatchObject({ art: common.icon, title: common.name, text: 'Bought' });
    expect(shop.bought.value).toBeNull();
    useToast().dismiss();
    const epic = ITEM_CATALOG.find((item) => item.rarity === 'epic' && !shop.week.value!.wares.some((w) => w.itemId === item.id))!;
    useAccountStore().recordFound([epic.id]);
    expect(shop.buyFromCatalog(epic.id)).toBe(true);
    expect(shop.bought.value?.id).toBe(epic.id);
    expect(useToast().current.value).toBeNull();
    shop.dismissBought();
    expect(shop.bought.value).toBeNull();
  });

  it('offers a permanent shop item in the drop popup when every slot is full', () => {
    const { characterStore, shop } = stocked(1000);
    const worn = ITEM_CATALOG.filter((item) => item.rarity === 'common').slice(0, maxEquipSlots(characterStore.character));
    characterStore.setCharacter({ ...characterStore.character, ownedItemIds: worn.map((item) => item.id), equippedItemIds: worn.map((item) => item.id) });
    const common = ITEM_CATALOG.filter((item) => item.rarity === 'common')[worn.length];
    expect(shop.buyFromCatalog(common.id)).toBe(true);
    expect(useItemDropQueue().offer.value).toMatchObject({ price: 20, currency: 'gold' });
    expect(characterStore.character.gold).toBe(1000);
  });

  it('the first restock takes 250 gold, then 15 gems once a day, each redrawn and logged', () => {
    const { characterStore, shop } = stocked(300);
    const accountStore = useAccountStore();
    accountStore.account.gems = 30;
    expect(shop.restockRow.value).toMatchObject({ currency: 'gold', status: 'buy' });
    expect(shop.restock()).toBe(true);
    expect(characterStore.character.gold).toBe(50);
    expect(accountStore.account.gems).toBe(30);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'shop-restocked', gold: 250 });
    expect(shop.restockRow.value).toMatchObject({ currency: 'gems', status: 'buy' });
    expect(shop.restock()).toBe(true);
    expect(accountStore.account.gems).toBe(15);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'shop-restocked', gems: 15 });
    expect(shop.restockRow.value.status).toBe('used');
    expect(shop.restock()).toBe(false);
    expect(accountStore.account.gems).toBe(15);
  });

  it('a potion is used at once, taken out of stock and logged', () => {
    const { characterStore, shop } = stocked();
    expect(shop.buyTonic('crit')).toBe(true);
    expect(characterStore.character.statusEffects?.some((e) => e.type === 'critBoost')).toBe(true);
    expect(shop.tonic('crit').status).toBe('out');
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'shop-bought', name: 'Crit Potion' });
    expect(useToast().current.value).toMatchObject({ art: 'potions/crit', title: 'Crit Potion', text: '+10% crit · 3 days' });
    useToast().dismiss();
  });

  it('the Antidote names what it cured in its toast', () => {
    const { characterStore, shop } = stocked();
    const day = shop.todayKey.value;
    characterStore.setCharacter({ ...characterStore.character, poison: { sinceDayKey: day }, statusEffects: [{ type: 'blind', appliedDayKey: day, durationDays: 2 }] });
    expect(shop.buyTonic('antidote')).toBe(true);
    expect(useToast().current.value).toMatchObject({ art: 'potions/antidote', title: 'Antidote', text: 'Cured poison and Blind' });
    useToast().dismiss();
  });

  it("a gem potion spends the account's gems and logs a Vault buy", () => {
    const { characterStore, shop } = stocked();
    const accountStore = useAccountStore();
    accountStore.account.gems = 85;
    expect(shop.buyTonic('double-exp')).toBe(true);
    expect(accountStore.account.gems).toBe(5);
    expect(characterStore.character.gold).toBe(100000);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'vault-bought', name: 'Large EXP Potion', gems: 80 });
    expect(useToast().current.value).toMatchObject({ title: 'Large EXP Potion', text: '+50% EXP · 3 days' });
    useToast().dismiss();
  });

  it('a gem potion short on gems spends nothing', () => {
    const { characterStore, shop } = stocked();
    useAccountStore().account.gems = 4;
    expect(shop.buyTonic('exp')).toBe(false);
    expect(useAccountStore().account.gems).toBe(4);
    expect(characterStore.character.statusEffects?.some((e) => e.type === 'expBoost')).toBeFalsy();
  });

  it("a death keeps the week's four", () => {
    const { characterStore } = stocked();
    const before = useAccountStore().account.weeklyStock;
    characterStore.setCharacter({ ...characterStore.character, currentHealth: 0 });
    characterStore.resolvePlayerDeathIfDead(useBossStore().boss, createRng(1));
    useShop().ensureStock();
    expect(useAccountStore().account.weeklyStock).toBe(before);
  });

  it('follows a real day change once the rollover watch notices it', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-25T09:50:00Z')); // 2:50am PDT, still the 24th
    try {
      const { shop, characterStore } = stocked();
      const stop = useRolloverWatch();
      expect(shop.todayKey.value).toBe('2026-10-24');
      vi.setSystemTime(new Date('2026-10-25T10:05:00Z')); // 3:05am, the 25th
      vi.advanceTimersByTime(60_000);
      expect(shop.todayKey.value).toBe('2026-10-25');
      shop.ensureStock();
      expect(useAccountStore().account.weeklyStock?.weekKey).toBe('2026-10-19');
      expect(characterStore.character.gold).toBe(100000);
      stop();
    } finally {
      useMissedSkillsGate().acknowledge();
      vi.useRealTimers();
    }
  });

  it('stamps a tonic with the real day even before the watch has caught up', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-25T09:50:00Z'));
    try {
      const { shop, characterStore } = stocked();
      expect(shop.todayKey.value).toBe('2026-10-24');
      vi.setSystemTime(new Date('2026-10-25T10:05:00Z'));
      expect(shop.buyTonic('crit')).toBe(true);
      const boost = characterStore.character.statusEffects?.find((e) => e.type === 'critBoost');
      expect(boost?.appliedDayKey).toBe('2026-10-25');
    } finally {
      vi.useRealTimers();
    }
  });
});
