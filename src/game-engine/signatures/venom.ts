// Venom, the Venom Hollow's signature: once it has fired, a hit that lands
// poisons the hero, who then loses 10% of max HP at each day's end, never
// below 1 HP, until a perfect day cures it (or the boss, or the dungeon, is
// gone). The Red Widow's Heart turns it round: worn, hits don't poison, and a
// perfect day poisons the boss instead (see the Heart's half, below).

import { bossSkillEffectText, resolveBreakpoints } from '../bossSkills';
import { TUNING } from '../constants/tuning';
import { hasItemEffect } from '../items';
import { effectiveStat } from '../stats';
import { addDaysToDayKey } from '../time';
import type { Character } from '../types';
import { signatureFired } from './types';
import type { SettleEvent, SettleInput, SettleResult, Signature } from './types';

export function heroPoisoned(character: Character): boolean {
  return character.poison !== undefined;
}

function withoutPoison(character: Character): Character {
  const cured = { ...character };
  delete cured.poison;
  return cured;
}

/**
 * The day's end for the hero: poison that began after the ended day (a hit landing in the morning's recap) is
 * left alone; else a perfect day cures it, else it ticks, the night it began included.
 */
function settleHero({ character, boss, endedDayKey, perfect }: SettleInput): SettleResult {
  const poison = character.poison;
  if (!poison || poison.sinceDayKey > endedDayKey) return { character, boss, events: [] };
  if (perfect) return { character: withoutPoison(character), boss, events: [] };
  const amount = Math.min((effectiveStat(character, 'health') * TUNING.BOSS_SKILLS.VENOM_PCT) / 100, character.currentHealth - 1);
  if (amount <= 0) return { character, boss, events: [] };
  const events: SettleEvent[] = [{ kind: 'poison-tick', who: 'hero', amount }];
  return { character: { ...character, currentHealth: character.currentHealth - amount }, boss, events };
}

/**
 * The Red Widow's Heart's half: a perfect day with it worn poisons the boss, once;
 * a poisoned boss then loses 20% of its max HP each night (never below 1 HP,
 * and the kill is always a check). The tick can cross a skill's line, which
 * fires then, on the new day, as a blow's would (resolveBreakpoints).
 */
function settleBoss({ character, boss, endedDayKey, perfect, rng }: SettleInput): SettleResult {
  const poisoned = perfect && !boss.fangPoison && hasItemEffect(character, 'widows-fang') ? { ...boss, fangPoison: { sinceDayKey: endedDayKey } } : boss;
  if (!poisoned.fangPoison) return { character, boss, events: [] };
  const ticked = { ...poisoned, health: Math.max(1, poisoned.health - (poisoned.maxHealth * TUNING.ITEM_EFFECTS.FANG_PCT) / 100) };
  const out = resolveBreakpoints(poisoned.health, ticked, character, addDaysToDayKey(endedDayKey, 1), rng);
  const amount = poisoned.health - out.boss.health;
  const events: SettleEvent[] = amount > 0 ? [{ kind: 'poison-tick', who: 'boss', amount }] : [];
  return { character: out.character, boss: out.boss, events, ...(out.fired && { fired: out.fired }) };
}

export const venom: Signature = {
  id: 'venom',
  relic: 'widows-fang',
  name: 'Venom',
  icon: 'venom',
  line: bossSkillEffectText('venom')!,
  // A hit that did damage poisons, once; `hitDayKey` is the day it landed, which the first tick waits for.
  afterHit: (character, boss, hitDayKey, damage) => {
    if (!signatureFired(boss, 'venom') || damage <= 0 || hasItemEffect(character, 'widows-fang') || heroPoisoned(character)) return character;
    return { ...character, poison: { sinceDayKey: hitDayKey } };
  },
  clear: (character, boss) => (heroPoisoned(character) && !signatureFired(boss, 'venom') ? withoutPoison(character) : character),
  settle: (input) => {
    const hero = settleHero(input);
    const fang = settleBoss({ ...input, character: hero.character });
    return { ...fang, events: [...hero.events, ...fang.events] };
  },
  heroTiles: (character) =>
    heroPoisoned(character) ? [{ icon: 'venom', label: 'Poisoned', value: `${TUNING.BOSS_SKILLS.VENOM_PCT}%/day`, note: 'A perfect day cures it.' }] : [],
  bossTiles: (_character, boss) => [
    ...(signatureFired(boss, 'venom') ? [{ icon: 'venom' as const, label: 'Venom', value: 'Active', note: bossSkillEffectText('venom') }] : []),
    ...(boss.fangPoison ? [{ icon: 'venom' as const, label: 'Poisoned', value: `${TUNING.ITEM_EFFECTS.FANG_PCT}%/day`, note: 'Until it dies' }] : []),
  ],
};
