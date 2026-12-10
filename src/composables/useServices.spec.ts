// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHabit, createRng, ITEM_CATALOG } from '../game-engine';
import { useActivityLogStore } from '../store/activityLogStore';
import { useCharacterStore } from '../store/characterStore';
import { useHabitStore } from '../store/habitStore';
import { useServices } from './useServices';
import { useToast } from './useToast';

const item = ITEM_CATALOG.find((candidate) => candidate.type !== 'consumable' && candidate.bonuses.length > 0)!;

describe('useServices', () => {
  // The slot buy ignores a second tap within a moment, so each test starts a while after the last one.
  let clock = Date.parse('2026-11-14T12:00:00Z');
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.useFakeTimers({ toFake: ['Date'] });
    clock += 10_000;
    vi.setSystemTime(clock);
  });
  afterEach(() => vi.useRealTimers());

  // The reveal and the done popup are module-scoped, so clear them between tests.
  afterEach(() => {
    useServices().dismissReveal();
    useServices().dismissDone();
    useToast().dismiss();
  });

  function setup(gold = 100000) {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({
      ...characterStore.character,
      level: 10,
      // Every upgrade open (they unlock one at a time by level, game-engine/shopUnlocks.ts).
      servicesUnlocked: true,
      skillworkUnlocked: true,
      enchantUnlocked: true,
      gold,
      ownedItemIds: [item.id],
      equippedItemIds: [item.id],
      trials: [{ id: 'enchants', takenDayKey: '2026-11-01', count: 0 }],
    });
    const habitStore = useHabitStore();
    habitStore.setHabits([createHabit('Read', 'daily', 'easy', false, createRng(3)), createHabit('Run', 'weekly', 'easy', false, createRng(4))]);
    return { characterStore, habitStore, services: useServices() };
  }

  it('buyEnchant pays, enchants, logs and reveals', () => {
    const { characterStore, services } = setup(100000);
    const price = services.state('enchant').price;
    expect(services.buyEnchant(item.id)).toBe(true);
    expect(characterStore.character.gold).toBe(100000 - price);
    expect(characterStore.character.doubledItemIds).toEqual([item.id]);
    expect(useActivityLogStore().entries[0]).toMatchObject({ kind: 'item-doubled', itemName: item.name, gold: price });
    expect(services.revealed.value?.id).toBe(item.id);
    expect(characterStore.character.trials!.find((entry) => entry.id === 'enchants')!.count).toBe(1);
  });

  it('buyOverdrive and buyReroll change the skill in the store and log it', () => {
    const { habitStore, services } = setup(100000);
    const [daily] = habitStore.habits;
    const before = daily.damageType;
    expect(services.buyOverdrive(daily.id)).toBe(true);
    expect(habitStore.habits[0].isOverdrive).toBe(true);
    expect(services.buyReroll(daily.id)).toBe(true);
    expect(habitStore.habits[0].damageType).not.toBe(before);
    const kinds = useActivityLogStore().entries.map((entry) => entry.kind);
    expect(kinds).toContain('overdrive-granted');
    expect(kinds).toContain('skill-rerolled');
  });

  it('a reroll costs more the second time this run', () => {
    const { habitStore, services } = setup(100000);
    const first = services.state('reroll').price;
    services.buyReroll(habitStore.habits[0].id);
    expect(services.state('reroll').price).toBeGreaterThan(first);
  });

  it('a double tap buys one slot each time, not two for one price', () => {
    const { characterStore, services } = setup(0);
    characterStore.setCharacter({ ...characterStore.character, gold: services.state('slot').price });
    expect(services.buySlot()).toBe(true);
    expect(services.buySlot()).toBe(false);
    expect(characterStore.character.slotUpgrades).toBe(1);
    expect(useActivityLogStore().entries.filter((entry) => entry.kind === 'item-slots-gained')).toHaveLength(1);
  });

  it('a quick double tap buys one slot even with gold for both', () => {
    const { characterStore, services } = setup(1_000_000);
    expect(services.buySlot()).toBe(true);
    expect(services.buySlot()).toBe(false);
    expect(characterStore.character.slotUpgrades).toBe(1);
    vi.setSystemTime(clock + 5_000);
    expect(services.buySlot()).toBe(true);
    expect(characterStore.character.slotUpgrades).toBe(2);
  });

  it('a skill deleted meanwhile buys nothing', () => {
    const { characterStore, services } = setup(100000);
    expect(services.buyReroll('gone')).toBe(false);
    expect(characterStore.character.gold).toBe(100000);
  });

  it('short on gold buys nothing and logs nothing', () => {
    const { characterStore, services } = setup(1);
    expect(services.buyEnchant(item.id)).toBe(false);
    expect(services.buySlot()).toBe(false);
    expect(characterStore.character.gold).toBe(1);
    expect(useActivityLogStore().entries).toHaveLength(0);
  });

  it('every upgrade sells at once, with no turn', () => {
    const { characterStore, habitStore, services } = setup(100000);
    expect(services.buySlot()).toBe(true);
    expect(services.buyOverdrive(habitStore.habits[0].id)).toBe(true);
    expect(services.buyReroll(habitStore.habits[1].id)).toBe(true);
    expect(services.buyEnchant(item.id)).toBe(true);
    expect(characterStore.character.gold).toBe(100000 - 255 - 385 - 145 - 1370);
    expect('turn' in services).toBe(false);
  });

  it('a slot, Overdrive or reroll buy says what it did in its window, with no toast', () => {
    const { habitStore, services } = setup();
    const toast = useToast();
    expect(services.buySlot()).toBe(true);
    expect(services.done.value).toEqual({ id: 'slot', from: 4, to: 5, wearing: undefined });
    expect(toast.current.value).toBeNull();
    services.dismissDone();
    const [daily] = habitStore.habits;
    services.buyOverdrive(daily.id);
    expect(services.done.value).toEqual({ id: 'overdrive', habitName: 'Read', period: 'daily' });
    services.dismissDone();
    const before = habitStore.habits[0].damageType;
    services.buyReroll(daily.id);
    expect(services.done.value).toEqual({ id: 'reroll', habitName: 'Read', from: before, to: habitStore.habits[0].damageType });
    services.dismissDone();
    expect(services.done.value).toBeNull();
    expect(toast.current.value).toBeNull();
  });

  it('a buy that fails leaves no toast or popup', () => {
    const { services } = setup(1);
    expect(services.buySlot()).toBe(false);
    expect(useToast().current.value).toBeNull();
    expect(services.done.value).toBeNull();
  });
});
