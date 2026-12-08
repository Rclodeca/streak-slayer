import { describe, expect, it } from 'vitest';
import {
  applyResist,
  BOSS_ART_COUNT,
  bossArt,
  bossFamily,
  bossNumber,
  bossAttackAnchorHealth,
  bossExpReward,
  bossBaseHealth,
  damageReductionPct,
  rescaleBoss,
  expectedLevelForBossIndex,
  generateBoss,
  withBossNumber,
  PERSONALITY_NAME,
  personalityWeightsForIndex,
  rescaleBossToHealthBands,
  resistPctForIndex,
  rollRunDifficultyModifier,
} from './boss';
import { statAtLevel } from './leveling';
import { createRng, type Rng } from './rng';
import { TUNING } from './constants/tuning';
import type { Boss, HybridPersonality, Personality } from './types';

type EmphasizedStat = 'health' | 'physicalAttack' | 'magicAttack' | 'armor' | 'magicResist';

describe('bossBaseHealth', () => {
  it('grows boss HP in bands', () => {
    const expected: [number, number][] = [[1, 750], [10, 6446.066], [12, 10396.86], [13, 12164.326], [15, 16651.746],
      [20, 36508.088], [30, 175488.114], [31, 194791.806], [40, 498284.632], [60, 3349440.447]];
    for (const [index, hp] of expected) expect(bossBaseHealth(index)).toBeCloseTo(hp, 2);
    expect(bossBaseHealth(100) / 105203981.953).toBeCloseTo(1, 6);
    expect(bossBaseHealth(20, 1.1)).toBeCloseTo(36508.088 * 1.1, 2);
  });

  it('keeps every band rising faster than kills can level', () => {
    const bands = TUNING.BOSS_HEALTH_GROWTH_BANDS;
    expect(bands[0][0]).toBe(1);
    expect(bands.every(([, rate]) => rate > 1.05)).toBe(true);
  });

  it('rescales a saved boss to the bands, keeping its HP percent', () => {
    const boss = { ...generateBoss(24, createRng(3)), maxHealth: 170000, health: 85000 };
    const out = rescaleBossToHealthBands(boss);
    expect(out.maxHealth).toBeCloseTo(170000 * 0.373754, 0);
    expect(out.health / out.maxHealth).toBeCloseTo(0.5);
    expect({ ...out, health: 0, maxHealth: 0 }).toEqual({ ...boss, health: 0, maxHealth: 0 });
    const early = generateBoss(12, createRng(4));
    expect(rescaleBossToHealthBands(early).maxHealth).toBeCloseTo(early.maxHealth);
  });

  it('scales linearly with an explicit difficultyModifier', () => {
    expect(bossBaseHealth(5, 1.1)).toBeCloseTo(bossBaseHealth(5) * 1.1, 10);
    expect(bossBaseHealth(5, 0.9)).toBeCloseTo(bossBaseHealth(5) * 0.9, 10);
  });
});

describe('resistPctForIndex', () => {
  it('starts at BOSS_RESIST_BASE_PCT_START at boss 1 for every tier', () => {
    for (const tier of [undefined, 2, 3, 4, 5]) {
      expect(resistPctForIndex(1, tier)).toBeCloseTo(TUNING.BOSS_RESIST_BASE_PCT_START, 10);
    }
  });

  it('reaches the base END (no tier) and each tier cap at BOSS_RESIST_RAMP_END_INDEX, and stays flat afterward', () => {
    const end = TUNING.BOSS_RESIST_RAMP_END_INDEX;
    expect(resistPctForIndex(end)).toBeCloseTo(TUNING.BOSS_RESIST_BASE_PCT_END, 10);
    expect(resistPctForIndex(end + 50)).toBeCloseTo(TUNING.BOSS_RESIST_BASE_PCT_END, 10);
    for (const tier of [2, 3, 4, 5]) {
      expect(resistPctForIndex(end, tier)).toBeCloseTo(TUNING.BOSS_RESIST_TIER_CAP_PCT[tier], 10);
      expect(resistPctForIndex(end + 50, tier)).toBeCloseTo(TUNING.BOSS_RESIST_TIER_CAP_PCT[tier], 10);
    }
  });

  it('never exceeds the 5x cap, never decreases with index, and higher tiers never reduce less', () => {
    for (let i = 1; i <= 60; i++) {
      let previousTier = resistPctForIndex(i);
      for (const tier of [2, 3, 4, 5]) {
        const pct = resistPctForIndex(i, tier);
        expect(pct).toBeGreaterThanOrEqual(previousTier);
        expect(pct).toBeLessThanOrEqual(TUNING.BOSS_RESIST_TIER_CAP_PCT[5]);
        previousTier = pct;
      }
      if (i > 1) expect(resistPctForIndex(i)).toBeGreaterThanOrEqual(resistPctForIndex(i - 1));
    }
  });
});

describe('rollRunDifficultyModifier', () => {
  it('stays within [1 - RUN_DIFFICULTY_VARIANCE_PCT, 1 + RUN_DIFFICULTY_VARIANCE_PCT]', () => {
    for (let seed = 0; seed < 500; seed++) {
      const modifier = rollRunDifficultyModifier(createRng(seed));
      expect(modifier).toBeGreaterThanOrEqual(1 - TUNING.RUN_DIFFICULTY_VARIANCE_PCT);
      expect(modifier).toBeLessThanOrEqual(1 + TUNING.RUN_DIFFICULTY_VARIANCE_PCT);
    }
  });

  it('varies across seeds rather than always landing on the same value', () => {
    const values = new Set(Array.from({ length: 20 }, (_, seed) => rollRunDifficultyModifier(createRng(seed))));
    expect(values.size).toBeGreaterThan(1);
  });
});

describe('generateBoss difficulty modifier', () => {
  it('rolls and stores a fresh modifier when none is provided', () => {
    const boss = generateBoss(1, createRng(1));
    expect(boss.difficultyModifier).toBeGreaterThanOrEqual(1 - TUNING.RUN_DIFFICULTY_VARIANCE_PCT);
    expect(boss.difficultyModifier).toBeLessThanOrEqual(1 + TUNING.RUN_DIFFICULTY_VARIANCE_PCT);
  });

  it('reuses a provided modifier exactly instead of rolling a new one', () => {
    const boss = generateBoss(4, createRng(1), 1.1);
    expect(boss.difficultyModifier).toBe(1.1);
  });

  it('scales health by the provided modifier, holding the rng seed fixed', () => {
    const baseline = generateBoss(5, createRng(7), 1);
    const harder = generateBoss(5, createRng(7), 1.1);
    // Same seed, same personality/jitter rolls — only the budget differs.
    expect(harder.personality).toBe(baseline.personality);
    expect(harder.health).toBeCloseTo(baseline.health * 1.1, 6);
  });

  it('leaves armor/magicResist untouched by the modifier — they follow resistPctForIndex, not the health curve', () => {
    const baseline = generateBoss(5, createRng(7), 1);
    const harder = generateBoss(5, createRng(7), 1.1);
    expect(harder.armor).toBeCloseTo(baseline.armor, 10);
    expect(harder.magicResist).toBeCloseTo(baseline.magicResist, 10);
  });

  it('leaves physicalAttack/magicAttack untouched by the modifier — they follow missDamagePctForIndex, not the budget', () => {
    const baseline = generateBoss(5, createRng(7), 1);
    const harder = generateBoss(5, createRng(7), 1.1);
    expect(harder.physicalAttack).toBeCloseTo(baseline.physicalAttack, 10);
    expect(harder.magicAttack).toBeCloseTo(baseline.magicAttack, 10);
  });
});

describe('personalityWeightsForIndex', () => {
  it('matches the base weights exactly at index 1', () => {
    expect(personalityWeightsForIndex(1)).toEqual(TUNING.BOSS_PERSONALITY_WEIGHTS);
  });

  it('makes every single-stat personality equally likely at and beyond the ramp-end index', () => {
    for (const index of [TUNING.BOSS_PERSONALITY_RAMP_END_INDEX, TUNING.BOSS_PERSONALITY_RAMP_END_INDEX + 50, 200]) {
      const commonWeight = Math.max(...Object.values(TUNING.BOSS_PERSONALITY_WEIGHTS));
      for (const [key, weight] of Object.entries(personalityWeightsForIndex(index))) {
        if (key in TUNING.BOSS_PERSONALITY_RAMP_CEILING) continue;
        expect(weight).toBeCloseTo(commonWeight, 10);
      }
    }
  });

  it('lifts the hybrids to their own ceiling, a little under the common weight', () => {
    const commonWeight = Math.max(...Object.values(TUNING.BOSS_PERSONALITY_WEIGHTS));
    const late = personalityWeightsForIndex(TUNING.BOSS_PERSONALITY_RAMP_END_INDEX + 20);
    for (const [key, ceiling] of Object.entries(TUNING.BOSS_PERSONALITY_RAMP_CEILING)) {
      expect(late[key as HybridPersonality]).toBeCloseTo(ceiling, 10);
      expect(ceiling).toBeLessThan(commonWeight);
      expect(TUNING.BOSS_PERSONALITY_WEIGHTS[key as HybridPersonality]).toBeLessThan(ceiling);
    }
  });

  it('linearly closes the gap for a rare personality between index 1 and the ramp end', () => {
    const rampEnd = TUNING.BOSS_PERSONALITY_RAMP_END_INDEX;
    const midIndex = Math.round((1 + rampEnd) / 2);
    const base = TUNING.BOSS_PERSONALITY_WEIGHTS.armored5x;
    const mid = personalityWeightsForIndex(midIndex).armored5x;
    const end = personalityWeightsForIndex(rampEnd).armored5x;
    expect(mid).toBeGreaterThan(base);
    expect(mid).toBeLessThan(end);
  });

  it('leaves already-common personalities unchanged at every index', () => {
    for (const index of [1, 5, 15, 30]) {
      expect(personalityWeightsForIndex(index).balanced).toBe(TUNING.BOSS_PERSONALITY_WEIGHTS.balanced);
    }
  });
});

describe('bossExpReward', () => {
  it('pays 64% of the next level at the slayer\'s level, ±10%', () => {
    expect(bossExpReward(10, () => 0.5)).toBeCloseTo(166.4, 10);
    expect(bossExpReward(10, () => 0)).toBeCloseTo(149.76, 10);
    expect(bossExpReward(10, () => 0.999999)).toBeCloseTo(183.04, 3);
    expect(bossExpReward(20, () => 0.5)).toBeCloseTo(281.6, 10);
  });

  it('never pays under the 33 EXP floor', () => {
    expect(bossExpReward(1, () => 0.5)).toBe(33);
    expect(bossExpReward(2, () => 0.5)).toBe(33);
  });
});

describe('expectedLevelForBossIndex — calibration', () => {
  it('follows the per-skill sim', () => {
    expect(expectedLevelForBossIndex(20)).toBe(23);
    expect(expectedLevelForBossIndex(30)).toBe(40);
    expect(expectedLevelForBossIndex(50)).toBe(89);
  });
});

/**
 * Builds an rng whose first call returns `firstValue` (to force a specific
 * `pickWeighted` outcome for personality selection) and whose subsequent
 * calls delegate to a real seeded rng (for stat jitter, crit/reflect/
 * lifesteal rolls, etc).
 */
function forcedPersonalityRng(firstValue: number, seed: number): Rng {
  let usedFirst = false;
  const underlying = createRng(seed);
  return () => {
    if (!usedFirst) {
      usedFirst = true;
      return firstValue;
    }
    return underlying();
  };
}

// pickWeighted normalizes TUNING.BOSS_PERSONALITY_WEIGHTS and subtracts
// weights in declared-key order, so each personality's roll (its running
// total right before its own weight is subtracted, expressed as a fraction
// of the grand total) lands squarely inside that personality's bucket.
const PERSONALITY_WEIGHT_TOTAL = Object.values(TUNING.BOSS_PERSONALITY_WEIGHTS).reduce((a, b) => a + b, 0);
const FORCED_ROLL_FOR = (() => {
  const rolls: Partial<Record<Personality, number>> = {};
  let runningTotal = 0;
  for (const [key, weight] of Object.entries(TUNING.BOSS_PERSONALITY_WEIGHTS)) {
    rolls[key as Personality] = (runningTotal + weight / 2) / PERSONALITY_WEIGHT_TOTAL;
    runningTotal += weight;
  }
  return rolls as Record<Personality, number>;
})();

// The 15% minimum hit lifts every boss-1 attack, so tests of the raw
// multipliers at index 1 run with it off.
function withMinHitPct<T>(pct: number, fn: () => T): T {
  const original = TUNING.MISS_DAMAGE_MIN_PCT_OF_MAX_HP;
  (TUNING as { MISS_DAMAGE_MIN_PCT_OF_MAX_HP: number }).MISS_DAMAGE_MIN_PCT_OF_MAX_HP = pct;
  try {
    return fn();
  } finally {
    (TUNING as { MISS_DAMAGE_MIN_PCT_OF_MAX_HP: number }).MISS_DAMAGE_MIN_PCT_OF_MAX_HP = original;
  }
}

describe('generateBoss minimum hit', () => {
  const minAttack = (TUNING.MISS_DAMAGE_MIN_PCT_OF_MAX_HP * TUNING.BASE_STATS.health) / TUNING.MISS_DAMAGE_FACTOR;

  it("lifts a balanced boss-1 boss's attacks to the minimum hit", () => {
    for (let seed = 0; seed < 50; seed++) {
      const boss = generateBoss(1, forcedPersonalityRng(FORCED_ROLL_FOR.balanced, seed), 1);
      expect(boss.physicalAttack).toBeCloseTo(minAttack, 8);
      expect(boss.magicAttack).toBeCloseTo(minAttack, 8);
    }
  });

  it("goes on after the multiplier: a 5x brute's boss-1 attack is already past it and unchanged", () => {
    for (let seed = 0; seed < 50; seed++) {
      const floored = generateBoss(1, forcedPersonalityRng(FORCED_ROLL_FOR.brute5x, seed), 1);
      const raw = withMinHitPct(0, () => generateBoss(1, forcedPersonalityRng(FORCED_ROLL_FOR.brute5x, seed), 1));
      expect(floored.physicalAttack).toBeGreaterThan(minAttack);
      expect(floored.physicalAttack).toBe(raw.physicalAttack);
      expect(floored.magicAttack).toBeCloseTo(minAttack, 8);
    }
  });

  it('leaves a late boss on the curve, where it is already past the minimum', () => {
    for (let seed = 0; seed < 50; seed++) {
      const anchor = bossAttackAnchorHealth(20, TUNING.BASE_STATS.health, expectedLevelForBossIndex(20));
      const floored = generateBoss(20, createRng(seed), 1, anchor);
      const raw = withMinHitPct(0, () => generateBoss(20, createRng(seed), 1, anchor));
      expect(floored).toEqual(raw);
    }
  });
});

describe('generateBoss', () => {
  it('always spawns with maxHealth === health (jitter rolled once, reused)', () => {
    for (let seed = 0; seed < 50; seed++) {
      const rng = createRng(seed);
      const boss = generateBoss(3, rng, 1);
      expect(boss.maxHealth).toBe(boss.health);
    }
  });

  it('rolls no crit chance of its own — only Frenzy makes a boss crit', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(generateBoss(1, createRng(seed), 1)).not.toHaveProperty('critChance');
      expect(generateBoss(20, createRng(seed), 1)).not.toHaveProperty('critChance');
    }
  });

  it('never rolls a permanent reflect — Reflect is a boss skill now', () => {
    for (let seed = 0; seed < 100; seed++) {
      const boss = generateBoss(1, createRng(seed), 1);
      expect('reflectPct' in boss).toBe(false);
      expect(boss.reflectDayKey).toBeUndefined();
    }
  });

  it('rolls lifestealPct from the configured tiers, mostly 0', () => {
    const validValues = Object.keys(TUNING.BOSS_LIFESTEAL_WEIGHTS).map(Number);
    const results: number[] = [];
    for (let seed = 0; seed < 500; seed++) {
      results.push(generateBoss(1, createRng(seed), 1).lifestealPct);
    }
    for (const lifestealPct of results) {
      expect(validValues).toContain(lifestealPct);
    }
    expect(results.filter((l) => l === 0).length).toBeGreaterThan(results.length * 0.6);
    expect(results.some((l) => l > 0)).toBe(true);
  });

  it('generates the requested personality when forced', () => {
    for (const personality of Object.keys(FORCED_ROLL_FOR) as Personality[]) {
      const rng = forcedPersonalityRng(FORCED_ROLL_FOR[personality], 1);
      const boss = generateBoss(1, rng, 1);
      expect(boss.personality).toBe(personality);
    }
  });

  type Single = Exclude<Personality, 'balanced' | HybridPersonality>;
  const EMPHASIZED_STAT: Record<Single, EmphasizedStat> = {
    tank: 'health',
    armored: 'armor',
    armored3x: 'armor',
    armored4x: 'armor',
    armored5x: 'armor',
    warded: 'magicResist',
    warded3x: 'magicResist',
    warded4x: 'magicResist',
    warded5x: 'magicResist',
    brute: 'physicalAttack',
    brute3x: 'physicalAttack',
    brute4x: 'physicalAttack',
    brute5x: 'physicalAttack',
    arcane: 'magicAttack',
    arcane3x: 'magicAttack',
    arcane4x: 'magicAttack',
    arcane5x: 'magicAttack',
  };

  // Armored/warded only diverge from balanced as the index climbs — see the
  // resist-personality tests below — so they're excluded from the index-1 checks.
  const RESIST_STATS: EmphasizedStat[] = ['armor', 'magicResist'];

  it.each(
    (Object.entries(EMPHASIZED_STAT) as [Single, EmphasizedStat][]).filter(
      ([, stat]) => !RESIST_STATS.includes(stat),
    ),
  )(
    "personality '%s' makes its emphasized stat '%s' statistically higher than the balanced baseline",
    (personality, stat) => {
      const iterations = 150;
      let emphasizedTotal = 0;
      let balancedTotal = 0;
      for (let seed = 0; seed < iterations; seed++) {
        const emphasizedRng = forcedPersonalityRng(FORCED_ROLL_FOR[personality], seed * 2 + 1);
        const balancedRng = forcedPersonalityRng(FORCED_ROLL_FOR.balanced, seed * 2 + 2);
        // Forced at index 1 — FORCED_ROLL_FOR's boundaries are computed from
        // the base weights, which only match the effective weights (see
        // personalityWeightsForIndex) at index 1, before the rarity ramp
        // shifts them.
        emphasizedTotal += withMinHitPct(0, () => generateBoss(1, emphasizedRng, 1))[stat];
        balancedTotal += withMinHitPct(0, () => generateBoss(1, balancedRng, 1))[stat];
      }
      const emphasizedAvg = emphasizedTotal / iterations;
      const balancedAvg = balancedTotal / iterations;
      // Every multiplier tier (2x-5x) at least doubles the stat's share of
      // the (renormalized) budget, so the average should be meaningfully
      // higher than balanced — well outside the ±10% per-sample jitter noise
      // once averaged.
      expect(emphasizedAvg).toBeGreaterThan(balancedAvg * 1.2);
    },
  );

  const MULTIPLIER_TIERS: Array<{ lower: Single; higher: Single }> = [
    { lower: 'armored', higher: 'armored3x' },
    { lower: 'armored3x', higher: 'armored4x' },
    { lower: 'armored4x', higher: 'armored5x' },
    { lower: 'warded', higher: 'warded3x' },
    { lower: 'warded3x', higher: 'warded4x' },
    { lower: 'warded4x', higher: 'warded5x' },
    { lower: 'brute', higher: 'brute3x' },
    { lower: 'brute3x', higher: 'brute4x' },
    { lower: 'brute4x', higher: 'brute5x' },
    { lower: 'arcane', higher: 'arcane3x' },
    { lower: 'arcane3x', higher: 'arcane4x' },
    { lower: 'arcane4x', higher: 'arcane5x' },
  ];

  it.each(MULTIPLIER_TIERS.filter(({ lower }) => !RESIST_STATS.includes(EMPHASIZED_STAT[lower])))(
    "personality '$higher' emphasizes its stat more than '$lower'",
    ({ lower, higher }) => {
      const stat = EMPHASIZED_STAT[lower];
      const iterations = 150;
      let lowerTotal = 0;
      let higherTotal = 0;
      for (let seed = 0; seed < iterations; seed++) {
        const lowerRng = forcedPersonalityRng(FORCED_ROLL_FOR[lower], seed * 2 + 1);
        const higherRng = forcedPersonalityRng(FORCED_ROLL_FOR[higher], seed * 2 + 2);
        // Forced at index 1 for the same reason as the emphasized-stat test
        // above — FORCED_ROLL_FOR only lines up with the effective weights
        // before the rarity ramp kicks in.
        lowerTotal += withMinHitPct(0, () => generateBoss(1, lowerRng, 1))[stat];
        higherTotal += withMinHitPct(0, () => generateBoss(1, higherRng, 1))[stat];
      }
      expect(higherTotal / iterations).toBeGreaterThan(lowerTotal / iterations);
    },
  );
});

describe('generateBoss armor/magicResist by personality', () => {
  // At BOSS_PERSONALITY_RAMP_END_INDEX every personality has equal weight, so
  // a personality's forced roll is just the middle of its slot in key order.
  const index = TUNING.BOSS_PERSONALITY_RAMP_END_INDEX;
  const weights = personalityWeightsForIndex(index);
  const weightTotal = Object.values(weights).reduce((a, b) => a + b, 0);
  const bossFor = (personality: Personality, seed: number) => {
    let before = 0;
    for (const [key, weight] of Object.entries(weights)) {
      if (key === personality) break;
      before += weight;
    }
    const roll = (before + weights[personality] / 2) / weightTotal;
    let usedFirst = false;
    const underlying = createRng(seed);
    const rng: Rng = () => {
      if (!usedFirst) {
        usedFirst = true;
        return roll;
      }
      return underlying();
    };
    return generateBoss(index, rng, 1);
  };
  const reduction = (stat: number) => damageReductionPct(stat);

  it.each([
    ['armored', 'armor', 2],
    ['armored3x', 'armor', 3],
    ['armored4x', 'armor', 4],
    ['armored5x', 'armor', 5],
    ['warded', 'magicResist', 2],
    ['warded3x', 'magicResist', 3],
    ['warded4x', 'magicResist', 4],
    ['warded5x', 'magicResist', 5],
  ] as const)("'%s' reaches its tier's reduction on %s deep in a run, within jitter", (personality, stat, tier) => {
    for (let seed = 0; seed < 40; seed++) {
      const boss = bossFor(personality, seed);
      expect(boss.personality).toBe(personality);
      expect(Math.abs(reduction(boss[stat]) - TUNING.BOSS_RESIST_TIER_CAP_PCT[tier])).toBeLessThanOrEqual(0.0301);
    }
  });

  it.each([
    ['warlord', 'armor', 2, 'physicalAttack', 1.5],
    ['warlord3x', 'armor', 3, 'physicalAttack', 2],
    ['dragon', 'armor', 2, 'magicAttack', 1.5],
    ['dragon3x', 'armor', 3, 'magicAttack', 2],
    ['serpent', 'magicResist', 2, 'physicalAttack', 1.5],
    ['serpent3x', 'magicResist', 3, 'physicalAttack', 2],
    ['wraith', 'magicResist', 2, 'magicAttack', 1.5],
    ['wraith3x', 'magicResist', 3, 'magicAttack', 2],
  ] as const)("hybrid '%s' pairs its %s tier %i with a x%f %s", (personality, resist, tier, attack, multiplier) => {
    const other = attack === 'physicalAttack' ? 'magicAttack' : 'physicalAttack';
    const otherResist = resist === 'armor' ? 'magicResist' : 'armor';
    for (let seed = 0; seed < 40; seed++) {
      const boss = bossFor(personality, seed);
      expect(boss.personality).toBe(personality);
      expect(Math.abs(reduction(boss[resist]) - TUNING.BOSS_RESIST_TIER_CAP_PCT[tier])).toBeLessThanOrEqual(0.0301);
      expect(Math.abs(reduction(boss[otherResist]) - TUNING.BOSS_RESIST_BASE_PCT_END)).toBeLessThanOrEqual(0.0301);
      // The attacks share one baseline (each ±10% jitter), so the ratio is the multiplier within ±22%.
      expect(boss[attack] / boss[other]).toBeGreaterThan(multiplier * 0.8);
      expect(boss[attack] / boss[other]).toBeLessThan(multiplier * 1.25);
    }
  });

  it.each(['warlord', 'warlord3x', 'serpent', 'serpent3x'] as const)("never leans a '%s' boss toward magic", (personality) => {
    for (let seed = 0; seed < 60; seed++) expect(bossFor(personality, seed).physicalShare).toBeGreaterThanOrEqual(0.5);
  });

  it.each(['dragon', 'dragon3x', 'wraith', 'wraith3x'] as const)("never leans a '%s' boss toward physical", (personality) => {
    for (let seed = 0; seed < 60; seed++) expect(bossFor(personality, seed).physicalShare).toBeLessThanOrEqual(0.5);
  });

  it('keeps the non-emphasized resist, and brute/arcane/balanced bosses, on the base curve', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const personality of ['balanced', 'brute5x', 'arcane5x', 'tank'] as const) {
        const boss = bossFor(personality, seed);
        expect(Math.abs(reduction(boss.armor) - TUNING.BOSS_RESIST_BASE_PCT_END)).toBeLessThanOrEqual(0.0301);
        expect(Math.abs(reduction(boss.magicResist) - TUNING.BOSS_RESIST_BASE_PCT_END)).toBeLessThanOrEqual(0.0301);
      }
      expect(reduction(bossFor('armored5x', seed).magicResist)).toBeLessThan(0.4);
    }
  });

  it('never lets jitter push a reduction past the 5x cap or below 0', () => {
    for (let seed = 0; seed < 200; seed++) {
      const boss = bossFor('armored5x', seed);
      expect(reduction(boss.armor)).toBeLessThanOrEqual(TUNING.BOSS_RESIST_TIER_CAP_PCT[5] + 1e-9);
      expect(reduction(boss.magicResist)).toBeGreaterThanOrEqual(0);
    }
  });

  it('gives a tank personality more health than a balanced boss', () => {
    let tankTotal = 0;
    let balancedTotal = 0;
    for (let seed = 0; seed < 100; seed++) {
      tankTotal += bossFor('tank', seed).health;
      balancedTotal += bossFor('balanced', seed).health;
    }
    expect(tankTotal / balancedTotal).toBeCloseTo(TUNING.BOSS_TANK_HEALTH_MULTIPLIER, 1);
  });
});

describe('damageReductionPct', () => {
  it('is 0 at resist 0 and approaches, but never reaches, 1 as resist grows without bound', () => {
    expect(damageReductionPct(0)).toBe(0);
    expect(damageReductionPct(TUNING.RESIST_K)).toBeCloseTo(0.5, 10);
  });

  it('regression: stays strictly within [0, 1) for resist values up to at least 1e9', () => {
    const values = [0, 1, 10, 100, 1_000, 1e6, 1e9, 1e12];
    for (const resist of values) {
      const pct = damageReductionPct(resist);
      expect(pct).toBeGreaterThanOrEqual(0);
      expect(pct).toBeLessThan(1);
    }
  });

  it('regression: applyResist always leaves at least some positive damage even for enormous resist', () => {
    for (const resist of [1e9, 1e12]) {
      const remaining = applyResist(1000, resist);
      expect(remaining).toBeGreaterThan(0);
    }
  });
});

describe('PERSONALITY_NAME', () => {
  const personalities: Personality[] = [
    'balanced',
    'tank',
    'armored',
    'armored3x',
    'armored4x',
    'armored5x',
    'warded',
    'warded3x',
    'warded4x',
    'warded5x',
    'brute',
    'brute3x',
    'brute4x',
    'brute5x',
    'arcane',
    'arcane3x',
    'arcane4x',
    'arcane5x',
    'warlord',
    'warlord3x',
    'dragon',
    'dragon3x',
    'serpent',
    'serpent3x',
    'wraith',
    'wraith3x',
  ];

  it('has a non-empty flavor name for every personality', () => {
    for (const personality of personalities) {
      expect(PERSONALITY_NAME[personality]).toBeTruthy();
    }
  });

  it('never leaks the literal internal "3x/4x/5x" tier suffix into the display name', () => {
    for (const personality of personalities) {
      expect(PERSONALITY_NAME[personality]).not.toMatch(/\dx\b/i);
    }
  });
});

describe('generateBoss — hidden attack lean', () => {
  // generateBoss is passed difficultyModifier 1 so the forced first roll is the personality pick.
  const bossFor = (personality: Personality, seed: number) =>
    generateBoss(1, forcedPersonalityRng(FORCED_ROLL_FOR[personality], seed), 1);

  it('always rolls a physicalShare of 0.3, 0.4, 0.5, 0.6 or 0.7', () => {
    for (let seed = 0; seed < 300; seed++) {
      const share = generateBoss(1, createRng(seed)).physicalShare;
      expect([0.3, 0.4, 0.5, 0.6, 0.7].some((allowed) => Math.abs((share as number) - allowed) < 1e-9)).toBe(true);
    }
  });

  it('rolls an even split about half the time, 60/40 about a quarter and 70/30 about a quarter', () => {
    const iterations = 4000;
    let even = 0;
    let sixty = 0;
    let seventy = 0;
    for (let seed = 0; seed < iterations; seed++) {
      const share = generateBoss(1, createRng(seed)).physicalShare as number;
      const favored = Math.max(share, 1 - share);
      if (Math.abs(favored - 0.5) < 1e-9) even++;
      else if (Math.abs(favored - 0.6) < 1e-9) sixty++;
      else seventy++;
    }
    expect(even / iterations).toBeGreaterThan(0.45);
    expect(even / iterations).toBeLessThan(0.55);
    expect(sixty / iterations).toBeGreaterThan(0.2);
    expect(sixty / iterations).toBeLessThan(0.3);
    expect(seventy / iterations).toBeGreaterThan(0.2);
    expect(seventy / iterations).toBeLessThan(0.3);
  });

  it.each(['brute', 'brute3x', 'brute4x', 'brute5x'] as const)("never leans a '%s' boss toward magic", (personality) => {
    for (let seed = 0; seed < 300; seed++) {
      expect(bossFor(personality, seed).physicalShare).toBeGreaterThanOrEqual(0.5);
    }
  });

  it.each(['arcane', 'arcane3x', 'arcane4x', 'arcane5x'] as const)("never leans an '%s' boss toward physical", (personality) => {
    for (let seed = 0; seed < 300; seed++) {
      expect(bossFor(personality, seed).physicalShare).toBeLessThanOrEqual(0.5);
    }
  });

  it.each(['balanced', 'tank', 'armored', 'warded'] as const)("leans a '%s' boss either way", (personality) => {
    let towardPhysical = 0;
    let towardMagic = 0;
    for (let seed = 0; seed < 600; seed++) {
      const share = bossFor(personality, seed).physicalShare as number;
      if (share > 0.5 + 1e-9) towardPhysical++;
      if (share < 0.5 - 1e-9) towardMagic++;
    }
    expect(towardPhysical).toBeGreaterThan(50);
    expect(towardMagic).toBeGreaterThan(50);
  });

  it('leaves every other rolled stat exactly as it was before the lean existed, for a given seed', () => {
    // Rolled after the Wounds ability, so the lean can't shift any earlier rng() draw.
    // Seed 42 at index 5 was captured before the lean was added, and re-captured
    // when Reflect left the roll order, the boss health/attack curves eased, and
    // health moved to growth bands (a float-rounding change only, at boss 5),
    // when the random boss crit roll left the generator, and when base boss HP rose to 750. The art
    // image is rolled after the lean, so it's set aside here too. The minimum
    // hit is off, since it would lift both attacks and hide a shifted roll.
    const { physicalShare, art, ...rest } = withMinHitPct(0, () => generateBoss(5, createRng(42)));
    expect(physicalShare).toBeDefined();
    expect(art).toBeDefined();
    expect(rest).toEqual({
      index: 5,
      personality: 'warded',
      maxHealth: 2130.856461553651,
      health: 2130.856461553651,
      physicalAttack: 562.8261029047989,
      magicAttack: 605.1786344194317,
      armor: 206.2447934692112,
      magicResist: 373.3143935951569,
      lifestealPct: 0,
      difficultyModifier: 1.0202207503840328,
    });
  });
});

describe('expectedLevelForBossIndex', () => {
  const points = TUNING.EXPECTED_LEVEL_BY_BOSS_INDEX;

  it('returns the control-point level exactly at each control point', () => {
    for (const [index, level] of points) expect(expectedLevelForBossIndex(index)).toBeCloseTo(level, 10);
  });

  it('interpolates linearly between control points', () => {
    const [[x1, y1], [x2, y2]] = [points[2], points[3]];
    expect(expectedLevelForBossIndex((x1 + x2) / 2)).toBeCloseTo((y1 + y2) / 2, 10);
  });

  it('extrapolates past the last control point along the last segment, and never drops below level 1', () => {
    const [[x1, y1], [x2, y2]] = [points[points.length - 2], points[points.length - 1]];
    const slope = (y2 - y1) / (x2 - x1);
    expect(expectedLevelForBossIndex(x2 + 10)).toBeCloseTo(y2 + slope * 10, 10);
    expect(expectedLevelForBossIndex(-100)).toBe(1);
  });

  it('is non-decreasing in boss index', () => {
    let prev = expectedLevelForBossIndex(1);
    for (let i = 2; i <= 80; i++) {
      const next = expectedLevelForBossIndex(i);
      expect(next).toBeGreaterThanOrEqual(prev);
      prev = next;
    }
  });
});

describe('bossAttackAnchorHealth / boss attack vs. player level', () => {
  const starterHealth: number = TUNING.BASE_STATS.health;
  const INDEX = 15;

  function withFollow<T>(follow: number, fn: () => T): T {
    const original = TUNING.BOSS_ATTACK_LEVEL_FOLLOW;
    (TUNING as { BOSS_ATTACK_LEVEL_FOLLOW: number }).BOSS_ATTACK_LEVEL_FOLLOW = follow;
    try {
      return fn();
    } finally {
      (TUNING as { BOSS_ATTACK_LEVEL_FOLLOW: number }).BOSS_ATTACK_LEVEL_FOLLOW = original;
    }
  }

  const attackFor = (level: number, health: number = starterHealth) =>
    generateBoss(INDEX, createRng(7), 1, bossAttackAnchorHealth(INDEX, health, level)).physicalAttack;
  const hitPctOfMaxHp = (level: number, health: number = starterHealth) =>
    (attackFor(level, health) * TUNING.MISS_DAMAGE_FACTOR) / statAtLevel(health, level, 'health');

  it('FOLLOW = 0: the attack ignores the player level entirely', () => {
    withFollow(0, () => {
      expect(attackFor(3)).toBeCloseTo(attackFor(40), 8);
    });
  });

  it("FOLLOW = 1: reproduces the old behaviour (anchor is the player's real level-scaled health)", () => {
    withFollow(1, () => {
      for (const level of [1, 8, 25]) {
        expect(bossAttackAnchorHealth(INDEX, starterHealth, level)).toBeCloseTo(statAtLevel(starterHealth, level, 'health'), 8);
      }
    });
  });

  it('FOLLOW = 0.5: the hit as a % of max HP falls as level rises and rises when below expected', () => {
    withFollow(0.5, () => {
      const expected = Math.round(expectedLevelForBossIndex(INDEX));
      const below = hitPctOfMaxHp(expected - 5);
      const on = hitPctOfMaxHp(expected);
      const above = hitPctOfMaxHp(expected + 5);
      expect(below).toBeGreaterThan(on);
      expect(on).toBeGreaterThan(above);
      let prev = hitPctOfMaxHp(1);
      for (let level = 2; level <= 60; level++) {
        const next = hitPctOfMaxHp(level);
        expect(next).toBeLessThan(prev);
        prev = next;
      }
    });
  });

  it('at exactly the expected level the anchor equals the expected-level health', () => {
    const level = expectedLevelForBossIndex(INDEX);
    expect(bossAttackAnchorHealth(INDEX, starterHealth, level)).toBeCloseTo(statAtLevel(starterHealth, level, 'health'), 8);
  });

  it("scales with the character's own starterStats.health (per-run variation)", () => {
    expect(attackFor(10, starterHealth * 2)).toBeCloseTo(attackFor(10, starterHealth) * 2, 6);
  });
});

describe('boss art', () => {
  it('puts every personality in a family with art', () => {
    for (const personality of Object.keys(PERSONALITY_NAME) as Personality[]) {
      expect(BOSS_ART_COUNT[bossFamily(personality)]).toBeGreaterThan(0);
    }
    expect(bossFamily('balanced')).toBe('drifter');
    expect(bossFamily('tank')).toBe('colossus');
    expect(bossFamily('armored5x')).toBe('armored');
    expect(bossFamily('wraith3x')).toBe('wraith');
  });

  it('rolls one image of the boss\'s own family and keeps it on the boss', () => {
    for (let seed = 0; seed < 200; seed++) {
      const boss = generateBoss(1 + (seed % 40), createRng(seed), 1);
      const count = BOSS_ART_COUNT[bossFamily(boss.personality)];
      expect(Number.isInteger(boss.art)).toBe(true);
      expect(boss.art).toBeGreaterThanOrEqual(0);
      expect(boss.art).toBeLessThan(count);
      expect(bossArt(boss)).toBe(boss.art);
    }
  });

  it('never repeats the previous boss\'s image within a family', () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = createRng(seed);
      let previous = generateBoss(1, rng, 1);
      for (let index = 2; index < 30; index++) {
        const next = generateBoss(index, rng, 1, undefined, previous);
        if (bossFamily(next.personality) === bossFamily(previous.personality)) expect(next.art).not.toBe(bossArt(previous));
        previous = next;
      }
    }
  });

  it('can reach every image in a family', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 400; seed++) {
      const boss = generateBoss(50, forcedPersonalityRng(0.01, seed), 1); // the first personality, balanced: the drifter family
      expect(boss.personality).toBe('balanced');
      seen.add(boss.art as number);
    }
    expect(seen.size).toBe(BOSS_ART_COUNT.drifter);
  });

  it('gives a boss saved before art a fixed image from its index', () => {
    const old = { personality: 'arcane3x' as const, index: 12 };
    expect(bossArt(old)).toBe(bossArt({ ...old }));
    expect(bossArt(old)).toBe(11 % BOSS_ART_COUNT.arcane);
    expect(bossArt({ ...old, art: 99 })).toBe(11 % BOSS_ART_COUNT.arcane); // out of range: same fallback
  });
});

describe('the shown boss number', () => {
  it('reads shownIndex, or the index when there is none', () => {
    expect(bossNumber({ index: 5 })).toBe(5);
    expect(bossNumber({ index: 5, shownIndex: 8 })).toBe(8);
  });

  it('keeps shownIndex only when it differs from the index', () => {
    const boss = generateBoss(5, createRng(1));
    expect('shownIndex' in withBossNumber(boss, 5)).toBe(false);
    expect('shownIndex' in withBossNumber({ ...boss, shownIndex: 9 }, 5)).toBe(false);
    expect(withBossNumber(boss, 8).shownIndex).toBe(8);
  });
});

describe('rescaleBoss', () => {
  it('rescaleBoss keeps HP %, skills and timers', () => {
    const a = bossAttackAnchorHealth(20, 100, 20);
    const fresh = generateBoss(20, createRng(3), 1, a);
    const b: Boss = {
      ...fresh,
      health: fresh.maxHealth * 0.4,
      skills: [{ at: 0.75, skill: 'toll', spent: true, fired: true }, { at: 0.25, skill: 'doom' }],
      doomDueDayKey: '2026-12-09',
    };
    const r = rescaleBoss(b, 26, 26, bossAttackAnchorHealth(26, 100, 24));
    expect(r.index).toBe(26);
    expect(r.health / r.maxHealth).toBeCloseTo(0.4);
    expect(r.maxHealth).toBeGreaterThan(b.maxHealth);
    expect(r.physicalAttack).toBeGreaterThan(b.physicalAttack);
    expect(r.skills).toEqual(b.skills);
    expect(r.doomDueDayKey).toBe('2026-12-09');
    expect(r.personality).toBe(b.personality);
  });
});
