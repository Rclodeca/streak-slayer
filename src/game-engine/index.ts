// Public API of the game engine. Consumers (Pinia stores, composables, UI)
// should import everything from this barrel rather than reaching into
// individual game-engine modules directly.

export type {
  Boss,
  BossSkillId,
  BossStat,
  BossSkillSlot,
  Breakpoint,
  Character,
  DamageType,
  DungeonId,
  TonicId,
  WeeklyStock,
  WeeklyWare,
  Difficulty,
  Habit,
  Period,
  HybridPersonality,
  Personality,
  Quest,
  QuestWeek,
  TaskGroup,
  StatusEffect,
  CritBoostStatusEffect,
  HealBoostStatusEffect,
  WoundsStatusEffect,
  BlindStatusEffect,
  SeverStatusEffect,
  SunderStatusEffect,
} from './types';

export {
  applyBossAttackEase,
  applyDamagePoolRebalance,
  applyExpCurve,
  applyHealBaseCut,
  applyHealBoost,
  applyHealingRebalance,
  applyHealthGrowthBump,
  applyRankRebalance,
  createCharacter,
  DEFAULT_HERO_NAME,
  discardUnequippedItems,
  discardUnknownItems,
  HERO_CLASSES,
  STARTER_ITEMS,
  heroClassFor,
  MAX_HERO_NAME_LENGTH,
  migrateCharacter,
  migrateLevelEvents,
  nameCharacter,
  randomizeStat,
} from './character';
export type { HeroClass } from './character';

export {
  addExpAndResolveLevelUps,
  clampHealthToMax,
  activeCritBoost,
  activeHealBoost,
  activeExpBoost,
  applyCritBoostEffect,
  applyExpBoost,
  applyHealBoostEffect,
  critChanceBeforeBlind,
  effectiveCritChance,
  effectiveStat,
  expToNextLevel,
  itemStatMultiplier,
  skillCompletionExp,
  statAtLevel,
} from './leveling';

export type { HabitEdits } from './habits';
export {
  applyHabitEdits,
  checkPaysExp,
  checksOn,
  createHabit,
  crowdingFactor,
  dailyCheckFactor,
  difficultyFactor,
  healingAllowed,
  healingRequired,
  preferredRequired,
  isDueOn,
  isFrozenOn,
  migrateHabitDamageType,
  nextDueDay,
  normalizeDays,
  removalLocked,
  rerollAllDamageTypes,
  rerollDamageType,
  resetLevelRewards,
  setupEditable,
  skillBaseDamage,
} from './habits';

export {
  completeHabitStreak,
  migrateHabitRank,
  nextRankMilestone,
  rankBonus,
  rankForProgress,
  rankLine,
  rankMultiplier,
  rankProgressOf,
  resetHabitStreak,
  streakBonus,
} from './streaks';

export type { BossFamily } from './boss';
export {
  applyResist,
  bossAttackAnchorHealth,
  bossExpReward,
  BOSS_ART_COUNT,
  bossArt,
  bossBaseHealth,
  bossFamily,
  bossName,
  bossNumber,
  bossHealthGrowthRate,
  damageReductionPct,
  easeBossAttack,
  expectedLevelForBossIndex,
  generateBoss,
  makePracticeDummy,
  withBossNumber,
  rescaleBoss,
  PERSONALITY_NAME,
  PRACTICE_DUMMY_HEALTH,
  rescaleBossToHealthBands,
  resistPctForIndex,
  rollRunDifficultyModifier,
} from './boss';

export { assignSpecialIfEligible, assignUltIfEligible, grantLevelRewards, grantOverdrive } from './levelRewards';

export type { CombatResult, HabitDamageBreakdown } from './combat';
export {
  activeWoundsEffect,
  bossMissDamage,
  chooseHero,
  completeHabit,
  DAMAGE_TYPE_STARTER_STAT,
  effectiveResistAfterPen,
  expectedMediumDailyDamage,
  habitDamageBreakdown,
  healingMultiplier,
  levelRewardMultiplier,
  missHabit,
  missQuest,
  overdriveDamagePreview,
  overdriveHabit,
  overdriveUsesRemaining,
  deathToll,
  markFallItem,
  reviveForGems,
  reviveState,
  resolveBossDefeatIfDead,
  resolvePlayerDeathIfDead,
  applyDeathSetback,
  weeklyBonusMultiplier,
} from './combat';

export {
  applyDailyRegen,
  bumpCritStreak,
  bumpSpellweave,
  critMultiplierFor,
  effectDamageMultiplier,
  hasItemEffect,
  isForcedCrit,
  spellweaveStacks,
} from './itemEffects';

export type { TrialCard, TrialEntry, TrialEvent, TrialFloors, TrialMark, TrialRung, TrialRungState, TrialSetDef, TrialSetId } from './trials';
export {
  applyTrialEvent,
  claimableTrials,
  getTrialSet,
  markTrialClaimed,
  openRung,
  reachedRungCount,
  recordBadCheck,
  seedTrials,
  trialCard,
  trialCards,
  TRIAL_SETS,
  waitingRung,
} from './trials';
export { TRIAL_GEMS_TOTAL, TRIAL_GOLD_KILLS_TOTAL } from './constants/trials';
export { isPerfectDay } from './perfectDay';

export { characterGold } from './gold';

export type { Account } from './account';
export { addGems, applyExpCurveToAccount, claimPurse, createAccount, discardUnknownAccountItems, foundOf, loginBonusDue, payStartingGems, purseDay, purseDue, purseWeekOf, recordFound, recordLevel, spendGems } from './account';
export { renameTaskGroup, TASK_GROUP_DEFAULT_NAMES, TASK_GROUP_NAME_MAX, TASK_GROUPS, taskGroupName } from './taskGroups';
export type { PrestigeMark, PrestigeRankDef, PrestigeSpecial } from './prestige';
export {
  canAffordPrestige,
  canPrestige,
  deeperRootsCount,
  MAX_PRESTIGE,
  nextPrestigeRank,
  PRESTIGE_BONUS_PER_RANK,
  PRESTIGE_RANKS,
  prestigeBonusPercent,
  prestigeMark,
  prestigeOpensBetween,
  prestigeRank,
  withPrestige,
} from './prestige';
export type { SkinDef, SkinKind, SkinSlot } from './skins';
export { DEFAULT_SCENE_ART, MYTHIC_SKIN_IDS, SKIN_CATALOG, buySkin, heroArt, sceneArt, skinOffered, skinSlot, skinState, skinsFor, wearSkin, wornSkin } from './skins';
export { prestigeAccount, prestigeRun } from './prestigeRun';
export { addDungeonKeys, clearedDungeons, DUNGEON_RELIC_IDS, DUNGEONS, dungeonBossName, dungeonBought, dungeonDef, dungeonGold, dungeonKeys, dungeonSkills, enterDungeon, leaveDungeon, makeDungeonBoss, resolveDungeonDeath, resolveDungeonKill } from './dungeons';
export type { DungeonDef } from './dungeons';
export { clearMarksIfUnsourced, ensureMark, markFactors, markFor, markPool, markSource, tollActive } from './signatures/toll';
export { SIGNATURES, afterHeroHit, isSignatureSkill, clearSignatures, dealtFactor, dealtNotes, heroHitNotes, refreshSignatures, settleSignatures, signatureBossTiles, signatureById, signatureFired, signatureHeroTiles, takenFactor, takenNotes } from './signatures';
export type { SettleEvent, SettleInput, SettleResult, Signature, SignatureId, SignatureTile } from './signatures';
export { buyFreeze, freezeCost, pruneFrozenDays } from './freeze';
export { UNLOCK_LEVELS } from './constants/unlocks';
export type { UnlockId } from './constants/unlocks';
export { migrateShopGates, SHOP_GATES, shopGateOpen, shopGatePending, unlockShopGates } from './shopUnlocks';
export type { ShopGate } from './shopUnlocks';
export { bossGold, CATALOG_ALL, DEATH_SETBACK, DUNGEON_GEMS, FREEZE, GOLD_POUCHES, ITEM_PRICES, LOGIN_BONUS, PIN_CAP, PRESTIGE_GEMS, RESTOCK_CAP, RESTOCK_GEMS, RESTOCK_GOLD, REVIVE_GEMS, SKIN_PRICES, STARTING_GEMS, STARTING_GOLD, WEEKLY_STOCK, catalogPrice, dealPrice, pouchGold, purseSet, sellPrice, servicePrice, slotPrice, prestigeGold, talentRankGold, tonicPrice, trialGold } from './constants/economy';
export type { PouchSize, StockBand, StockCount, StockRules } from './constants/economy';

export { buyCatalog, buyWeekly, canPinMore, catalogEntries, catalogState, drawStock, pinWare, restockState, restockWeek, sellItem, stockBand, stockWeek, weekDaysLeft, weeklyPrice, weeklyState } from './shop';
export { TONIC_DEFS, buyTonic, potionWindowKey, tonicEffect, tonicState } from './supplies';
export { buyPouch, pouchState } from './vault';
export {
  SERVICE_DEFS,
  SERVICE_GATE,
  buyEnchant,
  buyOverdrive,
  buyReroll,
  buySlot,
  enchantTargets,
  overdriveTargets,
  rerollTargets,
  serviceState,
  upgradesBoughtOf,
} from './services';
export type { LadderUpgradeId, ServiceId } from './services';

export type { TalentDef, TalentEffectId, TalentId, TalentShoot } from './talents';
export {
  bossKillHealPct,
  buyTalent,
  canBuyTalent,
  dodgeChancePct,
  healsCanCrit,
  isTalentUnlocked,
  lastStandFactor,
  levelUpHealBonusPct,
  milestoneExpMultiplier,
  questExpMultiplier,
  talentBonusFlat,
  talentBonusPercent,
  talentCritBonus,
  talentEffectValue,
  TALENT_DEFS,
  talentPointsOf,
  talentRanksInShoot,
  talentMaxRank,
  talentRank,
  talentsOpen,
  TALENT_SHOOTS,
  talentUnlockPending,
  TALENTS_UNLOCK_LEVEL,
  unlockTalents,
  weeklyMightMultiplier,
} from './talents';

export { formatCompact, formatDayKey } from './format';

export type { BoostableStat, DropRarity, ItemBonus, ItemDef, ItemEffectId, ItemRarity } from './items';
export {
  availableRelics,
  describeItemBonus,
  describeItemBonusParts,
  doublableItems,
  itemDoubleFactor,
  ITEM_CATALOG,
  itemBonusPercent,
  itemFlatBonus,
  MAX_EQUIP_SLOTS,
  maxEquipSlots,
  slotUpgradesOf,
  recordRelicEarned,
  rollItemDrops,
  itemDropCountOdds,
  rollScavengerDrop,
} from './items';

export {
  createQuest,
  cumulativeSlotWeight,
  migrateQuest,
  migrateQuestUnlock,
  questRewardExp,
  questOverdueExp,
  questNoDeadlineExp,
  questsOpen,
  questSlotExp,
  questUnlockPending,
  questWeekFor,
  questWeeklyTargetExp,
  QUESTS_UNLOCK_LEVEL,
  recordQuestCompletion,
  unlockQuests,
} from './quests';

export type { Rng } from './rng';
export { createRng, pickRandom, pickWeighted, shuffle } from './rng';

export { addDaysToDayKey, dailyPeriodKey, dateOfDayKey, windowStartKey, dayOfWeekIndex, daysBetweenDayKeys, msUntilRollover, periodKeyFor, weekDayKeys, weekKeyOfDayKey, weekStartOf, weeklyPeriodKey } from './time';

export {
  activeBlind,
  activeSever,
  activeSunder,
  bloodlustActive,
  bloodlustDaysLeft,
  bossSkillEffectText,
  bossSkillMarks,
  doomDaysLeft,
  doomPct,
  frenzyActive,
  frenzyDaysLeft,
  hpHitDamage,
  reflectActive,
  reflectDaysLeft,
  resolveBreakpoints,
  resolveDoom,
  rollBossSkills,
  spendPassedBreakpoints,
  undyingActive,
} from './bossSkills';
export type { FiredBossSkill } from './bossSkills';
