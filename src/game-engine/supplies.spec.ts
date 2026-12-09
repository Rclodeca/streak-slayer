// The potions on the Supplies side: one of each every 3 days, used at once.
import { describe, expect, it } from 'vitest';
import { tonicPrice } from './constants/economy';
import { TUNING } from './constants/tuning';
import { resolvePlayerDeathIfDead } from './combat';
import { formatCompact } from './format';
import { characterGold } from './gold';
import { activeExpBoost, applyExpBoost, effectiveStat } from './leveling';
import { createRng } from './rng';
import { TONIC_DEFS, buyTonic, tonicEffect, tonicState } from './supplies';
import { addDaysToDayKey } from './time';
import type { Character } from './types';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  const starterStats = { physicalDamage: 10, magicDamage: 10, healing: 6, health: 50, trueDamage: 6 };
  return {
    level: 10,
    exp: 0,
    starterStats,
    currentHealth: starterStats.health,
    ownedItemIds: [],
    equippedItemIds: [],
    critChance: 0.01,
    ...overrides,
  };
}

const DAY = '2026-11-13';

describe('potions', () => {
  // DAY's 3-day window runs 2026-11-12 to 2026-11-14.
  const hurt = (gold = 1000) => {
    const c = makeCharacter({ gold });
    return { ...c, currentHealth: effectiveStat(c, 'health') / 2 };
  };

  it('the Health Potion heals 25%, then is out of stock until the window turns', () => {
    const c = hurt();
    const max = effectiveStat(c, 'health');
    const drunk = buyTonic(c, 'draught', DAY, 0, 1)!;
    expect(drunk.character.currentHealth).toBeCloseTo(c.currentHealth + max * 0.25, 6);
    expect(drunk.healed).toBeCloseTo(max * 0.25, 6);
    expect(drunk.character.gold).toBe(1000 - tonicPrice('draught', 1));
    expect(tonicState(drunk.character, 'draught', DAY, 0, 1).status).toBe('out');
    expect(buyTonic(drunk.character, 'draught', DAY, 0, 1)).toBeNull();
    expect(tonicState(drunk.character, 'draught', '2026-11-14', 0, 1).status).toBe('out');
    expect(tonicState(drunk.character, 'draught', '2026-11-15', 0, 1).status).toBe('buy');
  });

  it('a gold potion costs 60 at the first boss', () => {
    expect(tonicState(hurt(), 'draught', DAY, 0, 1)).toMatchObject({ currency: 'gold', price: 60 });
    expect(tonicState(hurt(), 'crit', DAY, 0, 1)).toMatchObject({ currency: 'gold', price: 60 });
  });

  it.each([0, 3])('prices follow the boss, not the prestige (prestige %i): half a kill at boss 15', (prestige) => {
    const c = { ...hurt(), prestige };
    expect(tonicState(c, 'draught', DAY, 0, 15)).toMatchObject({ currency: 'gold', price: 95 });
    expect(buyTonic(c, 'draught', DAY, 0, 15)!.character.gold).toBe(1000 - 95);
    expect(tonicState(c, 'crit', DAY, 0, 15)).toMatchObject({ currency: 'gold', price: 95 });
  });

  it('the Crit Potion adds +10% crit for 3 days', () => {
    expect(TONIC_DEFS.find((d) => d.id === 'crit')!.effect).toBe('+10% crit chance for 3 days.');
  });

  it('no Health Potion at full health', () => {
    const base = makeCharacter({ gold: 1000 });
    const c = { ...base, currentHealth: effectiveStat(base, 'health') };
    expect(tonicState(c, 'draught', DAY, 0, 1).status).toBe('full');
    expect(buyTonic(c, 'draught', DAY, 0, 1)).toBeNull();
  });

  it('a boost still running holds its potion back after the window turns', () => {
    const c = buyTonic(hurt(10000), 'crit', DAY, 0, 1)!.character;
    expect(tonicState(c, 'crit', DAY, 0, 1).status).toBe('out');
    expect(tonicState(c, 'crit', '2026-11-15', 0, 1)).toMatchObject({ status: 'active', daysLeft: 1 });
    expect(buyTonic(c, 'crit', '2026-11-15', 0, 1)).toBeNull();
    expect(tonicState(c, 'heal', '2026-11-15', 0, 1).status).toBe('buy');
  });

  it('the Small EXP Potion grants the EXP boost', () => {
    const c = buyTonic(hurt(), 'exp', DAY, 99, 1)!.character;
    expect(activeExpBoost(c, DAY)).toBeDefined();
  });

  it('short on gold buys no potion', () => {
    const c = hurt(0);
    expect(tonicState(c, 'heal', DAY, 0, 1).status).toBe('short');
    expect(buyTonic(c, 'heal', DAY, 0, 1)).toBeNull();
  });

  it('needs no shop stock: a new hero buys a Health Potion for 60 gold', () => {
    const c = { ...makeCharacter({ gold: 100 }), currentHealth: 1 };
    const drunk = buyTonic(c, 'draught', DAY, 0, 1)!.character;
    expect(drunk.gold).toBe(40);
    expect(drunk.potions).toEqual({ key: '2026-11-12', sold: ['draught'] });
    expect(tonicState(drunk, 'draught', DAY, 0, 1).status).toBe('out');
  });

  it('a fallen hero buys none', () => {
    const c = { ...makeCharacter({ gold: 1000 }), currentHealth: 0 };
    expect(buyTonic(c, 'draught', DAY, 0, 1)).toBeNull();
    expect(buyTonic(c, 'crit', DAY, 0, 1)).toBeNull();
  });

  it('a death keeps the potions bought', () => {
    const drunk = buyTonic(hurt(), 'exp', DAY, 99, 1)!.character;
    const boss = { index: 1, personality: 'balanced', maxHealth: 100, health: 100, physicalAttack: 20, magicAttack: 20, armor: 10, magicResist: 10, lifestealPct: 0 } as const;
    expect(resolvePlayerDeathIfDead({ ...drunk, currentHealth: 0 }, { ...boss }, createRng(1)).character.potions).toEqual(drunk.potions);
  });
});

describe('EXP potions for gems', () => {
  const c = makeCharacter({ gold: 1000 });

  it('the Small EXP Potion costs 30 gems and leaves gold alone', () => {
    expect(tonicState(c, 'exp', DAY, 29, 1).status).toBe('short');
    expect(tonicState(c, 'exp', DAY, 30, 1)).toMatchObject({ price: 30, currency: 'gems', status: 'buy' });
    const bought = buyTonic(c, 'exp', DAY, 30, 1)!;
    expect(bought.gemsSpent).toBe(30);
    expect(characterGold(bought.character)).toBe(characterGold(c));
    expect(activeExpBoost(bought.character, DAY)).toMatchObject({ bonus: 0.25, durationDays: 3 });
  });

  it('the Large EXP Potion costs 80 gems for +50% EXP over 3 days', () => {
    expect(TUNING.DOUBLE_EXP_BONUS).toBe(0.5);
    expect(tonicState(c, 'double-exp', DAY, 79, 1).status).toBe('short');
    expect(buyTonic(c, 'double-exp', DAY, 79, 1)).toBeNull();
    expect(tonicState(c, 'double-exp', DAY, 80, 1)).toMatchObject({ price: 80, currency: 'gems', status: 'buy' });
    const bought = buyTonic(c, 'double-exp', DAY, 80, 1)!;
    expect(bought.gemsSpent).toBe(80);
    expect(activeExpBoost(bought.character, DAY)).toMatchObject({ bonus: 0.5, durationDays: 3 });
  });

  it('a +100% boost from before the update still reads as the Large EXP Potion', () => {
    const old = applyExpBoost(c, DAY, 1, 3);
    expect(tonicState(old, 'double-exp', DAY, 999, 1).status).toBe('active');
    expect(tonicState(old, 'exp', DAY, 999, 1).status).toBe('buy');
  });

  it('buying one EXP potion replaces the other', () => {
    const single = buyTonic(c, 'exp', DAY, 99, 1)!.character;
    expect(tonicState(single, 'double-exp', DAY, 99, 1).status).toBe('buy');
    const doubled = buyTonic(single, 'double-exp', DAY, 99, 1)!.character;
    expect(doubled.statusEffects!.filter((e) => e.type === 'expBoost')).toHaveLength(1);
    expect(activeExpBoost(doubled, DAY)!.bonus).toBe(TUNING.DOUBLE_EXP_BONUS);
  });

  it('an old gold Small EXP Potion runs out as it was', () => {
    const old = applyExpBoost(c, addDaysToDayKey(DAY, -1)); // bought yesterday, under the old gold price
    expect(tonicState(old, 'exp', DAY, 0, 1)).toMatchObject({ status: 'active', daysLeft: 2 });
    expect(tonicState(old, 'double-exp', DAY, 80, 1).status).toBe('buy');
  });

  it('crit and mending stay on gold', () => {
    expect(tonicState(c, 'crit', DAY, 0, 1)).toMatchObject({ currency: 'gold', price: tonicPrice('crit', 1) });
    expect(tonicState({ ...c, prestige: 3 }, 'crit', DAY, 0, 1).price).toBe(tonicPrice('crit', 1));
    expect(buyTonic(c, 'heal', DAY, 0, 1)!.gemsSpent).toBe(0);
  });
});

describe('tonicEffect', () => {
  it('the Health Potion names its heal in HP', () => {
    const hero = makeCharacter();
    const heal = (effectiveStat(hero, 'health') * TUNING.DRAUGHT_HEAL_PCT) / 100;
    expect(tonicEffect(hero, 'draught')).toBe(`Heal ${formatCompact(heal)} HP.`);
  });

  it('still names it at full health', () => {
    const hero = makeCharacter();
    expect(tonicEffect({ ...hero, currentHealth: effectiveStat(hero, 'health') }, 'draught')).toMatch(/^Heal \d[\d.]*K? HP\.$/);
  });

  it('other potions keep their line', () => {
    expect(tonicEffect(makeCharacter(), 'crit')).toBe(TONIC_DEFS.find((d) => d.id === 'crit')!.effect);
  });
});

describe('the Antidote', () => {
  const hero = (gold = 1000) => makeCharacter({ gold });
  const curses = [
    { type: 'wounds' as const, appliedDayKey: DAY, durationDays: 2, effectRate: 0.5 },
    { type: 'blind' as const, appliedDayKey: DAY, durationDays: 2 },
    { type: 'sever' as const, appliedDayKey: DAY, durationDays: 2 },
    { type: 'sunder' as const, appliedDayKey: DAY, durationDays: 2 },
  ];
  const crit = { type: 'critBoost' as const, appliedDayKey: DAY, durationDays: 3, bonus: 0.1 };

  it('reads clean with nothing harmful on', () => {
    expect(tonicState(hero(), 'antidote', DAY, 0, 15).status).toBe('clean');
    expect(buyTonic(hero(), 'antidote', DAY, 0, 15)).toBeNull();
  });

  it('reads clean when the only Wounds has run out', () => {
    const c = { ...hero(), statusEffects: [{ ...curses[0], appliedDayKey: addDaysToDayKey(DAY, -3) }] };
    expect(tonicState(c, 'antidote', DAY, 0, 15).status).toBe('clean');
  });

  it('poison alone makes it buyable', () => {
    expect(tonicState({ ...hero(), poison: { sinceDayKey: DAY } }, 'antidote', DAY, 0, 15)).toMatchObject({ status: 'buy', price: 190 });
  });

  it('clears every curse and the poison, keeps the boosts, and is out for the window', () => {
    const c = { ...hero(), statusEffects: [...curses, crit], poison: { sinceDayKey: DAY } };
    const cured = buyTonic(c, 'antidote', DAY, 0, 15)!.character;
    expect(cured.statusEffects).toEqual([crit]);
    expect(cured.poison).toBeUndefined();
    expect(cured.gold).toBe(1000 - tonicPrice('antidote', 15));
    expect(tonicPrice('antidote', 15)).toBe(190);
    expect(tonicState({ ...cured, poison: { sinceDayKey: DAY } }, 'antidote', DAY, 0, 15).status).toBe('out');
  });

  it('names what it cured, poison first, and not a curse that had run out', () => {
    const all = { ...hero(), statusEffects: [...curses, crit], poison: { sinceDayKey: DAY } };
    expect(buyTonic(all, 'antidote', DAY, 0, 15)!.cured).toEqual(['poison', 'Wounds', 'Blind', 'Sever', 'Sunder']);
    const stale = { ...hero(), statusEffects: [{ ...curses[0], appliedDayKey: addDaysToDayKey(DAY, -3) }], poison: { sinceDayKey: DAY } };
    expect(buyTonic(stale, 'antidote', DAY, 0, 15)!.cured).toEqual(['poison']);
  });

  it('a fallen hero buys none', () => {
    const c = { ...hero(), currentHealth: 0, poison: { sinceDayKey: DAY } };
    expect(buyTonic(c, 'antidote', DAY, 0, 15)).toBeNull();
  });
});
