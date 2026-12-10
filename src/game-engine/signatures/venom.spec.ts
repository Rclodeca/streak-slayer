import { describe, expect, it } from 'vitest';
import { generateBoss } from '../boss';
import { createCharacter } from '../character';
import { createRng } from '../rng';
import { effectiveStat } from '../stats';
import type { Boss, Breakpoint, Character } from '../types';
import { afterHeroHit, clearSignatures, refreshSignatures, settleSignatures, signatureBossTiles, signatureHeroTiles } from './index';
import { heroPoisoned } from './venom';

const road = (): Boss => generateBoss(30, createRng(1));
const venomBoss = (over: Partial<Boss> = {}): Boss => ({ ...road(), skills: [{ at: 0.75, skill: 'venom', spent: true, fired: true }], ...over });
const hero = (over: Partial<Character> = {}): Character => ({ ...createCharacter(createRng(2)), ...over });
const settle = (character: Character, boss: Boss, endedDayKey: string, perfect = false) =>
  settleSignatures({ character, boss, habits: [], endedDayKey, perfect, rng: createRng(5) });

describe('Venom: poisoning', () => {
  it('a hit poisons once Venom has fired', () => {
    expect(afterHeroHit(hero(), venomBoss(), 'D1', 50).poison).toEqual({ sinceDayKey: 'D1' });
  });

  it('no poison before Venom fires, when it failed, or on a 0-damage hit', () => {
    const unfired: Boss = { ...road(), skills: [{ at: 0.75, skill: 'venom' }] };
    const failed = venomBoss({ skills: [{ at: 0.75, skill: 'venom', spent: true, fired: true, failed: true }] });
    expect(afterHeroHit(hero(), unfired, 'D1', 50).poison).toBeUndefined();
    expect(afterHeroHit(hero(), failed, 'D1', 50).poison).toBeUndefined();
    expect(afterHeroHit(hero(), venomBoss(), 'D1', 0).poison).toBeUndefined();
    expect(afterHeroHit(hero(), road(), 'D1', 50).poison).toBeUndefined();
  });

  it("a second hit doesn't restack or move the day", () => {
    const poisoned = hero({ poison: { sinceDayKey: 'D1' } });
    expect(afterHeroHit(poisoned, venomBoss(), 'D2', 50)).toBe(poisoned);
  });

  it('the Heart worn cancels the poisoning', () => {
    const fanged = hero({ ownedItemIds: ['widows-fang'], equippedItemIds: ['widows-fang'] });
    expect(afterHeroHit(fanged, venomBoss(), 'D1', 50).poison).toBeUndefined();
  });
});

describe('Venom: the daily tick', () => {
  it('ticks 10% of max HP at the end of the day it began, and every day after', () => {
    const poisoned = hero({ poison: { sinceDayKey: '2026-12-01' } });
    const max = effectiveStat(poisoned, 'health');
    const same = settle({ ...poisoned, currentHealth: max }, venomBoss(), '2026-12-01');
    expect(same.character.currentHealth).toBeCloseTo(max - 0.1 * max);
    expect(same.events).toHaveLength(1);

    const next = settle({ ...poisoned, currentHealth: max }, venomBoss(), '2026-12-02');
    expect(next.character.currentHealth).toBeCloseTo(max - 0.1 * max);
    expect(next.events).toEqual([{ kind: 'poison-tick', who: 'hero', amount: expect.closeTo(0.1 * max) }]);
  });

  it('never below 1 HP', () => {
    const out = settle(hero({ poison: { sinceDayKey: '2026-12-01' }, currentHealth: 5 }), venomBoss(), '2026-12-02');
    expect(out.character.currentHealth).toBe(1);
    expect(out.events[0]).toMatchObject({ amount: 4 });
  });

  it('a hero already at 1 HP loses nothing and logs no tick', () => {
    const out = settle(hero({ poison: { sinceDayKey: '2026-12-01' }, currentHealth: 1 }), venomBoss(), '2026-12-02');
    expect(out.character.currentHealth).toBe(1);
    expect(out.events).toEqual([]);
  });

  it('a perfect day cures it without a tick', () => {
    const poisoned = hero({ poison: { sinceDayKey: '2026-12-01' } });
    const out = settle(poisoned, venomBoss(), '2026-12-02', true);
    expect(out.character.poison).toBeUndefined();
    expect(out.character.currentHealth).toBe(poisoned.currentHealth);
    expect(out.events).toEqual([]);
  });

  it("poison that began after the ended day (a recap's hit) waits, and a perfect ended day does not cure it", () => {
    const poisoned = hero({ poison: { sinceDayKey: '2026-12-02' } });
    const waits = settle(poisoned, venomBoss(), '2026-12-01');
    expect(waits.character).toBe(poisoned);
    expect(waits.events).toEqual([]);
    expect(settle(poisoned, venomBoss(), '2026-12-01', true).character.poison).toEqual({ sinceDayKey: '2026-12-02' });
  });

  it('settling a hero with no poison changes nothing', () => {
    const plain = hero();
    expect(settle(plain, venomBoss(), '2026-12-02').character).toBe(plain);
  });
});

describe('Venom: clearing', () => {
  it("clear drops the poison once Venom isn't active", () => {
    const poisoned = hero({ poison: { sinceDayKey: 'D1' } });
    expect(clearSignatures(poisoned, road()).poison).toBeUndefined();
    const unfired: Boss = { ...road(), skills: [{ at: 0.75, skill: 'venom' }] };
    expect(clearSignatures(poisoned, unfired).poison).toBeUndefined();
    expect(clearSignatures(poisoned, venomBoss())).toBe(poisoned);
  });

  it('refresh keeps the poison on a Venom boss and drops it on the road', () => {
    const poisoned = hero({ poison: { sinceDayKey: 'D1' } });
    const now = new Date('2026-12-07T20:00:00Z');
    expect(refreshSignatures(poisoned, venomBoss(), [], now, createRng(3))).toBe(poisoned);
    expect(refreshSignatures(poisoned, road(), [], now, createRng(3)).poison).toBeUndefined();
  });

  it('the hero shows a Poisoned tile while poisoned', () => {
    expect(heroPoisoned(hero())).toBe(false);
    const poisoned = hero({ poison: { sinceDayKey: 'D1' } });
    expect(heroPoisoned(poisoned)).toBe(true);
    expect(signatureHeroTiles(poisoned, venomBoss())).toMatchObject([{ icon: 'venom', label: 'Poisoned', value: '10%/day', note: 'A perfect day cures it.' }]);
    expect(signatureHeroTiles(hero(), venomBoss())).toEqual([]);
  });
});

describe("Red Widow's Heart: poisoning the boss", () => {
  const fanged = (over: Partial<Character> = {}) => hero({ ownedItemIds: ['widows-fang'], equippedItemIds: ['widows-fang'], ...over });
  const full = (over: Partial<Boss> = {}): Boss => ({ ...road(), health: road().maxHealth, ...over });
  const fang = (boss: Boss) => 0.2 * boss.maxHealth;

  it('a perfect day with the Heart worn poisons the boss and ticks that same night', () => {
    const boss = full();
    const out = settle(fanged(), boss, '2026-12-02', true);
    expect(out.boss.fangPoison).toEqual({ sinceDayKey: '2026-12-02' });
    expect(out.boss.health).toBeCloseTo(boss.maxHealth - fang(boss));
    expect(out.events).toEqual([{ kind: 'poison-tick', who: 'boss', amount: expect.closeTo(fang(boss)) }]);
  });

  it('no Fang, no poison; a missed day, no poison', () => {
    const boss = full();
    expect(settle(hero(), boss, '2026-12-02', true).boss).toBe(boss);
    expect(settle(fanged(), boss, '2026-12-02', false).boss).toBe(boss);
  });

  it('once poisoned it keeps ticking with the Heart off and on imperfect days', () => {
    const boss = full({ fangPoison: { sinceDayKey: '2026-12-01' } });
    const out = settle(hero(), boss, '2026-12-02', false);
    expect(out.boss.health).toBeCloseTo(boss.maxHealth - fang(boss));
    expect(out.boss.fangPoison).toEqual({ sinceDayKey: '2026-12-01' });
  });

  it("never below 1 HP, and Undying's floor holds", () => {
    const low = full({ fangPoison: { sinceDayKey: '2026-12-01' }, health: 10 });
    const out = settle(hero(), low, '2026-12-02');
    expect(out.boss.health).toBe(1);
    expect(out.events).toEqual([{ kind: 'poison-tick', who: 'boss', amount: 9 }]);

    // Undying holds the boss at its floor on the day it's active (the new day, as the tick lands on login).
    const held = full({ fangPoison: { sinceDayKey: '2026-12-01' }, health: road().maxHealth * 0.15, undyingDayKey: '2026-12-03' });
    expect(settle(hero(), held, '2026-12-02').boss.health).toBeGreaterThanOrEqual(held.maxHealth * 0.1);
  });

  it('a tick that crosses a line fires that skill, on the new day', () => {
    const boss = full({ fangPoison: { sinceDayKey: '2026-12-01' }, health: road().maxHealth * 0.8, skills: [{ at: 0.75, skill: 'blind' }] });
    const out = settle(hero(), boss, '2026-12-02');
    expect(out.fired).toMatchObject({ skill: 'blind', outcome: 'landed' });
    expect(out.boss.skills).toEqual([{ at: 0.75, skill: 'blind', spent: true, fired: true }]);
    expect(out.character.statusEffects?.[0]).toMatchObject({ type: 'blind', appliedDayKey: '2026-12-03' });
  });

  it('a tick crossing two lines fires only the highest, and spends both', () => {
    const boss = full({
      fangPoison: { sinceDayKey: '2026-12-01' },
      health: road().maxHealth * 0.8,
      skills: [{ at: 0.75, skill: 'blind' }, { at: 0.65 as Breakpoint, skill: 'sunder' }],
    });
    const out = settle(hero(), boss, '2026-12-02');
    expect(out.fired?.skill).toBe('blind');
    expect(out.boss.skills).toEqual([
      { at: 0.75, skill: 'blind', spent: true, fired: true },
      { at: 0.65, skill: 'sunder', spent: true },
    ]);
  });

  it('a new boss starts clean', () => {
    expect(generateBoss(31, createRng(2)).fangPoison).toBeUndefined();
  });

  it("the boss shows a Poisoned tile while the Heart's poison runs", () => {
    const boss = full({ fangPoison: { sinceDayKey: '2026-12-01' } });
    expect(signatureBossTiles(hero(), boss, [], '2026-12-02')).toMatchObject([{ icon: 'venom', label: 'Poisoned', value: '20%/day', note: 'Until it dies' }]);
    expect(signatureBossTiles(hero(), full(), [], '2026-12-02')).toEqual([]);
  });
});
