import type { TalentId } from './constants/talentTree';
import type { TrialMark, TrialSetId } from './constants/trials';

export type DamageType = 'physical' | 'magic' | 'healing' | 'trueDamage';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type Period = 'daily' | 'weekly';

// Each emphasized-stat family (armored/warded/brute/arcane) has an
// escalating 2x/3x/4x/5x tier — see PERSONALITY_MULTIPLIER in boss.ts —
// with higher tiers weighted much rarer (BOSS_PERSONALITY_WEIGHTS). The hybrid
// families (HybridPersonality) pair a resist with an attack and have only two
// tiers, base and 3x.
export type HybridPersonality =
  | 'warlord'
  | 'warlord3x'
  | 'dragon'
  | 'dragon3x'
  | 'serpent'
  | 'serpent3x'
  | 'wraith'
  | 'wraith3x';

export type Personality =
  | HybridPersonality
  | 'balanced'
  | 'tank'
  | 'armored'
  | 'armored3x'
  | 'armored4x'
  | 'armored5x'
  | 'warded'
  | 'warded3x'
  | 'warded4x'
  | 'warded5x'
  | 'brute'
  | 'brute3x'
  | 'brute4x'
  | 'brute5x'
  | 'arcane'
  | 'arcane3x'
  | 'arcane4x'
  | 'arcane5x';

export interface Character {
  // Chosen on the new-hero screen (NewHeroScreen.vue). Undefined means not
  // named yet: createCharacter never sets it, so the first launch shows that
  // screen until the hero is named. A prestige keeps the name (prestigeRun). A
  // save from before names existed loads unnamed too, so it gets asked once.
  name?: string;
  // True from createCharacter until the hero is picked on the new-hero screen
  // (see chooseHero), then false. A save from before the pick has none: its
  // run is already under way, so it isn't offered a new hero.
  heroPending?: boolean;
  level: number;
  exp: number;
  starterStats: {
    physicalDamage: number;
    magicDamage: number;
    healing: number;
    health: number;
    trueDamage: number;
  };
  currentHealth: number;
  ownedItemIds: string[]; // items the character has; equal to equippedItemIds except for drops still waiting in the popup queue
  equippedItemIds: string[]; // subset of ownedItemIds, length <= maxEquipSlots
  critChance: number; // base crit chance (0-1), before item bonuses — see effectiveCritChance
  // Optional so an existing save (no schema-version bump) still loads;
  // undefined is treated as "no active effects" everywhere this is read —
  // see activeWoundsEffect in combat.ts. A fresh character (createCharacter,
  // resolvePlayerDeathIfDead) never sets this, so a new run always starts clean.
  statusEffects?: StatusEffect[];
  // One-time migration marker: undefined means this character predates the
  // 2026-10-04 damage/healing-pool rebalance (daily/weekly pool split made
  // physicalDamage/magicDamage/healing ~30% stronger than intended) and
  // still needs applyDamagePoolRebalance run on it once; true means either
  // it's already been applied, or the character was created fresh after
  // the rebalance (createCharacter sets this immediately so the migration
  // never double-applies once a fresh character gets saved and reloaded).
  // health/trueDamage are deliberately untouched by this migration.
  damagePoolRebalanceApplied?: boolean;
  // Same one-time marker for the later healing-only cut (BASE_STATS.healing
  // 269 -> 188): undefined means applyHealingRebalance still has to run on
  // this character; createCharacter sets it true for the same no-double-cut
  // reason as above.
  healingRebalanceApplied?: boolean;
  // Same one-time marker for the skill-ranks rebalance (no pools, boss HP
  // bands): undefined means applyRankRebalance still has to cut physical,
  // magic and true damage and rescale the boss; createCharacter sets it true.
  rankRebalanceApplied?: boolean;
  // Same one-time marker for the healing boost (BASE_STATS.healing
  // 188 -> 235): undefined means applyHealBoost still has to raise healing;
  // createCharacter sets it true.
  healBoostApplied?: boolean;
  // Same one-time marker for the faster health growth
  // (LEVEL_HEALTH_HEALING_GROWTH_RATE): undefined means applyHealthGrowthBump
  // still has to scale currentHealth up with the bigger max health;
  // createCharacter sets it true.
  healthGrowthBumpApplied?: boolean;
  // Same one-time marker for the steeper heal ranks' base cut
  // (BASE_STATS.healing 235 -> 141): undefined means applyHealBaseCut still
  // has to cut healing; createCharacter sets it true.
  healBaseCutApplied?: boolean;
  // Same one-time marker for the eased rare boss attacks (3x/4x/5x ->
  // 2.5x/3x/3.5x) and the retired random boss crit: undefined means
  // applyBossAttackEase still has to rescale the saved boss; createCharacter
  // sets it true.
  bossAttackEaseApplied?: boolean;
  // Same one-time marker for the 2026-11-18 EXP curve (levels 1.6x as fast,
  // less growth per level): undefined means applyExpCurve still has to move the
  // level so the hero keeps the stats it had; createCharacter sets it true.
  expCurveApplied?: boolean;
  // The equipped items currently enchanted (bought in the Shop, see
  // services.ts); each leaves the list when it's discarded.
  doubledItemIds?: string[];
  // Regular-quest completions this calendar week (undefined = none yet). Lives
  // on the character, so a death starts a fresh count along with everything
  // else in the run.
  questWeek?: QuestWeek;
  // Relics already paid out by a challenge this run (see availableRelics) —
  // kept even if the relic is later dropped, so it is never offered again
  // this run. undefined = none; a death starts a fresh run with none.
  earnedRelicIds?: string[];
  // The day key each once-a-day item effect last fired on (Dawnguard's halved
  // hit, Starfall's crit, Ember Heart's heal, Prism's first hit of each type) — see itemEffects.ts.
  effectDayKeys?: { dawnguard?: string; starfall?: string; emberHeart?: string; prismPhysical?: string; prismMagic?: string; prismTrue?: string };
  // The day key the menu's Undo was last used on — once a day, so undoing
  // and re-checking can't be used to reroll crits (see useUndoCheck).
  undoDayKey?: string;
  // Magic skills used today while Spellweave is equipped (see spellweaveStacks).
  spellweave?: { dayKey: string; count: number };
  // Boss hits that landed today, so each later one hits softer (TUNING.MISS_DAMAGE_FALLOFF).
  bossHitsToday?: { dayKey: string; count: number };
  // Skill uses today (checks, Overdrive uses, resisted bad habits), for the daily ceiling (see dailyCheckFactor).
  checksToday?: { dayKey: string; count: number };
  // Crits landed today while Void Longbow is equipped (see critStreakStacks).
  critStreak?: { dayKey: string; count: number };
  // Whether the quests section is open (see questsOpen in quests.ts). A new
  // hero starts sealed (false) until QUESTS_UNLOCK_LEVEL, when dismissing the
  // "Quests unlocked" popup sets it. It stays open through death and prestige
  // (prestigeRun carries it). Undefined only on a save from before the lock;
  // migrateQuestUnlock settles it.
  questsUnlocked?: boolean;
  // Whether the Shop tab and its Upgrades and Looks sides are open (see
  // shopUnlocks.ts). A new hero starts sealed (false) until each gate's
  // UNLOCK_LEVELS level, when the level-up popup's Onward sets it; kept through
  // death and prestige. Undefined only on a save from before the gates;
  // migrateShopGates settles them.
  shopUnlocked?: boolean;
  servicesUnlocked?: boolean;
  // Inside the Upgrades side: Reroll and Overdrive, and Enchant, each open at
  // their own level (UNLOCK_LEVELS.skillwork, .enchant), kept the same way.
  skillworkUnlocked?: boolean;
  looksUnlocked?: boolean;
  enchantUnlocked?: boolean;
  // Whether the Talents tab is open (see talentsOpen in talents.ts). It opens
  // at TALENTS_UNLOCK_LEVEL when the "Talents unlocked" popup is dismissed and
  // stays open through death (resolvePlayerDeathIfDead carries it). A save
  // from before talents has none and gets the popup once at that level, so
  // nothing migrates it.
  talentsUnlocked?: boolean;
  // Ranks bought per talent node (see buyTalent in talents.ts), each with a
  // talent point and gold. Kept through death and prestige (prestigeRun
  // carries them onto the new run's character).
  talents?: Partial<Record<TalentId, number>>;
  // Talent points to spend: one per level gained (addExpAndResolveLevelUps).
  // Undefined = 0, so a save from before points has none (no back-dated
  // points). Kept through death and prestige, like the ranks.
  talentPoints?: number;
  // Gold to spend (see constants/economy.ts). Undefined = 0. A fresh character
  // (createCharacter: the first launch and every prestige) starts with STARTING_GOLD.
  gold?: number;
  // The potions bought out of the POTION_STOCK_DAYS-day window that starts on
  // `key` (see supplies.ts). Kept through a death; a prestige's fresh hero has
  // none, so every potion is back.
  potions?: { key: string; sold: TonicId[] };
  // Item slots bought this run (0-4, one slot each; see maxEquipSlots), and the
  // service on offer this turn with the rerolls bought in it (see services.ts).
  // A fresh character has neither, so a death resets them and the new run
  // starts on Item slots. A save from before the shop's slots reads the old
  // `takenEventIds` instead (see migrateLevelEvents).
  slotUpgrades?: number;
  // Rerolls, Overdrives and enchants bought this run: each upgrade's next
  // price is the next step on its ladder (see services.ts). A fresh character
  // has none, so a prestige starts them over; a death keeps them.
  upgradesBought?: Partial<Record<'reroll' | 'overdrive' | 'enchant', number>>;
  // The day each Gold Pouch was last bought (see vault.ts). A fresh character
  // has none, so a prestige resets them. (A save from before the two sizes
  // may still carry an unused `pouchDayKey`, and one from before the daily
  // stock took the gem gear an unused `vault`.)
  pouchDayKeys?: Partial<Record<'small' | 'large', string>>;
  // The trial sets (see trials.ts): one entry per set, with its count and the
  // rungs paid. Kept through death (resolvePlayerDeathIfDead carries them) and
  // prestige, so each rung is reached and paid once per account. Undefined
  // until the first load seeds them.
  trials?: TrialEntry[];
  // The one-off trials from before the sets, on an old save only: seedTrials
  // credits them to the sets and drops the field.
  challenges?: ChallengeEntry[];
  // A copy of the account's prestige rank (Account.prestige is the truth), so
  // the stat math (itemBonusPercent, talent max ranks) can read it. Synced on
  // load and on prestige; undefined = 0.
  prestige?: number;
  // Deaths in this climb (since the last prestige); undefined = 0.
  deaths?: number;
  // The worn item the fall will take, picked when the hero falls (markFallItem)
  // so the death screen can name it and a reload can't re-roll it. Cleared on
  // rising or reviving.
  fallItemId?: string;
  // The last day a bad habit was checked off — Perfect day and Clean slate
  // read it when the day ends.
  lastBadCheckDayKey?: string;
  // The last ended day the signatures settled (see settleDay), so a day ticks once.
  settledDayKey?: string;
  // Venom's poison (see signatures/venom.ts): the day of the hit that began it. Undefined while not poisoned.
  poison?: { sinceDayKey: string };
  // The dungeon run under way (see dungeons.ts): which dungeon, which boss
  // (0-5), the road boss's power index at entry, and the road boss itself,
  // waiting with its HP % and used skills. `beatenBefore` is the account's
  // beaten bosses at entry, so the run's screens show what each boss paid. A
  // fresh character has none, so a prestige ends a run.
  dungeonRun?: { id: DungeonId; slot: number; start: number; waiting: Boss; beatenBefore?: number[] };
  // The daily marked habits of Toll and the Wraith's Knell (see toll.ts), newest
  // last. Undefined while nothing marks.
  marks?: { dayKey: string; habitId: string }[];
}

/** An old save's one-off trial (before the trial sets). */
export type ChallengeId =
  | 'perfect-day'
  | 'clean-days'
  | 'resist'
  | 'early-start'
  | 'streak-all'
  | 'new-good'
  | 'new-bad'
  | 'fresh-quests'
  | 'rank-up'
  | 'enchant'
  | 'epic-find'
  | 'true-kill'
  | 'untouched'
  | 'crit-kill'
  | 'quest-run'
  | 'slay-two'
  | 'land-crits';

/** One item for sale in the shop, at the price locked in when the stock was drawn: gold, or gems when `currency` says so. */
/** One of the week's four on the Wares side (see stockWeek in shop.ts). */
export interface WeeklyWare {
  itemId: string;
  /** A found item filling a slot no unfound one could, at the deal price. */
  deal?: true;
  sold?: true;
  /** Held in the week's four through restocks and new weeks, until unpinned or bought. */
  pinned?: true;
}

/**
 * The week's stock, on the account so a death or a prestige keeps it: drawn
 * on the first look each Monday week (`weekKey`, its Monday), redrawn by a gem
 * restock. `dryStocks` counts the relic-less stocks in a row for the relic
 * guarantee; `restocks` the restocks on `restockDayKey`.
 */
export interface WeeklyStock {
  weekKey: string;
  wares: WeeklyWare[];
  dryStocks: number;
  restockDayKey?: string;
  restocks?: number;
  /** The week's gold restock has been used. */
  goldRestocked?: boolean;
}

/** A potion on the Supplies side (see supplies.ts). */
export type TonicId = 'draught' | 'crit' | 'heal' | 'antidote' | 'exp' | 'double-exp';

/** A habit or quest added for a trial; it counts at the next day rollover if it still exists. */
export interface PendingAddition {
  id: string;
  dayKey: string;
  /** The First steps step it would mark. */
  mark?: TrialMark;
}

/** One trial set's state on the character (see trials.ts). */
export interface TrialEntry {
  id: TrialSetId;
  takenDayKey: string;
  /** A counter set's running count (a high-water mark for Longest streak); 0 for a step set. */
  count: number;
  /** The marked rungs reached: the step sets' deeds, Epic finds' relic. */
  marks?: TrialMark[];
  /** The rungs paid, by index into the set's rungs. */
  claimed?: number[];
  /** The last day a day-end check ran (so a repeat run can't double count). */
  lastDayKey?: string;
  pending?: PendingAddition[];
}

/** An old save's one-off trial, read only to credit it to the sets. */
export interface ChallengeEntry {
  id: ChallengeId;
  /** The relic reserved when the challenge was taken, on a save from before trials paid gems. Unused now. */
  relicId?: string;
  takenDayKey: string;
  progress: number;
  /** The last day a day-end check ran for this challenge (so a repeat run can't double count). */
  lastDayKey?: string;
  pending?: PendingAddition[];
  /** Set the day the challenge finished; absent while active. */
  doneDayKey?: string;
  /** True from the finish until the player claims the reward; absent on a paid one (and on a save from before claiming). */
  unclaimed?: boolean;
}

// Discriminated on `type`. Intentionally a plain union rather than a
// registry/plugin system — each effect has its own small lookup helper
// (activeWoundsEffect in combat.ts, activeCritBoost/activeHealBoost/activeExpBoost in leveling.ts).
export type StatusEffect =
  | WoundsStatusEffect
  | CritBoostStatusEffect
  | HealBoostStatusEffect
  | ExpBoostStatusEffect
  | BlindStatusEffect
  | SunderStatusEffect
  | SeverStatusEffect;

/** The Blind boss skill: no rolled crits for `durationDays` days (forced crits still land) — see activeBlind. */
export interface BlindStatusEffect {
  type: 'blind';
  appliedDayKey: string; // dailyPeriodKey() when the skill fired
  durationDays: number;
}

/** The Sever boss skill: no lifesteal for `durationDays` days — see activeSever. */
export interface SeverStatusEffect {
  type: 'sever';
  appliedDayKey: string; // dailyPeriodKey() when the skill fired
  durationDays: number;
}

/** The Sunder boss skill: armor and magic resist halved for `durationDays` days — see activeSunder. */
export interface SunderStatusEffect {
  type: 'sunder';
  appliedDayKey: string; // dailyPeriodKey() when the skill fired
  durationDays: number;
}

/** Temporary crit-chance bonus granted by the Crit boost event; expires after `durationDays` days. */
export interface CritBoostStatusEffect {
  type: 'critBoost';
  appliedDayKey: string; // dailyPeriodKey() when picked
  durationDays: number;
  bonus: number; // added to crit chance, e.g. 0.2 = +20 percentage points
}

/** Temporary healing bonus granted by the Healing boost event; multiplies healing by (1 + bonus) for `durationDays` days. */
export interface HealBoostStatusEffect {
  type: 'healBoost';
  appliedDayKey: string; // dailyPeriodKey() when picked
  durationDays: number;
  bonus: number; // e.g. 0.2 = +20% healing
}

/** Temporary EXP bonus bought as an EXP Potion; adds `bonus` to the EXP multiplier for `durationDays` days. */
export interface ExpBoostStatusEffect {
  type: 'expBoost';
  appliedDayKey: string; // dailyPeriodKey() when bought
  durationDays: number;
  bonus: number; // e.g. 0.25 = +25% EXP
}

export interface WoundsStatusEffect {
  type: 'wounds';
  appliedDayKey: string; // dailyPeriodKey() at the moment the Wounds boss skill fired — see bossSkills.ts
  durationDays: number; // 2 from the boss skill; older saves may hold 1 or 3 from the retired boss trait
  effectRate: number; // 0.5 from the boss skill (0.25 only on older saves) — multiplies healing while active, see combat.ts/healingMultiplier
}

export interface Boss {
  // The power index: every stat, gold and price is made from it.
  index: number;
  // The boss number shown to the player, when a death has set it apart from
  // `index` (see bossNumber). Absent whenever it equals `index`.
  shownIndex?: number;
  personality: Personality;
  maxHealth: number;
  health: number;
  physicalAttack: number;
  magicAttack: number;
  armor: number;
  magicResist: number;
  lifestealPct: number; // fraction (0-1) of damage dealt to the player healed back to the boss — see missHabit
  // Hidden per-run difficulty scaling (see rollRunDifficultyModifier) —
  // carried forward to every boss within the same run, never shown in the
  // UI. Optional so an existing save (no schema-version bump) still loads;
  // undefined is treated as "roll a fresh one" the next time a boss is
  // generated for this run (see generateBoss).
  difficultyModifier?: number;
  // Hidden: the chance (0-1) a hit on the player lands physical rather than
  // magic, rolled once at generation and never shown — see generateBoss.
  // Optional so an existing save still loads; undefined means a plain 50/50.
  physicalShare?: number;
  // Set once the player first damages this boss (First Blood reads it).
  playerHasHit?: boolean;
  // Which of its family's images this boss wears (BOSS_ART_COUNT in boss.ts),
  // rolled once at generation so a reload keeps it. Optional so an older save
  // still loads: see bossArt for the fallback.
  art?: number;
  // Set the first time this boss damages the player (a miss, a checked bad
  // habit, a missed quest, a landed Rend/Ravage/Doom) — not by Reflect. A new
  // boss starts without it. The Untouched challenge reads it.
  hurtPlayer?: true;
  // The Red Widow's Heart's poison (see signatures/venom.ts): the day a perfect day set it. It ticks until the boss dies or is replaced, even with the Heart off.
  fangPoison?: { sinceDayKey: string };
  // Damage past 0 health on the killing blow (Echoing Scythe carries it over).
  overkill?: number;
  // Hidden skills waiting at HP breakpoints, rolled once at generation from
  // boss 15 (see rollBossSkills in bossSkills.ts). Optional so an existing
  // save still loads; undefined means no skills.
  skills?: BossSkillSlot[];
  // The day key Bloodlust fired on (see bloodlustActive); undefined = never.
  bloodlustDayKey?: string;
  // The day key Reflect fired on (see reflectActive); undefined = never. Older
  // saves may still carry the retired permanent `reflectPct`, which is ignored.
  reflectDayKey?: string;
  // The day key Frenzy fired on (see frenzyActive); undefined = never. A boss
  // has no crit chance of its own: Frenzy is the only way it crits. Older saves
  // may still carry the retired random `critChance`, which is ignored.
  frenzyDayKey?: string;
  // The day key Undying fired on — it only holds that day (see undyingActive).
  undyingDayKey?: string;
  // The day key Doom lands on, set when it fires (see resolveDoom).
  doomDueDayKey?: string;
  // The Practice Dummy, a fresh save's first boss (see makePracticeDummy):
  // any check kills it, and the kill brings boss #1. Absent on every other boss.
  dummy?: true;
  // A dungeon's boss: which dungeon, and which of its six (0-5). Absent on a road boss.
  dungeon?: { id: DungeonId; slot: number };
}

// Rend is the 20% HP hit, Ravage the 40% one. Empower doubles one boss stat for
// good, Ascend all four; both only roll in a boss's last slot.
// Toll is a dungeon's signature skill (the Drowned Crypt): it never rolls on the road.
export type BossSkillId = 'wounds' | 'bloodlust' | 'reflect' | 'frenzy' | 'blind' | 'sever' | 'mend' | 'rend' | 'doom' | 'sunder' | 'undying' | 'ravage' | 'empower' | 'ascend' | 'toll' | 'venom';

/** A dungeon in the catalog (see dungeons.ts). */
export type DungeonId = 'crypt' | 'hollow';

/** The boss stats Empower and Ascend double. */
export type BossStat = 'physicalAttack' | 'magicAttack' | 'armor' | 'magicResist';

/** A boss's HP breakpoints, as a fraction of its max health. */
export type Breakpoint = 0.75 | 0.5 | 0.25;

/**
 * One hidden skill at a breakpoint. `spent` is set once a hit crosses it;
 * `fired` only on the slot that actually triggered (a hit crossing several
 * fires only the first, and nothing fires on a kill).
 */
export interface BossSkillSlot {
  at: Breakpoint;
  skill: BossSkillId;
  spent?: true;
  fired?: true;
  // Set with `fired` when Coin of Fate made the skill fail: it did nothing.
  failed?: true;
}

export interface Habit {
  id: string;
  name: string;
  period: Period;
  difficulty: Difficulty;
  damageType: DamageType;
  // Bad habits invert who resolves the reward vs. penalty: checking one off
  // (you did the bad thing) applies the penalty (damage to the player) that
  // a good habit only applies on a miss, while leaving one unchecked through
  // a full period (you avoided it) applies the reward (damage to the boss)
  // that a good habit only applies when checked off. See `useCombatActions`.
  isBad: boolean;
  streakCount: number;
  lastCompletedPeriodKey: string | null;
  lastCheckedPeriodKey: string | null;
  // Daily habits only: the weekdays it's due (Monday = 0 ... Sunday = 6, see
  // dayOfWeekIndex), sorted, 1-6 of them. Undefined means every day, so an
  // existing save still loads as plain dailies — see normalizeDays.
  days?: number[];
  // All optional so an existing save (no schema-version bump) still loads —
  // undefined is treated as "not yet assigned" everywhere these are read.
  isSpecial?: boolean; // permanent SPECIAL_MULTIPLIER bonus, assigned once at SPECIAL_LEVEL to a random daily good habit
  isUlt?: boolean; // permanent ULT_MULTIPLIER bonus, assigned once at ULT_LEVEL to a random weekly good habit
  isOverdrive?: boolean; // can be activated up to OVERDRIVE_MAX_EXTRA_USES extra times per period, each at reduced damage
  overdrivePeriodKey?: string | null; // period key overdriveUsesThisPeriod applies to — a stale key means 0 used
  overdriveUsesThisPeriod?: number;
  rank?: number; // 0-8, earned at rank progress lines and never lost (see rankForProgress); undefined reads as 0
  rankProgress?: number; // +1 a completion, cut by a miss, never below the rank's line; undefined reads as the streak (see rankProgressOf)
  createdDayKey?: string; // dailyPeriodKey of the day it was added; undefined (older saves) means it can be removed any time
  // Days a streak freeze covers for this skill (sorted day keys; a weekly's
  // frozen weeks as all seven of their days), bought ahead with gems (see
  // freeze.ts). The skill rests on them. Kept through death, like the skill.
  frozenDayKeys?: string[];
}

/** One of the six fixed task group slots; the player can rename each (see taskGroups.ts). */
export type TaskGroup = 'work' | 'home' | 'school' | 'health' | 'errands' | 'other';

export interface Quest {
  id: string;
  description: string; // free-text one-time task, player-authored
  difficulty: Difficulty;
  dueDateKey?: string; // YYYY-MM-DD — same format as dailyPeriodKey; missing = no deadline (never misses, pays half EXP)
  overdue?: boolean; // the due date passed and the miss landed; the quest stays, and pays half EXP if still finished
  doneDayKey?: string; // dailyPeriodKey of the day it was checked off; it stays checked until the day turns, then is removed
  createdDayKey?: string; // dailyPeriodKey of the day it was added; Fresh quests and Quest run read it (undefined on older saves)
  group?: TaskGroup; // the group slot it was filed under, never its name, so a rename keeps it in place; missing = no group
}

/** Regular-quest completions in one calendar week — see questSlotExp in quests.ts. */
export interface QuestWeek {
  weekKey: string; // weeklyPeriodKey() of the week `completed` counts
  completed: number;
}

