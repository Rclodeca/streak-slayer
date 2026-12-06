import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { effectiveStat, talentRank } from '../game-engine';
import type { Character } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useCharacterStore } from '../store/characterStore';
import { useTalentFx } from './useTalentFx';
import { useTalentPurchase } from './useTalentPurchase';

describe('useTalentPurchase', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    useTalentFx().take();
  });

  function hero(overrides: Partial<Character>, gems = 0) {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, level: 10, talentsUnlocked: true, ...overrides });
    useAccountStore().initFromSave({ startingGemsPaid: true, gems, highestLevel: 10 }, 10);
    return characterStore;
  }

  it('spends a point and the node’s gold, and no gems', () => {
    const characterStore = hero({ gold: 1000, talentPoints: 2, talents: { might: 3 } }, 9);
    const purchase = useTalentPurchase();
    expect(purchase.goldFor('precision')).toBe(50);
    expect(purchase.points.value).toBe(2);
    expect(purchase.buy('precision')).toBe(true);
    expect(characterStore.character.gold).toBe(950);
    expect(characterStore.character.talentPoints).toBe(1);
    expect(purchase.points.value).toBe(1);
    expect(talentRank(characterStore.character, 'precision')).toBe(1);
    expect(useAccountStore().account.gems).toBe(9);
  });

  it('buys one rank on a double tap with one point', () => {
    const characterStore = hero({ gold: 1000, talentPoints: 1 });
    const purchase = useTalentPurchase();
    expect(purchase.buy('might')).toBe(true);
    expect(purchase.buy('might')).toBe(false);
    expect(talentRank(characterStore.character, 'might')).toBe(1);
    expect(characterStore.character.gold).toBe(975);
  });

  it('changes nothing with no point', () => {
    const characterStore = hero({ gold: 1000, talentPoints: 0 });
    const purchase = useTalentPurchase();
    expect(purchase.canBuy('might')).toBe(false);
    expect(purchase.buy('might')).toBe(false);
    expect(characterStore.character.gold).toBe(1000);
  });

  it('does not heal when Vigor raises max health, as equipping a health item does not', () => {
    const characterStore = hero({ gold: 500, talentPoints: 1, currentHealth: 5 });
    useTalentPurchase().buy('vigor');
    expect(characterStore.character.currentHealth).toBe(5);
    expect(effectiveStat(characterStore.character, 'health')).toBeGreaterThan(effectiveStat({ ...characterStore.character, talents: {} }, 'health'));
  });

  it('notes the nodes a rank opens and a node taking its last rank, for the tree to play', () => {
    hero({ gold: 1000, talentPoints: 3, talents: { might: 1 } });
    const purchase = useTalentPurchase();
    const fx = useTalentFx();
    purchase.buy('precision');
    expect(fx.take()).toEqual({ opened: ['keen-edge', 'brawn'], mastered: null });
    purchase.buy('might');
    expect(fx.take()).toEqual({ opened: [], mastered: null });
    purchase.buy('might');
    expect(fx.take()).toEqual({ opened: [], mastered: 'might' });
  });
});
