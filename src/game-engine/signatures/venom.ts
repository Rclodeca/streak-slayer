// Venom, the Venom Hollow's signature: once it has fired, a hit that lands
// poisons the hero, who then loses 10% of max HP at each day's end, never
// below 1 HP, until a perfect day cures it (or the boss, or the dungeon, is
// gone). The Widow's Fang turns it round: worn, hits don't poison, and a
// perfect day poisons the boss instead (see the Fang's half, below).

import { bossSkillEffectText } from '../bossSkills';
import { TUNING } from '../constants/tuning';
import { hasItemEffect } from '../items';
import { effectiveStat } from '../stats';
import type { Character } from '../types';
import { signatureFired } from './types';
import type { Signature } from './types';

export function heroPoisoned(character: Character): boolean {
  return character.poison !== undefined;
}

function withoutPoison(character: Character): Character {
  const cured = { ...character };
  delete cured.poison;
  return cured;
}

export const venom: Signature = {
  id: 'venom',
  relic: 'widows-fang',
  name: 'Venom',
  icon: 'venom',
  line: bossSkillEffectText('venom')!,
  // A hit that did damage poisons, once; the day it began is kept for the first tick.
  afterHit: (character, boss, hitDayKey, damage) => {
    if (!signatureFired(boss, 'venom') || damage <= 0 || hasItemEffect(character, 'widows-fang') || heroPoisoned(character)) return character;
    return { ...character, poison: { sinceDayKey: hitDayKey } };
  },
  clear: (character, boss) => (heroPoisoned(character) && !signatureFired(boss, 'venom') ? withoutPoison(character) : character),
  settle: ({ character, boss, endedDayKey, perfect }) => {
    const poison = character.poison;
    if (!poison) return { character, boss, events: [] };
    if (perfect) return { character: withoutPoison(character), boss, events: [] };
    // The first tick comes at the end of the day after the hit.
    if (poison.sinceDayKey >= endedDayKey) return { character, boss, events: [] };
    const amount = Math.min((effectiveStat(character, 'health') * TUNING.BOSS_SKILLS.VENOM_PCT) / 100, character.currentHealth - 1);
    if (amount <= 0) return { character, boss, events: [] };
    return { character: { ...character, currentHealth: character.currentHealth - amount }, boss, events: [{ kind: 'poison-tick', who: 'hero', amount }] };
  },
  heroTiles: (character) =>
    heroPoisoned(character) ? [{ icon: 'venom', label: 'Poisoned', value: `${TUNING.BOSS_SKILLS.VENOM_PCT}%/day`, note: 'A perfect day cures it.' }] : [],
  bossTiles: (_character, boss) => (signatureFired(boss, 'venom') ? [{ icon: 'venom', label: 'Venom', value: 'Active', note: bossSkillEffectText('venom') }] : []),
};
