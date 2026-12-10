import type { BossSkillId, BossStat, Breakpoint, HybridPersonality, Period } from '../types';
import { UNLOCK_LEVELS } from './unlocks';

export const TUNING = {
  // Per-skill stats: every skill hits for its type's full stat (no pools),
  // at 60% of the old pooled values; 8 skills is the reference loadout.
  // Sim: SKILLS=8 POOLS=0 node scripts/balance-sim.mjs
  BASE_STATS: { physicalDamage: 336, magicDamage: 336, healing: 141, health: 1250, trueDamage: 288 },
  // An earlier ~30% cut (from the daily/weekly pool split), applied once to
  // an in-progress run's physicalDamage/magicDamage/healing via
  // character.ts's applyDamagePoolRebalance. health/trueDamage untouched.
  ONE_TIME_DAMAGE_POOL_REBALANCE_PCT: 30,
  // An earlier healing-only cut (269 -> 188), applied once to an in-progress
  // run's existing healing via character.ts's applyHealingRebalance.
  ONE_TIME_HEALING_REBALANCE_PCT: 30,
  // The later healing boost (188 -> 235), applied once to an in-progress
  // run's existing healing via character.ts's applyHealBoost.
  ONE_TIME_HEAL_BOOST_FACTOR: 1.25,
  // The steeper heal ranks' base cut (235 -> 141, with HEAL_RANK_BONUS
  // 0.35 -> 1), applied once to an in-progress run's existing healing via
  // character.ts's applyHealBaseCut.
  ONE_TIME_HEAL_BASE_CUT_FACTOR: 0.6,
  // The health growth rate before LEVEL_HEALTH_HEALING_GROWTH_RATE, so
  // character.ts's applyHealthGrowthBump can scale an in-progress run's
  // currentHealth up with its (level-computed) max health.
  ONE_TIME_OLD_HEALTH_GROWTH_RATE: 0.06,
  // The 2026-11-18 EXP curve: levels come this many times as fast, and each
  // level grows the hero by the old step's root, so a saved run's old level L
  // moves to 1 + (L - 1) × this to keep its stats (see applyExpCurve).
  ONE_TIME_EXP_CURVE_LEVEL_FACTOR: 1.6,
  // A ranger's (an even physical/magic split, see heroClassFor) starting
  // true damage multiplier.
  RANGER_TRUE_DAMAGE_MULTIPLIER: 1.25,
  // The daily ceiling on skill uses (see dailyCheckFactor): the day's first
  // FULL_POWER_CHECKS hit in full, the next ones fade evenly so the
  // LAST_PAID_CHECK-th is the last to do anything, and every use past it
  // hits for 0 and pays no EXP — so piling on skills can't race a run.
  FULL_POWER_CHECKS: 15,
  LAST_PAID_CHECK: 30,
  // Healing skills crowd on their own: the FULL_POWER_HEAL_SKILLS oldest
  // (daily or weekly) heal in full, every later one at CROWDED_HEAL_SKILL_FACTOR,
  // so how many heal skills a run rolled matters less than how high they rank.
  FULL_POWER_HEAL_SKILLS: 2,
  CROWDED_HEAL_SKILL_FACTOR: 0.5,
  STAT_RANDOMIZATION_PCT: 0.05, // ±5% at character creation
  // Levels come 1.6x as fast since the 2026-11-18 EXP curve (good players reach
  // level 30 around day 30, docs/superpowers/specs/2026-11-18-run-sim-design.md),
  // so each level grows the hero by the 1.6th root of the old step: about the
  // same strength by day as before. Was 6% and 9.5%.
  LEVEL_STAT_GROWTH_RATE: 0.0371, // +3.71% compounding per level (damage stats)
  // Health and healing grow faster than damage, so lifesteal (a share of
  // damage dealt) shrinks against max HP over a run while heal skills keep
  // pace. Boss attacks follow, being sized against level-scaled health.
  // 9.5% puts a level-30 hero near 20k max HP (+20% health items) against a
  // ~230k boss.
  LEVEL_HEALTH_HEALING_GROWTH_RATE: 0.0584,
  // Rank progress lines that earn a skill's ranks I-VIII (weeklies count
  // weeks). Ranks are checkpoints: rank progress (not the streak) climbs +1 a
  // completion and reaches them; a miss cuts progress, never the rank.
  RANK_MILESTONES: {
    daily: [3, 10, 20, 30, 50, 100, 200, 300],
    weekly: [3, 6, 10, 16, 25, 40, 65, 100],
  } as Record<Period, number[]>,
  // A miss keeps 1 - this of a skill's rank progress, never dropping below
  // its current rank's line (see resetHabitStreak in streaks.ts).
  RANK_PROGRESS_MISS_LOSS: 0.25,
  // A hit's multiplier is 1 + RANK_BONUS * rank + STREAK_BONUS * streak
  // (see rankMultiplier in streaks.ts). Healing ranks are worth as much as
  // damage ranks, on a base heal cut to 60%: unranked heals are small and a
  // well-ranked heal skill matters more to survival than having a second one.
  // Picked with a balance sim (decent player, 1 heal skill of 8: same deaths
  // as the old 235 base / +35% ranks; ranks off: ~2x the deaths at 99%).
  RANK_BONUS: 1.0,
  HEAL_RANK_BONUS: 1.0,
  STREAK_BONUS: 0.01,
  WEEKLY_STREAK_BONUS: 0.03,
  // Boss health at index 1, and its growth bands: each row's rate applies
  // from that boss on (see bossHealthGrowthRate). Armor and magicResist are
  // authored as damage reduction percents (see BOSS_RESIST_* below), not
  // drawn from a power budget. x1.15 was the first pick for 13+; x1.16 is the
  // in-between if x1.17 drags. Every band must stay well above ~x1.05, or
  // kill EXP (BOSS_KILL_LEVEL_SHARE) can buy levels faster than bosses grow.
  // 650 -> 750 on 2026-12-06 to undo the rank rework's ~15% faster runs.
  BASE_BOSS_HEALTH: 750,
  BOSS_HEALTH_GROWTH_BANDS: [
    [1, 1.27],
    [13, 1.17],
    [31, 1.11],
    [51, 1.09],
  ] as [number, number][],
  // The old flat growth, kept only to rescale a saved boss once (see
  // rescaleBossToHealthBands).
  LEGACY_BOSS_HEALTH_GROWTH_RATE: 1.27,
  // The per-skill cut (no pools, see BASE_STATS), applied once to an
  // in-progress run's physical, magic and true damage via
  // character.ts's applyRankRebalance. Healing and health untouched.
  ONE_TIME_RANK_REBALANCE_DAMAGE_FACTOR: 0.6,
  // Tank personality's health multiplier over a balanced boss.
  BOSS_TANK_HEALTH_MULTIPLIER: 1.5,
  // Non-emphasized armor/magicResist damage reduction: a straight line from
  // START at boss 1 to END at RAMP_END_INDEX, flat afterward. Armored/warded
  // bosses ramp from this same line toward their tier cap over the same
  // index range (see resistPctForIndex in boss.ts), so tanky bosses look
  // like everyone else early and only diverge deep into a run.
  BOSS_RESIST_BASE_PCT_START: 0.1,
  BOSS_RESIST_BASE_PCT_END: 0.35,
  BOSS_RESIST_RAMP_END_INDEX: 30,
  // Reduction an armored/warded boss reaches at RAMP_END_INDEX, keyed by the
  // personality's multiplier tier (2x/3x/4x/5x).
  BOSS_RESIST_TIER_CAP_PCT: { 2: 0.55, 3: 0.7, 4: 0.82, 5: 0.9 } as Record<number, number>,
  // Each run's bosses are scaled by a hidden ±10% multiplier, rolled once
  // per run (see rollRunDifficultyModifier) and never shown in the UI, so
  // some runs are quietly a bit tougher or easier throughout than the
  // tuned baseline above — replay variety without the player being able to
  // tell how hard their current run is stacked to be.
  RUN_DIFFICULTY_VARIANCE_PCT: 0.1,
  // Converts a damage reduction percent to the armor/magicResist stat shown
  // and fed through damageReductionPct: stat = K * r / (1 - r).
  RESIST_K: 1500,
  // A boss kill pays this share of the slayer's next level (see
  // bossExpReward). Kill EXP now follows level, not boss index, so it can't
  // run away on its own: a kill adds about 1.06^(share * (1 + EXP bonus)) of
  // power, and at 0.4 it takes about +270% EXP to match the deepest x1.09
  // HP band. No kill-speed scaling: faster kills already pay more often, and
  // each boss still costs more than the last. The ±10% jitter keeps level-ups
  // from feeling scheduled; the floor keeps the opening kills as they were.
  // ×1.6 with the rest of the EXP shares (2026-11-18 curve; was 0.4, 0.2, 0.3).
  BOSS_KILL_LEVEL_SHARE: 0.64,
  BOSS_KILL_EXP_JITTER_PCT: 0.1,
  BOSS_KILL_MIN_EXP: 33,
  // Each day's due dailies share this fraction of a level, and each week's
  // weeklies this one (see skillCompletionExp). Overdrive uses pay none.
  DAILY_SKILL_LEVEL_SHARE: 0.32,
  WEEKLY_SKILL_LEVEL_SHARE: 0.48,
  // Lowered 0.3 -> 0.17, then -> 0.15 in a boss-growth follow-up pass
  // above: a low-completion ("bad") player accumulates far more misses than
  // anyone else, so this specifically stretches their survivable run length
  // without meaningfully changing a high-completion player's pace (they
  // rarely miss) — the 1.205 growth-rate bump alone pulled "bad" down
  // slightly below its target, and this nudge brought it back.
  MISS_DAMAGE_FACTOR: 0.15,
  // The day's first boss hit lands in full; each later one hits for this share
  // of the one before (1, 0.75, 0.56, ...), so a bad day costs about four
  // full hits at most. More habits still means more risk, but a sloppy
  // player with many habits isn't trapped in a death loop.
  MISS_DAMAGE_FALLOFF: 0.75,
  // ...but never below this share of a full hit, so a pile of missed skills still hurts.
  MISS_DAMAGE_FLOOR: 0.1,
  // Governs physicalAttack/magicAttack — the stats that hurt the player on
  // a missed habit — via an S-curve (logistic) over boss index instead of
  // the unbounded exponential boss health uses: see
  // missDamagePctForIndex in boss.ts. It starts small, rises through the
  // two checkpoints below, and plateaus near this ceiling % of the
  // player's BASE (pre-item) max health afterward, instead of growing
  // unbounded forever. Deliberately keyed off BASE health, not the
  // item-boosted effective health, so equipping health items still makes a
  // real dent in the resulting hit-as-%-of-actual-max-HP — see
  // generateBoss's baseMaxHealth param. Personality multipliers apply on
  // top of this curve, so brute/arcane 2x-5x bosses still climb past the
  // ceiling and remain a genuine one-shot threat — only the non-emphasized
  // baseline is tamed.
  // Must stay strictly above MISS_DAMAGE_CURVE_TARGET_PCT — it's the
  // asymptote the curve approaches but never reaches at the target
  // checkpoint itself.
  // Eased 0.75 -> 0.65 (and the target 0.7 -> 0.6 below) after play-testing:
  // about 11% less per miss at boss 20, 14% at boss 30; boss 1 is unchanged.
  MISS_DAMAGE_CEILING_PCT_OF_MAX_HP: 0.65,
  // The curve's two authored checkpoints — its midpoint/steepness are
  // solved from these (see solveLogisticParams in boss.ts) so the shape is
  // tuned via "how small at the start" and "where it hits the target"
  // rather than raw sigmoid math constants.
  MISS_DAMAGE_CURVE_EARLY_INDEX: 1,
  MISS_DAMAGE_CURVE_EARLY_PCT: 0.05,
  MISS_DAMAGE_CURVE_TARGET_INDEX: 50,
  MISS_DAMAGE_CURVE_TARGET_PCT: 0.6,
  // Each boss attack, after its brute/arcane multiplier, is at least this
  // share of the same base max health the curve uses (0 = off). Lifts bosses
  // 1-13, where the curve alone (5% at boss 1) let misses go unfelt.
  MISS_DAMAGE_MIN_PCT_OF_MAX_HP: 0.15,
  // [boss index, player level] control points for the level an average
  // player has when that boss spawns (linear between points, extrapolated
  // past the last). Boss attacks are sized against the health of this
  // expected level, blended toward the player's real level by
  // BOSS_ATTACK_LEVEL_FOLLOW (0 = ignore the player's level, 1 = always
  // scale to it), so levels above expected shrink each hit as a % of max HP.
  // Calibrated from the median level at each boss spawn for good and decent
  // players with 8 habits, repeated until it settled (it feeds back through
  // the boss's hits):
  // npm run sim -- --calibrate --players good,decent --habits 8 --days 300 --seeds 40
  // Recompute if kill, skill or milestone EXP, the HP bands or the quest curve change.
  EXPECTED_LEVEL_BY_BOSS_INDEX: [
    [1, 1],
    [5, 4],
    [10, 10],
    [15, 16],
    [20, 23],
    [25, 31],
    [30, 40],
    [40, 64],
    [50, 89],
    [60, 112],
  ] as [number, number][],
  BOSS_ATTACK_LEVEL_FOLLOW: 0.5,
  // Unconditional per-level heal (see addExpAndResolveLevelUps) — applied once
  // per level gained in a grant. Sage's Codex and the Renewal talents add to it.
  // 10% ÷ 1.6, since levels come 1.6x as often (2026-11-18 curve).
  LEVEL_UP_HEAL_PCT: 6.25,
  // The Crit Potion adds CRIT_BOOST_BONUS to crit chance (crit chance
  // tops out at 100%) for CRIT_BOOST_DAYS days, counting the day it's picked.
  // +20% until 2026-12-09, which was about +20% damage for 3 days.
  CRIT_BOOST_BONUS: 0.1,
  CRIT_BOOST_DAYS: 3,
  // The Mending Potion multiplies healing by (1 + HEAL_BOOST_BONUS) for
  // HEAL_BOOST_DAYS days, counting the day it's picked. Stacks multiplicatively
  // with Wounds (see healingMultiplier in combat.ts).
  HEAL_BOOST_BONUS: 0.2,
  HEAL_BOOST_DAYS: 3,
  // The EXP boost (the shop's Small EXP Potion) adds EXP_BOOST_BONUS to the EXP
  // multiplier, beside any expGain items, for EXP_BOOST_DAYS days, counting
  // the day it's bought.
  EXP_BOOST_BONUS: 0.25,
  EXP_BOOST_DAYS: 3,
  // The Large EXP Potion, the Small one's big brother: the same boost at
  // DOUBLE_EXP_BONUS (+50% despite the name: the gem sim, 2026-12-03) for
  // DOUBLE_EXP_DAYS days. Only one EXP boost runs at a time; buying either
  // replaces the other.
  DOUBLE_EXP_BONUS: 0.5,
  DOUBLE_EXP_DAYS: 3,
  // The shop's Health Potion restores DRAUGHT_HEAL_PCT% of max health.
  DRAUGHT_HEAL_PCT: 25,
  // The Shop's Enchant multiplies every bonus of one equipped item by
  // DOUBLED_ITEM_MULTIPLIER until that item is discarded. The climbing price,
  // not a cap, limits how many.
  DOUBLED_ITEM_MULTIPLIER: 2,
  // Enchanting doesn't double armorPen/magicPen (too strong) — it adds this many percentage points instead.
  ENCHANT_PEN_BONUS_PCT: 10,
  BASE_CRIT_CHANCE: 0.01, // 1% base crit chance for the player (see leveling.ts effectiveCritChance)
  CRIT_MULTIPLIER: 2, // crit hits deal 2x damage
  // A flat reward bump for weekly habits — see weeklyBonusMultiplier in
  // combat.ts. Deliberately kept OUT of baseDamage (unlike the old,
  // removed WEEKLY_REWARD_MULTIPLIER) so the UI can show it as its own
  // line in the stats modal instead of hiding it inside the base number.
  WEEKLY_BONUS_MULTIPLIER: 2,
  // Quests v2 (see quests.ts): a regular quest pays a share of the EXP needed
  // for the player's next level, decaying with each completion in the same
  // calendar week.
  // How many quests per week count as the baseline. Any positive number
  // (fractions interpolate); slot rewards are rescaled so the first N slots
  // sum to exactly the weekly target.
  QUESTS_PER_WEEK_ON_CURVE: 1,
  // A medium slot-1 quest pays this fraction of expToNextLevel at completion.
  QUEST_TARGET_LEVEL_FRACTION: 0.24, // ×1.6 with the 2026-11-18 curve (was 0.15)
  // Floor on the weekly target so early quests (where the fraction is tiny) still pay something.
  QUEST_MIN_TARGET_EXP: 10,
  // Percent of the weekly target paid by the 1st, 2nd, ... completion in a
  // calendar week: the first five each pay a full slot, then it decays;
  // slots past the end pay 0 (hard ceiling: sum is 632).
  QUEST_SLOT_WEIGHTS: [100, 100, 100, 100, 100, 60, 35, 20, 10, 5, 2],
  QUEST_DIFFICULTY_MULT: { easy: 0.7, medium: 1, hard: 1.3 },
  // Share of a quest's EXP paid when it's finished after its due date (side quests pay this instead of their relic).
  QUEST_OVERDUE_EXP_FRACTION: 0.5,
  // Share of a quest's EXP paid when it has no deadline: no miss can land, so it pays like an overdue one.
  QUEST_NO_DEADLINE_EXP_FRACTION: 0.5,
  // Trials (see trials.ts): Feats' Early riser wants a hard skill checked before this hour.
  TRIALS: {
    EARLY_START_HOUR: 12,
  },
  HABIT_DAMAGE_TYPE_WEIGHTS: { physical: 0.38, magic: 0.38, healing: 0.12, trueDamage: 0.12 },
  // A warrior rolls physical skills a bit more often than magic ones, and a
  // cleric (the mage) the reverse; healing and true damage stay as they are.
  WARRIOR_HABIT_DAMAGE_TYPE_WEIGHTS: { physical: 0.44, magic: 0.32, healing: 0.12, trueDamage: 0.12 },
  CLERIC_HABIT_DAMAGE_TYPE_WEIGHTS: { physical: 0.32, magic: 0.44, healing: 0.12, trueDamage: 0.12 },
  // A ranger rolls true damage two and a half times as often, taken equally
  // from physical and magic.
  RANGER_HABIT_DAMAGE_TYPE_WEIGHTS: { physical: 0.29, magic: 0.29, healing: 0.12, trueDamage: 0.3 },
  // Each hero's preferred skill type: one of a run's first two skills is
  // always this type (see preferredRequired).
  CLASS_PREFERRED_DAMAGE_TYPE: { warrior: 'physical', cleric: 'magic', ranger: 'trueDamage' },
  // At most this share of skills (rounded up) can roll healing — on new rolls
  // only (see healingAllowed).
  HEAL_SKILL_CAP_SHARE: 0.25,
  // A skill rolled as the GUARANTEED_HEAL_SKILL-th or later while no other
  // skill heals always rolls healing (see healingRequired), so no run goes
  // without one.
  GUARANTEED_HEAL_SKILL: 4,
  // Each stat-emphasis family (armored/warded/brute/arcane) escalates
  // 2x -> 3x -> 4x -> 5x, and each tier is 5x rarer than the one below it,
  // so a boss with an extreme multiplier is a rare, memorable spike rather
  // than the norm.
  BOSS_PERSONALITY_WEIGHTS: {
    balanced: 100,
    tank: 100,
    armored: 100,
    armored3x: 20,
    armored4x: 4,
    armored5x: 0.8,
    warded: 100,
    warded3x: 20,
    warded4x: 4,
    warded5x: 0.8,
    brute: 100,
    brute3x: 20,
    brute4x: 4,
    brute5x: 0.8,
    arcane: 100,
    arcane3x: 20,
    arcane4x: 4,
    arcane5x: 0.8,
    // Hybrids (a resist plus an attack): a little rarer than the commons, and
    // they stop short of 100 — see BOSS_PERSONALITY_RAMP_CEILING.
    warlord: 40,
    warlord3x: 8,
    dragon: 40,
    dragon3x: 8,
    serpent: 40,
    serpent3x: 8,
    wraith: 40,
    wraith3x: 8,
  },
  // Where a personality's weight stops climbing at BOSS_PERSONALITY_RAMP_END_INDEX
  // when it isn't the common weight (100): the hybrids stay a little rarer
  // than the single-stat families for the whole game.
  BOSS_PERSONALITY_RAMP_CEILING: {
    warlord: 60,
    warlord3x: 12,
    dragon: 60,
    dragon3x: 12,
    serpent: 60,
    serpent3x: 12,
    wraith: 60,
    wraith3x: 12,
  } as Partial<Record<HybridPersonality, number>>,
  // Each personality's weight above linearly closes the gap to the common
  // tier's weight (100) as the boss index climbs from 1 to this value, so
  // rarity is a real early-game surprise but stops gatekeeping which boss
  // types show up once a run gets deep — by this boss, every personality
  // is equally likely. Pushed 15 -> 50 alongside the miss-damage S-curve
  // (see MISS_DAMAGE_CURVE_* above): the rare 3x-5x attack-emphasis tiers
  // can already one-shot a player once their raw odds are non-negligible
  // (brute3x hit 100% of max HP by boss 10 at the old ramp), so they need
  // to stay rare for longer, not just cap out early.
  BOSS_PERSONALITY_RAMP_END_INDEX: 50,
  // How hard a boss's hits lean toward one damage type, rolled once at
  // generation and hidden from the player: the share of its hits that go to
  // the favored type (0.5 = an even split). A brute/arcane boss always
  // favors its own type; every other personality picks a side at random.
  BOSS_ATTACK_LEAN_WEIGHTS: { '0.5': 50, '0.6': 25, '0.7': 25 },
  // Lifesteal (% of damage dealt to the player healed back to the boss),
  // rolled independently of personality via pickWeighted. Weight ratios
  // mirror the same "much rarer at each step up" shape as
  // BOSS_PERSONALITY_WEIGHTS: most bosses get none, a fifth get the low
  // tier, and the highest tier is rare enough to be a genuine surprise.
  // (Reflect used to roll here too; it's a boss skill now, see BOSS_SKILLS.)
  BOSS_LIFESTEAL_WEIGHTS: { '0': 80, '0.05': 15, '0.1': 4, '0.15': 1 },
  // Total armorPen/magicPen percent from equipped items is clamped to this
  // before reducing a boss's effective armor/magicResist (see combat.ts) —
  // a boss always
  // retains at least 10% of its true resist no matter how much pen is stacked.
  ARMOR_MAGIC_PEN_CAP_PCT: 90,
  // Late-game boss skills, fired at HP breakpoints (see bossSkills.ts).
  BOSS_SKILLS: {
    UNLOCK_INDEX: { wounds: 15, bloodlust: 15, blind: 15, sever: 15, mend: 15, reflect: 15, frenzy: 15, rend: 20, doom: 20, sunder: 20, undying: 20, ravage: 25, empower: 20, ascend: 25, toll: Number.POSITIVE_INFINITY, venom: Number.POSITIVE_INFINITY /* dungeon only: never rolls on the road */ } as Record<BossSkillId, number>,
    // [first boss index of the band, weights for 0/1/2/3 skills]; fixed bands, no blending.
    COUNT_BANDS: [[15, [65, 35, 0, 0]], [20, [45, 35, 20, 0]], [25, [30, 40, 30, 0]], [30, [25, 30, 35, 10]]] as [number, number[]][],
    SLOTS: { 1: [0.5], 2: [0.75, 0.25], 3: [0.75, 0.5, 0.25] } as Record<number, Breakpoint[]>,
    HP_HIT_SKILLS: ['rend', 'ravage', 'doom'] as BossSkillId[],
    LAST_SLOT_SKILLS: ['empower', 'ascend'] as BossSkillId[], // only roll in a boss's lowest breakpoint
    DOUBLED_STATS: ['physicalAttack', 'magicAttack', 'armor', 'magicResist'] as BossStat[], // what Empower picks from and Ascend doubles
    DURATION_DAYS: 2, // Wounds, Bloodlust, Reflect, Frenzy, Blind, Sever, Sunder
    WOUNDS_EFFECT_RATE: 0.5,
    BLOODLUST_HEAL_PCT: 3, // of the boss's max HP, per hit it lands
    REFLECT_PCT: 5, // of the damage the hero deals, thrown back at the hero while it runs
    FRENZY_CRIT_CHANCE: 0.2, // a boss only crits while Frenzy runs; its hits then do TUNING.CRIT_MULTIPLIER
    MEND_HEAL_PCT: 10,
    REND_PCT: 20,
    RAVAGE_PCT: 40,
    DOOM_PCT: 50,
    DOOM_DELAY_DAYS: 3,
    VENOM_PCT: 10, // the share of max HP a poisoned hero loses at each day's end (a dungeon's signature, see signatures/venom.ts)
    SUNDER_FACTOR: 0.5,
    UNDYING_FLOOR_PCT: 10,
  },
  // Dungeons (see dungeons.ts): six bosses each, made at the road's counter
  // with every stat x1.1; a boss slot's first kill on the account pays 2x
  // gold; every boss fires its dungeon's signature skill at 75%.
  DUNGEONS: { BOSSES: 6, STAT_FACTOR: 1.1, FIRST_GOLD_FACTOR: 2, SIGNATURE_AT: 0.75 as const },
  // How many items a boss kill drops (always at least one): percent odds of
  // 1, 2 or 3 at a player level, blended linearly between rows; every level
  // past the last row uses it. Mostly 2 by level 14, 3 never past 10%.
  // The level-keyed tables here were moved with the 2026-11-18 EXP curve so
  // each row lands on the same day it did before (levels 5/10/20/30 became
  // 5/14/29/44; early levels barely moved, since the EXP floors rule there).
  ITEM_DROP_COUNT_ODDS_BY_LEVEL: [
    [1, { 1: 50, 2: 40, 3: 10 }],
    [14, { 1: 20, 2: 70, 3: 10 }],
  ] as [number, { 1: number; 2: number; 3: number }][],
  ITEM_DROP_MAX_COUNT: 3,
  // Each rarity's percent share of item drops at a player level, blended
  // linearly between rows; every level past the last row uses it. Commons
  // fade out and stop at 44, epics never get as common as early commons.
  DROP_RARITY_SHARES_BY_LEVEL: [
    [1, { common: 75, uncommon: 23, rare: 2, epic: 0 }],
    [5, { common: 55, uncommon: 35.5, rare: 9, epic: 0.5 }],
    [14, { common: 30, uncommon: 43, rare: 25, epic: 2 }],
    [29, { common: 10, uncommon: 44, rare: 39, epic: 7 }],
    [44, { common: 0, uncommon: 40, rare: 49, epic: 11 }],
  ] as [number, { common: number; uncommon: number; rare: number; epic: number }][],
  // Physical/magic starting-stat split: createCharacter picks one of these
  // [physical share, magic share] pairs uniformly at random from the ones that
  // read as the picked hero (see heroClassFor), so a warrior or a cleric leans
  // a little or hard and a ranger is even. Applied to the combined
  // physicalDamage+magicDamage pool from BASE_STATS before the usual ±5%
  // jitter.
  DAMAGE_SPLIT_RATIOS: [
    [0.5, 0.5],
    [0.6, 0.4],
    [0.7, 0.3],
    [0.4, 0.6],
    [0.3, 0.7],
  ],
  // Special: at SPECIAL_LEVEL a random daily good habit is handed the Special
  // and permanently deals SPECIAL_MULTIPLIER damage on
  // its first (non-Overdrive) use each period.
  SPECIAL_LEVEL: UNLOCK_LEVELS.special,
  SPECIAL_MULTIPLIER: 1.5,
  // Ult: at ULT_LEVEL a random weekly good habit is handed the Ult and
  // permanently deals ULT_MULTIPLIER damage on its first
  // (non-Overdrive) use each period.
  ULT_LEVEL: UNLOCK_LEVELS.ult,
  ULT_MULTIPLIER: 2.5,
  // Overdrive: the Shop's Overdrive service gives a chosen good habit (any period)
  // the ability to be activated OVERDRIVE_MAX_EXTRA_USES extra times per
  // period, each at OVERDRIVE_DAMAGE_FACTOR damage (and never with the
  // Special/Ult bonus). Permanent for the run, once per habit, so over a long
  // run many habits can end up Overdrive-capable.
  OVERDRIVE_MAX_EXTRA_USES: 2,
  OVERDRIVE_DAMAGE_FACTOR: 0.5,
  // Epic signature and relic effects (see itemEffects.ts and the item's
  // `effect` in constants/itemCatalog.ts). *_PCT thresholds are boss/player
  // health fractions; *_HEAL_PCT values are percents of max health.
  ITEM_EFFECTS: {
    GIANTSLAYER_ABOVE_PCT: 0.75,
    GIANTSLAYER_MULTIPLIER: 1.3,
    HEADSMAN_BELOW_PCT: 0.25,
    HEADSMAN_MULTIPLIER: 1.5,
    VOID_CRIT_MULTIPLIER: 3,
    BLOODTHORN_CRIT_HEAL_PCT: 5,
    SPELLWEAVE_PER_SKILL: 0.1,
    SPELLWEAVE_MAX_STACKS: 3,
    CRIT_STREAK_PER_CRIT: 0.05,
    CRIT_STREAK_MAX_STACKS: 5,
    TITANS_MENDING_BELOW_PCT: 0.5,
    TITANS_MENDING_MULTIPLIER: 1.5,
    CENSER_DAMAGE_FRACTION: 0.5,
    WELLSPRING_DAMAGE_FRACTION: 1, // of the overhealing, as true damage
    SCALES_OF_FATE_FAIL_CHANCE: 0.5,
    OMEN_HOURGLASS_FACTOR: 0.5,
    FANG_PCT: 20, // the share of its max HP a poisoned boss loses at each day's end (Red Widow's Heart)
    TEMPERANCE_MULTIPLIER: 1.5,
    PRISM_FIRST_HIT_MULTIPLIER: 1.5,
    MOONWELL_MULTIPLIER: 2,
    BANNER_MILESTONE_MULTIPLIER: 2,
    DAWNGUARD_FACTOR: 0.5,
    SAGES_INSIGHT_LEVEL_UP_HEAL_PCT: 12, // added to the base level-up heal (and Renewal), not a replacement
    EMBER_HEART_HEAL_PCT: 5,
    SOUL_LANTERN_HEAL_PCT: 30,
    QUILL_EXP_MULTIPLIER: 2,
    MAGPIE_RARE_EPIC_MULTIPLIER: 2,
  },
} as const;
