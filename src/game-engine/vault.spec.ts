import { describe, expect, it } from 'vitest';
import { GOLD_POUCHES, pouchGold } from './constants/economy';
import { resolvePlayerDeathIfDead } from './combat';
import { createRng } from './rng';
import type { Character } from './types';
import { buyPouch, pouchState } from './vault';

function makeCharacter(overrides: Partial<Character> = {}): Character {
  const starterStats = { physicalDamage: 10, magicDamage: 10, healing: 6, health: 50, trueDamage: 6 };
  return {
    level: 20,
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

describe('the Gold Pouches', () => {
  it('pay the same at every prestige', () => {
    expect(pouchGold('large', 10)).toBe(280); // 2 × 140
    expect(pouchState(makeCharacter({ prestige: 4 }), 'large', 99, 10, DAY).gold).toBe(pouchGold('large', 10));
    expect(pouchState(makeCharacter({ prestige: 0 }), 'large', 99, 10, DAY).gold).toBe(pouchGold('large', 10));
  });

  it('the small pays one kill of gold for its gems, the large two, each once a day', () => {
    const character = makeCharacter({ gold: 50 });
    expect(pouchState(character, 'small', 99, 10, DAY)).toEqual({ gems: 25, gold: 140, status: 'buy' });
    expect(pouchState(character, 'large', 99, 10, DAY)).toEqual({ gems: 45, gold: 280, status: 'buy' });
    const small = buyPouch(character, 'small', 99, 10, DAY)!;
    expect(small).toMatchObject({ gold: 140, gemsSpent: 25 });
    expect(small.character.gold).toBe(190);
    expect(pouchState(small.character, 'small', 99, 10, DAY).status).toBe('cooldown');
    expect(buyPouch(small.character, 'small', 99, 10, DAY)).toBeNull();
    const large = buyPouch(small.character, 'large', 99, 10, DAY)!;
    expect(large.character.gold).toBe(470);
    expect(pouchState(large.character, 'large', 99, 10, DAY).status).toBe('cooldown');
    expect(pouchState(large.character, 'small', 99, 10, '2026-11-14').status).toBe('buy');
    expect(pouchState(large.character, 'large', 99, 10, '2026-11-14').status).toBe('buy');
  });

  it('short on gems buys nothing', () => {
    expect(pouchState(makeCharacter(), 'large', GOLD_POUCHES.large.gems - 1, 10, DAY).status).toBe('short');
    expect(buyPouch(makeCharacter(), 'small', GOLD_POUCHES.small.gems - 1, 10, DAY)).toBeNull();
  });

  it('a fallen hero buys nothing', () => {
    expect(buyPouch(makeCharacter({ currentHealth: 0 }), 'small', 99, 10, DAY)).toBeNull();
  });
});

describe('a death', () => {
  it('keeps the pouch marks', () => {
    const fallen = { ...makeCharacter(), pouchDayKeys: { large: DAY }, currentHealth: 0 };
    const boss = { index: 3, personality: 'balanced', maxHealth: 100, health: 100, physicalAttack: 20, magicAttack: 20, armor: 10, magicResist: 10, lifestealPct: 0 } as const;
    const { character } = resolvePlayerDeathIfDead(fallen, { ...boss }, createRng(1));
    expect(character.pouchDayKeys).toEqual({ large: DAY });
  });
});
