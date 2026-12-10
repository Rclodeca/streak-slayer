import { describe, expect, it } from 'vitest';
import { servicePrice, slotPrice } from './constants/economy';
import { createCharacter } from './character';
import { generateBoss } from './boss';
import { createHabit } from './habits';
import { ITEM_CATALOG, maxEquipSlots } from './items';
import { createRng } from './rng';
import { prestigeRun } from './prestigeRun';
import { buyEnchant, buyOverdrive, buyReroll, buySlot, enchantTargets, serviceState, upgradesBoughtOf } from './services';
import type { ServiceId } from './services';
import type { Character, Habit } from './types';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  const starterStats = { physicalDamage: 10, magicDamage: 10, healing: 6, health: 50, trueDamage: 6 };
  return {
    level: 10,
    exp: 0,
    servicesUnlocked: true,
    skillworkUnlocked: true,
    enchantUnlocked: true,
    starterStats,
    currentHealth: starterStats.health,
    ownedItemIds: [],
    equippedItemIds: [],
    critChance: 0.01,
    ...overrides,
  };
}

const rng = createRng(7);
const good = (name: string, period: 'daily' | 'weekly' = 'daily') => createHabit(name, period, 'easy', false, createRng(3));
const bad = (name: string) => createHabit(name, 'daily', 'easy', true, createRng(3));
const wornItems = ITEM_CATALOG.filter((item) => item.type !== 'consumable' && item.bonuses.length > 0).slice(0, 5);
const wearing = (n: number) => ({
  ownedItemIds: wornItems.slice(0, n).map((item) => item.id),
  equippedItemIds: wornItems.slice(0, n).map((item) => item.id),
});

describe('upgrade prices', () => {
  it('each ladder takes the nth step on the nth buy, the last repeating', () => {
    expect([0, 1, 2, 3].map((n) => servicePrice('reroll', n))).toEqual([145, 310, 660, 660]);
    expect([0, 1, 2, 3].map((n) => servicePrice('overdrive', n))).toEqual([385, 770, 1545, 1545]);
    expect([0, 1, 7, 8].map((n) => servicePrice('enchant', n))).toEqual([1370, 2130, 29660, 29660]);
  });

  it('slots come one at a time, four of them, and then stop', () => {
    expect([0, 1, 2, 3].map((n) => slotPrice(n))).toEqual([255, 535, 780, 1040]);
    expect(slotPrice(4)).toBeNull();
  });

  it('ignore the prestige rank', () => {
    const habits = [good('Read')];
    for (const id of ['slot', 'reroll', 'overdrive'] as ServiceId[]) {
      expect(serviceState(makeCharacter({ gold: 100_000, prestige: 4 }), habits, id).price).toBe(serviceState(makeCharacter({ gold: 100_000 }), habits, id).price);
    }
  });
});

describe('always open', () => {
  it('every upgrade can be bought with no turn on the character', () => {
    const habits = [good('Read'), good('Run')];
    const character = makeCharacter({ gold: 100_000, ...wearing(1) });
    expect(buySlot(character)).not.toBeNull();
    expect(buyOverdrive(character, habits, habits[0].id)).not.toBeNull();
    expect(buyReroll(character, habits, habits[0].id, rng)).not.toBeNull();
    expect(buyEnchant(character, wornItems[0].id)).not.toBeNull();
  });
});

describe('buyReroll', () => {
  it("takes the price and changes only that skill's type", () => {
    const habits: Habit[] = [good('Read'), good('Run'), good('Stretch', 'weekly')];
    const result = buyReroll(makeCharacter({ gold: 1000 }), habits, habits[1].id, rng)!;
    expect(result.character.gold).toBe(1000 - 145);
    expect(result.habits[0]).toEqual(habits[0]);
    expect(result.habits[2]).toEqual(habits[2]);
    expect(result.habit.id).toBe(habits[1].id);
    expect(result.habit.damageType).not.toBe(habits[1].damageType);
  });

  it('four rerolls cost 145, 310, 660 and 660, and count each buy', () => {
    let character = makeCharacter({ gold: 10_000 });
    let habits: Habit[] = [good('Read')];
    const paid: number[] = [];
    for (let i = 0; i < 4; i++) {
      const before = character.gold!;
      const result = buyReroll(character, habits, habits[0].id, rng)!;
      paid.push(before - result.character.gold!);
      ({ character, habits } = result);
      expect(serviceState(character, habits, 'reroll').bought).toBe(i + 1);
    }
    expect(paid).toEqual([145, 310, 660, 660]);
    expect(character.upgradesBought?.reroll).toBe(4);
  });

  it('refuses a skill that is not there', () => {
    expect(buyReroll(makeCharacter({ gold: 1000 }), [good('Read')], 'nope', rng)).toBeNull();
  });
});

describe('buyOverdrive', () => {
  it('sets isOverdrive on the picked skill', () => {
    const habits = [good('Read'), good('Run')];
    const result = buyOverdrive(makeCharacter({ gold: 1000 }), habits, habits[0].id)!;
    expect(result.character.gold).toBe(1000 - 385);
    expect(result.habits[0].isOverdrive).toBe(true);
    expect(result.habits[1].isOverdrive).toBeFalsy();
  });

  it('the second costs 770, still 770 after the first skill is deleted', () => {
    const habits = [good('Read'), good('Run')];
    const first = buyOverdrive(makeCharacter({ gold: 10_000 }), habits, habits[0].id)!;
    expect(serviceState(first.character, first.habits, 'overdrive').price).toBe(770);
    const deleted = first.habits.filter((h) => h.id !== habits[0].id);
    expect(serviceState(first.character, deleted, 'overdrive').price).toBe(770);
  });

  it('refuses a bad habit and one that already has it', () => {
    const habits = [bad('Doomscroll'), { ...good('Read'), isOverdrive: true }];
    const character = makeCharacter({ gold: 1000 });
    expect(buyOverdrive(character, habits, habits[0].id)).toBeNull();
    expect(buyOverdrive(character, habits, habits[1].id)).toBeNull();
  });
});

describe('buyEnchant', () => {
  it('adds the item to doubledItemIds', () => {
    const character = makeCharacter({ gold: 5000, ...wearing(2) });
    const result = buyEnchant(character, wornItems[0].id)!;
    expect(result.character.gold).toBe(5000 - 1370);
    expect(result.character.doubledItemIds).toEqual([wornItems[0].id]);
    expect(result.item.id).toBe(wornItems[0].id);
  });

  it('the next costs 2,130, still after the enchanted item is swapped out', () => {
    const first = buyEnchant(makeCharacter({ gold: 10_000, ...wearing(2) }), wornItems[0].id)!.character;
    expect(serviceState(first, [], 'enchant').price).toBe(2130);
    const swapped = { ...first, equippedItemIds: [wornItems[1].id], ownedItemIds: [wornItems[1].id], doubledItemIds: [] };
    expect(serviceState(swapped, [], 'enchant').price).toBe(2130);
    expect(upgradesBoughtOf(swapped, 'enchant')).toBe(1);
  });

  it('refuses an item that is not worn or is already enchanted', () => {
    const character = makeCharacter({ gold: 5000, ...wearing(2), doubledItemIds: [wornItems[1].id] });
    expect(buyEnchant(character, wornItems[3].id)).toBeNull();
    expect(buyEnchant(character, wornItems[1].id)).toBeNull();
  });

  it('has no cap: a fifth enchant is allowed', () => {
    const character = makeCharacter({ gold: 1_000_000, ...wearing(5), doubledItemIds: wornItems.slice(0, 4).map((item) => item.id) });
    expect(enchantTargets(character).map((item) => item.id)).toEqual([wornItems[4].id]);
    expect(buyEnchant(character, wornItems[4].id)).not.toBeNull();
  });
});

describe('buySlot', () => {
  it('goes 4 → 5 → 6 → 7 → 8 and then refuses', () => {
    let character = makeCharacter({ gold: 100_000 });
    for (const slots of [5, 6, 7, 8]) {
      const result = buySlot(character)!;
      expect(result.slots).toBe(slots);
      character = result.character;
    }
    expect(maxEquipSlots(character)).toBe(8);
    expect(buySlot(character)).toBeNull();
  });

  it('buys from the slots already bought', () => {
    const result = buySlot(makeCharacter({ gold: 100_000, slotUpgrades: 3 }))!;
    expect(result.slots).toBe(8);
    expect(result.character.slotUpgrades).toBe(4);
  });
});

describe('short on gold or fallen', () => {
  const habits = [good('Read')];
  const rich = () => makeCharacter({ gold: 100_000, ...wearing(1) });
  const poor = () => makeCharacter({ gold: 1, ...wearing(1) });

  it('buys nothing when short', () => {
    expect(buyReroll(poor(), habits, habits[0].id, rng)).toBeNull();
    expect(buyOverdrive(poor(), habits, habits[0].id)).toBeNull();
    expect(buyEnchant(poor(), wornItems[0].id)).toBeNull();
    expect(buySlot(poor())).toBeNull();
  });

  it('a fallen hero buys nothing', () => {
    const fallen = () => ({ ...rich(), currentHealth: 0 });
    expect(buyReroll(fallen(), habits, habits[0].id, rng)).toBeNull();
    expect(buyOverdrive(fallen(), habits, habits[0].id)).toBeNull();
    expect(buyEnchant(fallen(), wornItems[0].id)).toBeNull();
    expect(buySlot(fallen())).toBeNull();
  });
});

describe('serviceState', () => {
  const habits = [good('Read')];

  it('reads buy and short', () => {
    expect(serviceState(makeCharacter({ gold: 1000 }), habits, 'reroll')).toEqual({ price: 145, status: 'buy', bought: 0 });
    expect(serviceState(makeCharacter({ gold: 10 }), habits, 'reroll').status).toBe('short');
  });

  it('reads none when there is nothing to pick', () => {
    const character = makeCharacter({ gold: 100_000 });
    expect(serviceState(character, [], 'reroll').status).toBe('none');
    expect(serviceState(character, [bad('Doomscroll')], 'overdrive').status).toBe('none');
    expect(serviceState(character, habits, 'enchant').status).toBe('none');
  });

  it('reads maxed at 8 slots', () => {
    expect(serviceState(makeCharacter({ gold: 100_000, slotUpgrades: 4 }), habits, 'slot')).toEqual({ price: 0, status: 'maxed', bought: 4 });
  });

  it('prices by buys this run, not by what the hero holds', () => {
    const holding = makeCharacter({ gold: 100_000, ...wearing(3), doubledItemIds: [wornItems[0].id, wornItems[1].id] });
    const overdriven = [{ ...good('Read'), isOverdrive: true }, good('Run')];
    expect(serviceState(holding, habits, 'enchant')).toMatchObject({ price: 1370, bought: 0 });
    expect(serviceState(holding, overdriven, 'overdrive')).toMatchObject({ price: 385, bought: 0 });
    const bought = { ...holding, upgradesBought: { reroll: 2, overdrive: 1, enchant: 2 } };
    expect(serviceState(bought, habits, 'reroll')).toMatchObject({ price: 660, bought: 2 });
    expect(serviceState(bought, overdriven, 'overdrive')).toMatchObject({ price: 770, bought: 1 });
    expect(serviceState(bought, habits, 'enchant')).toMatchObject({ price: 3300, bought: 2 });
  });
});

describe('a prestige', () => {
  it('starts every ladder over', () => {
    const veteran: Character = {
      ...createCharacter(createRng(1), 'warrior'),
      heroPending: false,
      level: 31,
      upgradesBought: { reroll: 3, overdrive: 2, enchant: 4 },
    };
    const { character } = prestigeRun(veteran, generateBoss(14, createRng(1)), [], 0, createRng(2))!;
    const habits = [good('Read')];
    expect(serviceState(character, habits, 'reroll').price).toBe(145);
    expect(serviceState(character, habits, 'overdrive').price).toBe(385);
    expect(serviceState(character, habits, 'enchant').price).toBe(1370);
  });
});
