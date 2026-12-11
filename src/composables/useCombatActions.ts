// Composable exposing user-triggered combat actions: checking off a habit,
// marking one missed (used directly and by `useDailyRollover`), adding new
// habits, and restarting after death.
//
// Orchestration rule: `completeHabit`/`missHabit`/`resolveBossDefeatIfDead`/
// `resolvePlayerDeathIfDead` each touch up to three stores' worth of state
// from a single call. To guarantee every game-engine combat function runs
// exactly once per user action, this composable calls the RAW game-engine
// functions (imported directly from `../game-engine`, never a store's own
// domain-specific wrapper action) and writes each single result back into
// all affected stores via their plain setters (`setCharacter`, `setBoss`,
// `updateHabit`, `setHabits`). This keeps all three stores consistent with
// one authoritative result instead of re-deriving state per store.
//
// Death is a two-step handoff to the UI rather than an automatic reset:
// `checkMissedHabit` only detects currentHealth <= 0 and flags it via
// `useDeathScreen().triggerDeath()`; the actual character/boss/habit reset
// happens in `restart()`, called once the player dismisses the death popup.
//
// Bad habits invert which trigger resolves which outcome (see `Habit.isBad`
// in types.ts): checking one off resolves the *penalty* (`missHabit` —
// damage to the player) instead of the reward, and `checkAvoidedHabit`
// (called by `useMissedSkillsGate` when a rollover finds one un-checked, i.e.
// avoided) resolves the *reward* (`completeHabit` — damage to the boss)
// instead of the penalty. `applyReward`/`applyPenalty` below are the shared
// engine-invoking cores; the four public functions just wire each trigger to
// the right one and decide whether to stamp `lastCompletedPeriodKey` (only
// on a live tap, never on a rollover resolution).

import { ref } from 'vue';
import {
  addExpAndResolveLevelUps,
  applyHabitEdits,
  bossArt,
  bossNumber,
  canAffordPrestige,
  characterGold,
  checkPaysExp,
  checksOn,
  applyTrialEvent,
  chooseHero,
  claimableTrials,
  completeHabit,
  createRng,
  addDaysToDayKey,
  dailyPeriodKey,
  deathToll,
  afterHeroHit,
  dealtFactor,
  dealtNotes,
  heroHitNotes,
  dungeonBossName,
  refreshSignatures,
  takenFactor,
  takenNotes,
  enterDungeon as enterDungeonRun,
  leaveDungeon as leaveDungeonRun,
  resolveDungeonDeath,
  resolveDungeonKill,
  DEFAULT_HERO_NAME,
  effectiveCritChance,
  effectiveStat,
  describeItemBonus,
  grantLevelRewards,
  getTrialSet,
  markFallItem,
  markTrialClaimed,
  HERO_CLASSES,
  heroClassFor,
  dungeonDef,
  ITEM_CATALOG,
  isDueOn,
  itemDoubleFactor,
  missHabit,
  missQuest,
  overdriveHabit,
  overdriveUsesRemaining,
  periodKeyFor,
  PERSONALITY_NAME,
  pickRandom,
  prestigeRank,
  prestigeRun,
  questNoDeadlineExp,
  questOverdueExp,
  questRewardExp,
  questWeekFor,
  recordBadCheck,
  reachedRungCount,
  recordQuestCompletion,
  resolveBossDefeatIfDead,
  resolveDoom,
  settleSignatures,
  isPerfectDay,
  dateOfDayKey,
  reviveForGems,
  skillCompletionExp,
  trialGold,
  unlockQuests,
  weeklyPeriodKey,
} from '../game-engine';
import type { Boss, BossSkillId, Character, Difficulty, DungeonId, FiredBossSkill, Habit, HabitEdits, HeroClass, ItemDef, Period, Quest, TaskGroup, TrialEvent, TrialRung, TrialSetId } from '../game-engine';
import { TUNING } from '../game-engine/constants/tuning';
import { useAccountStore } from '../store/accountStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useBossStore } from '../store/bossStore';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
import { useHabitStore } from '../store/habitStore';
import { useHighScoreStore } from '../store/highScoreStore';
import type { HighScoreRunInput } from '../store/highScoreStore';
import { useQuestStore } from '../store/questStore';
import { useTabStore } from '../store/tabStore';
import { useCelebration } from './useCelebration';
import { useLevelUp } from './useLevelUp';
import { gain } from './useMoneyFlight';
import { useDeathScreen } from './useDeathScreen';
import { useRetiredHero } from './useRetiredHero';
import { useHoodedFigure } from './useHoodedFigure';
import { useBossSkillCard } from './useBossSkillCard';
import { playHit } from './useHitFeed';
import { useItemDropQueue } from './useItemDropQueue';
import { useShop } from './useShop';
import { useSkins } from './useSkins';
import { useToast } from './useToast';
import { useUndoCheck } from './useUndoCheck';

/** What a reward resolved to: any boss-kill drops, and the name of the boss that dropped them. */
/** A pick on the new-hero screen: one of the heroes, or Fate for a random one. */
export type HeroPick = HeroClass | 'fate';

export interface RewardResult {
  itemsDropped: ItemDef[];
  droppedBy?: string;
}

// Shared across calls made through this composable. This is app runtime
// code (not `game-engine/`), so an unseeded Math.random()-backed Rng is
// acceptable here.
const rng = createRng();
// After a killing hit lands, the death screen waits this long for the hero's bar to empty.
const FALL_BEAT_MS = 500;
// After a killing hit lands, the kill's gold waits this long to fly out of the boss: the struck beat (useCelebration) and a little of the fall.
const KILL_GOLD_DELAY_MS = 750;
// The dungeon whose last boss just fell, while its clear screen is up (see
// returnFromClear): with where the run started and what was beaten before it,
// so the screen can show what each boss paid once the run itself is gone, and
// what the clear won, shown at Return: the arena skin on its reveal screen,
// then the relic on its own (then Make room, if no slot is open).
export interface ClearedRun {
  id: DungeonId;
  start: number;
  beatenBefore: number[];
  skinId?: string;
  relicId?: string;
}
const pendingClear = ref<ClearedRun | null>(null);

// The quests as the day turned, before the rollover cleared the finished ones: the
// trials look back at the ended day with them (see settleDay). Module scope, since the
// rollover notes them and a popup's OK settles from another caller.
let turnQuests: { todayKey: string; quests: Quest[] } | undefined;

export function useCombatActions() {
  const characterStore = useCharacterStore();
  const accountStore = useAccountStore();
  const bossStore = useBossStore();
  const habitStore = useHabitStore();
  const activityLogStore = useActivityLogStore();
  const questStore = useQuestStore();
  const debugClockStore = useDebugClockStore();
  const highScoreStore = useHighScoreStore();
  const { triggerDeath, dismiss: dismissDeathScreen } = useDeathScreen();
  const { recordRetired, clearRetired } = useRetiredHero();
  const { startScene } = useHoodedFigure();
  const toast = useToast();
  const { clear: clearItemDrops } = useItemDropQueue();
  const { celebrateBossKill, celebrateLevelUp, clear: clearCelebration } = useCelebration();
  const { record: recordLevelUp, noteReward, dismiss: clearLevelUp } = useLevelUp();
  const { showBossSkill, clear: clearBossSkills } = useBossSkillCard();
  const undoCheck = useUndoCheck();

  /**
   * Writes a `level-up` log entry, queues the hero panel's level-up beat and
   * records the level-up popup's news if `after` is at a higher level than
   * `before` — a no-op otherwise. Stat
   * deltas are derived (rather than carried on the level-up result itself)
   * since `addExpAndResolveLevelUps` only returns the count of levels gained,
   * not the resulting stat values.
   */
  function logLevelUpIfAny(before: Character, after: Character): void {
    if (after.level <= before.level) return;
    celebrateLevelUp(before.level);
    // Isolates the level-up heal (TUNING.LEVEL_UP_HEAL_PCT + lifesteal%,
    // see addExpAndResolveLevelUps): nothing else changes currentHealth
    // between these two specific snapshots.
    const healthRestored = after.currentHealth - before.currentHealth;
    recordLevelUp(before.level, after.level, healthRestored);
    activityLogStore.addEntry({
      kind: 'level-up',
      newLevel: after.level,
      healthRestored,
      statDeltas: {
        physicalDamage: effectiveStat(after, 'physicalDamage') - effectiveStat(before, 'physicalDamage'),
        magicDamage: effectiveStat(after, 'magicDamage') - effectiveStat(before, 'magicDamage'),
        healing: effectiveStat(after, 'healing') - effectiveStat(before, 'healing'),
        health: effectiveStat(after, 'health') - effectiveStat(before, 'health'),
        trueDamage: effectiveStat(after, 'trueDamage') - effectiveStat(before, 'trueDamage'),
      },
    });
  }

  /** Logs a boss skill a blow made fire; a landed Wounds keeps its familiar entry. */
  function logBossSkill(fired: FiredBossSkill): void {
    if (fired.skill === 'wounds' && fired.outcome === 'landed') {
      activityLogStore.addEntry({ kind: 'wounds-applied', durationDays: TUNING.BOSS_SKILLS.DURATION_DAYS, effectRate: TUNING.BOSS_SKILLS.WOUNDS_EFFECT_RATE });
      return;
    }
    activityLogStore.addEntry({ kind: 'boss-skill', skill: fired.skill, outcome: fired.outcome, ...(fired.amount !== undefined && { amount: fired.amount }), ...(fired.pct !== undefined && { pct: fired.pct }), ...(fired.stat !== undefined && { stat: fired.stat }) });
  }

  /**
   * Hands out the Special and Ult the hero's level has earned and no skill
   * holds yet (a level-up, or a new skill that gives one a home), and logs them.
   */
  function handOutLevelRewards(): void {
    const { habits, special, ult } = grantLevelRewards(habitStore.habits, characterStore.character.level, rng);
    if (habits === habitStore.habits) return;
    habitStore.setHabits(habits);
    if (special) {
      activityLogStore.addEntry({ kind: 'special-assigned', habitName: special.name });
      noteReward('special', special.name);
    }
    if (ult) {
      activityLogStore.addEntry({ kind: 'ult-assigned', habitName: ult.name });
      noteReward('ult', ult.name);
    }
  }

  /**
   * Pays one trial rung: its gems and its gold (boss kills at the current boss
   * and prestige, read now). No EXP.
   */
  function payTrialRung(setId: TrialSetId, rung: TrialRung): void {
    accountStore.addGems(rung.gems);
    const gold = trialGold(rung.goldKills ?? 0, bossStore.boss.index);
    if (gold > 0) characterStore.setCharacter({ ...characterStore.character, gold: characterGold(characterStore.character) + gold });
    // Both fly out of the Claim key just tapped (useMoneyFlight).
    void gain('gems', rung.gems);
    void gain('gold', gold);

    const name = `${getTrialSet(setId).name}: ${rung.deed}`;
    activityLogStore.addEntry({ kind: 'challenge-completed', name, gems: rung.gems, ...(gold > 0 && { gold }) });
  }

  /**
   * Feeds one happening to the character's trial sets; a reached rung waits
   * to be claimed (claimTrial). A no-op for a character with no trials.
   * Reads the character fresh, so call it between steps that already wrote
   * theirs back.
   */
  function reportTrial(event: TrialEvent, todayKey: string = dailyPeriodKey(debugClockStore.now())): void {
    const next = applyTrialEvent(characterStore.character, event, todayKey);
    if (next !== characterStore.character) characterStore.setCharacter(next);
  }

  /** The player's claim on a trial set: pays its waiting rung, once. A no-op when none waits. */
  function claimTrial(id: TrialSetId): void {
    if (!claimableTrials(characterStore.character).some((e) => e.id === id)) return;
    const { character, rung } = markTrialClaimed(characterStore.character, id);
    if (!rung) return;
    characterStore.setCharacter(character);
    payTrialRung(id, rung);
  }

  /**
   * Shared reward core: resolves the combat outcome (boss damage or player
   * healing) exactly once via `completeHabit` (or `overdriveHabit` for an
   * Overdrive activation), writes the result back into all three stores,
   * grants any streak-milestone EXP, then checks for — and applies — a boss
   * defeat. Used for a good habit's checkbox tap, a bad habit's
   * rollover-detected avoidance, and an Overdrive activation.
   * `stampPeriodKey`, when given, also marks the habit completed for that
   * period — only correct for a live tap; a rollover resolution or an
   * Overdrive activation (already completed) leaves it untouched.
   *
   * Never checks for player death: this path never damages the player, so
   * it cannot kill them.
   */
  function applyReward(
    habitId: string,
    stampPeriodKey?: string,
    options: { isOverdriveUse?: boolean; markDayKey?: string } = {},
  ): RewardResult {
    const habit = habitStore.habits.find((h) => h.id === habitId);
    if (!habit) return { itemsDropped: [] };

    const healthBefore = characterStore.character.currentHealth;
    const bossBefore = bossStore.boss;
    const currentPeriodKey = periodKeyFor(habit.period, debugClockStore.now());
    // Always the daily key (never the habit's own period key) — Wounds
    // duration always runs in days, even for a weekly habit. See
    // healingMultiplier/activeWoundsEffect in game-engine/combat.ts.
    const currentDayKey = dailyPeriodKey(debugClockStore.now());
    // The Toll mark of the day this blow belongs to (a recap's is yesterday's); an Overdrive use is never marked.
    const markFactor = options.isOverdriveUse ? 1 : dealtFactor(characterStore.character, bossBefore, habit.id, options.markDayKey ?? currentDayKey);
    const dealtDayKey = options.markDayKey ?? currentDayKey;
    const result = options.isOverdriveUse
      ? overdriveHabit(characterStore.character, habit, habitStore.habits, bossStore.boss, currentDayKey, currentPeriodKey, rng)
      : completeHabit(characterStore.character, habit, habitStore.habits, bossStore.boss, currentDayKey, rng, { markFactor });

    const updatedHabit: Habit = stampPeriodKey
      ? { ...result.updatedHabit, lastCompletedPeriodKey: stampPeriodKey, lastCheckedPeriodKey: stampPeriodKey }
      : result.updatedHabit;

    // Running skills that changed this blow, for the log: the engine's (Blind, Sever, Wounds, Undying) and the signatures' (Toll's double).
    const notes = [...(result.skillNotes ?? []), ...(options.isOverdriveUse ? [] : dealtNotes(characterStore.character, bossBefore, habit.id, dealtDayKey))];
    const noted = notes.length > 0 ? { notes } : {};

    characterStore.setCharacter(result.character);
    bossStore.setBoss(result.boss);
    habitStore.updateHabit(updatedHabit);

    // A Rend/Ravage the blow knocked loose plays as its own hurt after it,
    // so the blow's own hero HP change (lifesteal, reflect) leaves it out.
    const bossSkill = result.bossSkill;
    const skillHit =
      bossSkill?.outcome === 'landed' && (bossSkill.skill === 'rend' || bossSkill.skill === 'ravage') ? (bossSkill.amount ?? 0) : 0;

    // The blow, sent to the stage; a kill's fall waits until it lands.
    const healthAfter = result.character.currentHealth + skillHit;
    const bossHpChange = result.boss.health - bossBefore.health;
    let landsInMs = 0;
    if (habit.damageType === 'healing') {
      landsInMs = playHit({ kind: 'heal', amount: healthAfter - healthBefore, hp: healthAfter - healthBefore });
      if (result.damageDealt) {
        landsInMs = playHit({
          kind: 'strike', by: 'hero', type: 'trueDamage', amount: result.damageDealt, crit: false, hp: bossHpChange, bossIndex: bossBefore.index,
        });
      }
    } else if (result.damageDealt !== undefined) {
      // Shown reflect first, then lifesteal, together making the one change the engine made.
      const reflectHp = result.reflectedDamage ? Math.max(0, healthBefore - result.reflectedDamage) - healthBefore : 0;
      landsInMs = playHit({
        kind: 'strike',
        by: 'hero',
        type: habit.damageType,
        amount: result.damageDealt,
        crit: result.wasCrit ?? false,
        hp: bossHpChange,
        bossIndex: bossBefore.index,
        ...(result.reflectedDamage ? { reflect: { amount: result.reflectedDamage, hp: reflectHp } } : {}),
        ...(result.lifestealHealed || result.critHealed
          ? { lifesteal: { amount: (result.lifestealHealed ?? 0) + (result.critHealed ?? 0), hp: healthAfter - healthBefore - reflectHp } }
          : {}),
      });
    }
    if (skillHit > 0) landsInMs = playHit({ kind: 'hurt', amount: skillHit, hp: -skillHit });
    if (bossSkill) showBossSkill(bossSkill, landsInMs);

    if (habit.damageType === 'healing') {
      // Censer of Wrath: the heal also hit the boss (as true damage).
      if (result.damageDealt) {
        activityLogStore.addEntry({ kind: 'skill-damage', habitName: habit.name, amount: result.damageDealt, isTrueDamage: true });
      }
      if (bossSkill) logBossSkill(bossSkill);
      activityLogStore.addEntry({
        kind: 'heal',
        habitName: habit.name,
        amount: healthAfter - healthBefore,
        milestoneExp: result.milestoneExp,
        ...(result.healCrit && { crit: true }),
        ...noted,
      });
    } else if (result.damageDealt !== undefined) {
      // Boss skill pushed first so the "skill used" entry — the headline of
      // this action — lands on top (newest).
      if (bossSkill) logBossSkill(bossSkill);
      activityLogStore.addEntry({
        kind: 'skill-damage',
        habitName: habit.name,
        amount: result.damageDealt,
        isTrueDamage: habit.damageType === 'trueDamage',
        milestoneExp: result.milestoneExp,
        ...(result.wasCrit && { crit: true }),
        ...(result.lifestealHealed && { lifesteal: result.lifestealHealed }),
        ...(result.critHealed && { critHeal: result.critHealed }),
        ...(result.reflectedDamage && { reflected: result.reflectedDamage }),
        ...noted,
      });
    }
    if ((result.updatedHabit.rank ?? 0) > (habit.rank ?? 0)) {
      activityLogStore.addEntry({ kind: 'rank-up', habitName: habit.name, rank: result.updatedHabit.rank ?? 0 });
    }

    // Trials that watch this blow. A live tap of a good habit is the only
    // one that counts as a check (a rollover resolution or an Overdrive use
    // is not); the rest read what the engine rolled.
    const rankedUp = (result.updatedHabit.rank ?? 0) > (habit.rank ?? 0);
    if (result.wasCrit) reportTrial({ type: 'crit-landed' });
    if (rankedUp) reportTrial({ type: 'rank-up' });
    if (stampPeriodKey && !habit.isBad) reportTrial({ type: 'habit-checked', habit, hour: debugClockStore.now().getHours() });

    // Overdrive uses pay no skill EXP (and no milestone, see completeHabit), nor do uses past the daily ceiling.
    const skillExp = options.isOverdriveUse || !checkPaysExp(checksOn(result.character, currentDayKey))
      ? 0
      : skillCompletionExp(characterStore.character.level, habit, habitStore.habits, debugClockStore.now());
    const expGained = result.milestoneExp + skillExp;
    if (expGained > 0) {
      const beforeLevelUp = characterStore.character;
      const { character } = addExpAndResolveLevelUps(beforeLevelUp, expGained, dailyPeriodKey(debugClockStore.now()));
      logLevelUpIfAny(beforeLevelUp, character);
      characterStore.setCharacter(character);
      handOutLevelRewards();
    }

    const beforeDefeat = characterStore.character;
    const slain = bossStore.boss;
    // A dungeon boss pays its dungeon's gold and first-time rewards (see resolveDungeonKill).
    const dungeonKill = beforeDefeat.dungeonRun && slain.dungeon
      ? resolveDungeonKill(beforeDefeat, slain, accountStore.account, rng, dailyPeriodKey(debugClockStore.now()))
      : undefined;
    const defeatResult = dungeonKill ?? resolveBossDefeatIfDead(characterStore.character, slain, rng, dailyPeriodKey(debugClockStore.now()));
    if (!defeatResult.defeated) {
      reportTrial({ type: 'state-changed', habits: habitStore.habits });
      refreshMark();
      return { itemsDropped: [] };
    }

    activityLogStore.addEntry({ kind: 'boss-defeated', bossIndex: bossNumber(slain), amount: defeatResult.expReward, gold: defeatResult.goldReward });
    if (defeatResult.itemHealed) activityLogStore.addEntry({ kind: 'item-heal', itemName: 'Soul Lantern', amount: defeatResult.itemHealed });
    if (defeatResult.talentHealed) activityLogStore.addEntry({ kind: 'item-heal', itemName: 'Second Wind', amount: defeatResult.talentHealed });
    // Queued before the level-up beat below so the panels swap to the slain
    // boss in the same render the store swaps to the next one.
    celebrateBossKill(slain, defeatResult.boss, landsInMs, !!dungeonKill?.cleared);
    logLevelUpIfAny(beforeDefeat, defeatResult.character);
    // The dungeon's account first: the character write below sets off account
    // tracking (found items, level gems), which must land on this account, not
    // be overwritten by it.
    if (dungeonKill) accountStore.setAccount(dungeonKill.account);
    characterStore.setCharacter(defeatResult.character);
    bossStore.setBoss(defeatResult.boss);
    // The kill's gold flies out of the boss as it falls (useMoneyFlight); the purse holds the old number till then.
    void gain('gold', characterGold(defeatResult.character) - characterGold(beforeDefeat), {
      from: () => document.querySelector('.fight-stage .boss-figure'),
      delayMs: landsInMs + KILL_GOLD_DELAY_MS,
    });
    if (dungeonKill) {
      const run = beforeDefeat.dungeonRun!;
      const relic = dungeonKill.cleared ? dungeonKill.bonusItems.find((item) => item.rarity === 'relic') : undefined;
      if (dungeonKill.cleared) pendingClear.value = { id: run.id, start: run.start, beatenBefore: run.beatenBefore ?? [], ...(dungeonKill.skinId && { skinId: dungeonKill.skinId }), ...(relic && { relicId: relic.id }) };
    }
    handOutLevelRewards();

    const found = [...defeatResult.itemsDropped, ...(dungeonKill?.bonusItems ?? [])];
    // A clear's relic waits for the clear screen's Return (returnFromClear).
    const itemsDropped = dungeonKill?.cleared ? found.filter((item) => item.rarity !== 'relic') : found;
    // The Practice Dummy is practice: it counts toward no kill trial.
    if (!slain.dummy) reportTrial({ type: 'boss-defeated', boss: slain, byTrueSkill: habit.damageType === 'trueDamage', byCrit: result.wasCrit ?? false });
    if (found.length > 0) reportTrial({ type: 'items-found', rarities: found.map((item) => item.rarity) });
    reportTrial({ type: 'state-changed', habits: habitStore.habits });
    refreshMark();

    // "Spoils of the …": a dungeon boss's name without its own "The".
    const droppedBy = dungeonBossName(slain)?.replace(/^The /, '') ?? PERSONALITY_NAME[slain.personality];
    return { itemsDropped, droppedBy };
  }

  /**
   * Keeps every signature's state in step (see signatures/): Toll's mark is
   * picked once a fired Toll or the worn Wraith's Knell marks, and a signature's
   * state goes once nothing sources it. Run after every blow, boss swap, gear
   * change and day turn.
   */
  function refreshMark(now: Date = debugClockStore.now()): void {
    const boss = bossStore.boss;
    const marked = refreshSignatures(characterStore.character, boss, habitStore.habits, now, rng);
    if (marked !== characterStore.character) characterStore.setCharacter(marked);
  }

  /**
   * Lands one boss attack on the player: writes the struck character and boss
   * back, plays the boss's strike (so the boss visibly hits the hero), logs
   * it, then checks for death. If the damage brought currentHealth to 0, the
   * death screen is flagged; the reset waits for `restart()`, or `revive()`
   * brings the hero back for gems. Shared by a missed habit and a missed quest.
   *
   * Returns whether the hero fell.
   */
  function landBossStrike(
    result: { character: Character; boss: Boss; wasCrit: boolean; attackType: 'physical' | 'magic'; bossLifestealHealed?: number; dodged?: true; skillNotes?: BossSkillId[] },
    healthBefore: number,
    bossBefore: Boss,
    name: string,
    logEntry: (hit: { amount: number; attackType: 'physical' | 'magic'; crit?: true; lifesteal?: number; notes?: readonly BossSkillId[] }) => Parameters<typeof activityLogStore.addEntry>[0],
    takenBy: BossSkillId[] = [],
  ): boolean {
    characterStore.setCharacter(result.character);
    bossStore.setBoss(result.boss);

    // Unbroken: nothing lands, so nothing plays on the stage; the log says so.
    if (result.dodged) {
      activityLogStore.addEntry({ kind: 'dodged', name });
      return false;
    }

    const dealt = healthBefore - result.character.currentHealth;
    const landsInMs = playHit({
      kind: 'strike',
      by: 'boss',
      type: result.attackType,
      amount: dealt,
      crit: result.wasCrit,
      hp: -dealt,
      bossIndex: bossBefore.index,
      ...(result.bossLifestealHealed ? { lifesteal: { amount: result.bossLifestealHealed, hp: result.bossLifestealHealed } } : {}),
    });

    // A hit the hero stood up to: a signature may take hold of them (Venom's poison), dated to the day it lands (a recap's too, so the morning's hit gets its night first).
    const hitDayKey = dailyPeriodKey(debugClockStore.now());
    const fell = Math.round(result.character.currentHealth) <= 0;
    const afterHit = fell ? result.character : afterHeroHit(result.character, result.boss, hitDayKey, dealt);
    const notes = [...(result.skillNotes ?? []), ...takenBy, ...(fell ? [] : heroHitNotes(result.character, result.boss, hitDayKey, dealt))];
    activityLogStore.addEntry(
      logEntry({
        amount: dealt,
        attackType: result.attackType,
        ...(result.wasCrit && { crit: true as const }),
        ...(result.bossLifestealHealed && { lifesteal: result.bossLifestealHealed }),
        ...(notes.length > 0 && { notes }),
      }),
    );

    // Rounded, not the raw float: the health bar already displays
    // Math.round(currentHealth), so a tiny positive remainder (e.g. 0.3)
    // would otherwise show as "0 HP" without actually triggering death.
    if (fell) {
      fall(landsInMs);
      return true;
    }
    if (afterHit !== result.character) characterStore.setCharacter(afterHit);
    return false;
  }

  /**
   * Shared penalty core: resolves boss-attack damage to the player exactly
   * once via `missHabit`, updates the habit store, and lands the strike (see
   * `landBossStrike`; a lifesteal boss heals off this same attack). Used for
   * both a good habit's rollover-detected miss and a bad habit's checkbox
   * tap. `stampPeriodKey` mirrors `applyReward`'s. `fromRecap` files the hit
   * under yesterday's hit count, so the morning's recap doesn't soften today's hits.
   *
   * Returns whether the hero fell.
   */
  function applyPenalty(habitId: string, stampPeriodKey?: string, fromRecap = false, markDayKey?: string): boolean {
    const habit = habitStore.habits.find((h) => h.id === habitId);
    if (!habit) return false;

    const healthBefore = characterStore.character.currentHealth;
    const bossBefore = bossStore.boss;
    const currentDayKey = dailyPeriodKey(debugClockStore.now());
    const hitCountDayKey = fromRecap ? addDaysToDayKey(currentDayKey, -1) : undefined;
    // Toll's 2x on the marked habit of the day this miss belongs to.
    const markFactor = takenFactor(characterStore.character, bossBefore, habit.id, markDayKey ?? hitCountDayKey ?? currentDayKey);
    const result = missHabit(characterStore.character, habit, bossBefore, currentDayKey, rng, hitCountDayKey, markFactor);

    const updatedHabit: Habit = stampPeriodKey
      ? { ...result.updatedHabit, lastCompletedPeriodKey: stampPeriodKey, lastCheckedPeriodKey: stampPeriodKey }
      : result.updatedHabit;

    habitStore.updateHabit(updatedHabit);
    const takenDayKey = markDayKey ?? hitCountDayKey ?? currentDayKey;
    return landBossStrike(result, healthBefore, bossBefore, habit.name, (hit) => ({ kind: 'hit', habitName: habit.name, ...hit }), takenNotes(characterStore.character, bossBefore, habit.id, takenDayKey));
  }

  /**
   * Checks off a habit. For a good habit this resolves the reward
   * (`applyReward`); for a bad habit it resolves the penalty
   * (`applyPenalty` — you just admitted doing the bad thing). Either way,
   * stamps the habit completed for the current period.
   *
   * Engine-level idempotency guard: this is the authoritative check that a
   * habit cannot be resolved twice in the same period (double streak
   * change, double damage, double milestone EXP), independent of any
   * UI-layer `:disabled` binding. Mirrors the `isCompletedThisPeriod`
   * predicate used in `HabitListItem.vue`. A set-day habit can't be
   * checked off on a rest day or a frozen day either (`isDueOn`).
   *
   * A plain blow is offered to the menu's Undo (see useUndoCheck); a
   * level-up, a boss kill, or a fall sets off too much to wind back, so it
   * takes away any earlier offer instead.
   */
  function checkOffHabit(habitId: string): RewardResult {
    const habit = habitStore.habits.find((h) => h.id === habitId);
    if (!habit) return { itemsDropped: [] };
    if (!isDueOn(habit, debugClockStore.now())) return { itemsDropped: [] };

    const currentPeriodKey = periodKeyFor(habit.period, debugClockStore.now());
    if (habit.lastCompletedPeriodKey === currentPeriodKey) return { itemsDropped: [] };

    const before = undoCheck.snapshot();
    let result: RewardResult = { itemsDropped: [] };
    let fell = false;
    if (habit.isBad) {
      fell = applyPenalty(habitId, currentPeriodKey);
      characterStore.setCharacter(recordBadCheck(characterStore.character, dailyPeriodKey(debugClockStore.now())));
    } else result = applyReward(habitId, currentPeriodKey);

    // A check that reaches a trial rung isn't offered to Undo.
    const plain =
      !fell &&
      characterStore.character.level === before.character.level &&
      bossStore.boss.index === before.boss.index &&
      reachedRungCount(characterStore.character) === reachedRungCount(before.character);
    if (plain) undoCheck.offer(before);
    else undoCheck.forget();
    return result;
  }

  /**
   * Resolves a good habit's rollover-detected miss (penalty) — called only
   * from `useMissedSkillsGate.acknowledge()` once the player has seen the
   * popup. Doesn't stamp `lastCompletedPeriodKey`: a rollover resolution
   * was never an active tap, so completion status for the period stays
   * untouched (`lastCheckedPeriodKey` is stamped separately by the gate).
   */
  function checkMissedHabit(habitId: string, dayKey?: string): void {
    applyPenalty(habitId, undefined, true, dayKey);
  }

  /**
   * Resolves a bad habit's rollover-detected avoidance (reward) — the bad-
   * habit counterpart to `checkMissedHabit`, called the same way from
   * `useMissedSkillsGate.acknowledge()`.
   */
  function checkAvoidedHabit(habitId: string, dayKey?: string): RewardResult {
    const result = applyReward(habitId, undefined, { markDayKey: dayKey ?? addDaysToDayKey(dailyPeriodKey(debugClockStore.now()), -1) });
    if (habitStore.habits.find((h) => h.id === habitId)?.isBad) reportTrial({ type: 'bad-resisted' });
    return result;
  }

  /**
   * Activates one of a habit's Overdrive extra uses (see `Habit.isOverdrive`)
   * at reduced damage. Good-habit-only, gated on the habit already being
   * checked off this period and having uses remaining — the authoritative
   * guard, independent of the UI button's `:disabled` binding, mirroring
   * `checkOffHabit`'s own period-key guard above. Refused on a rest day even
   * if the habit was checked off before today was taken out of its days.
   */
  function activateOverdrive(habitId: string): RewardResult {
    const habit = habitStore.habits.find((h) => h.id === habitId);
    if (!habit || habit.isBad || !habit.isOverdrive) return { itemsDropped: [] };
    if (!isDueOn(habit, debugClockStore.now())) return { itemsDropped: [] };

    const currentPeriodKey = periodKeyFor(habit.period, debugClockStore.now());
    if (habit.lastCompletedPeriodKey !== currentPeriodKey) return { itemsDropped: [] };
    if (overdriveUsesRemaining(habit, currentPeriodKey) <= 0) return { itemsDropped: [] };

    return applyReward(habitId, undefined, { isOverdriveUse: true });
  }

  /**
   * Thin wrapper around `habitStore.addHabit`, sharing this module's Rng.
   */
  function addHabit(name: string, period: Period, difficulty: Difficulty, isBad: boolean, days?: number[]): Habit {
    const created = habitStore.addHabit(name, period, difficulty, isBad, rng, days, heroClassFor(characterStore.character));
    // Stamped so the next rollover doesn't count the period before this
    // habit existed as a miss, and with its day so it can't be removed until
    // tomorrow (see removalLocked).
    const now = debugClockStore.now();
    const habit = { ...created, lastCheckedPeriodKey: periodKeyFor(period, now), createdDayKey: dailyPeriodKey(now) };
    habitStore.updateHabit(habit);
    reportTrial({ type: 'habit-added', habit });
    handOutLevelRewards();
    return habit;
  }

  /**
   * Saves the edit form on a habit (see applyHabitEdits). A new period can
   * free a Special or Ult, so the level rewards are handed out again.
   */
  function editHabit(habitId: string, edits: HabitEdits): void {
    const habit = habitStore.habits.find((h) => h.id === habitId);
    if (!habit) return;
    const edited = applyHabitEdits(habit, edits, debugClockStore.now());
    habitStore.updateHabit(edited);
    if (edited.period !== habit.period) handOutLevelRewards();
  }

  /** Adds a quest stamped with today's day, so Fresh quests and Quest run can tell when it was made. */
  function addQuest(description: string, difficulty: Difficulty, dueDateKey?: string, group?: TaskGroup): Quest {
    const quest = questStore.addQuest(description, difficulty, dueDateKey, dailyPeriodKey(debugClockStore.now()), group);
    reportTrial({ type: 'quest-added', questId: quest.id });
    return quest;
  }

  /**
   * Raises the death screen for a hero already fallen, as after a reload: the
   * screen's flag isn't saved, so a hero who died and closed the app before
   * rising would otherwise sit at 0 HP with no way to revive or rise.
   */
  function raiseDeathIfFallen(): void {
    if (Math.round(characterStore.character.currentHealth) <= 0) fall();
  }

  /**
   * The hero is down: the item the fall will take is picked now (markFallItem), so the
   * death screen can name it. `landsInMs` is how long the killing hit still has to
   * land on the stage; the screen shows after it, and a beat for the bar to empty.
   */
  function fall(landsInMs = 0): void {
    characterStore.setCharacter(markFallItem(characterStore.character, rng));
    triggerDeath(landsInMs > 0 ? landsInMs + FALL_BEAT_MS : 0);
  }

  /**
   * The death screen's revive: brings a fallen hero back at half health for
   * gems, on any fall (see reviveForGems), and closes the death screen.
   * False, with nothing spent, when it can't be bought.
   */
  function revive(): boolean {
    const result = reviveForGems(characterStore.character, accountStore.account.gems);
    if (!result || !accountStore.spendGems(result.gemsSpent)) return false;
    characterStore.setCharacter(result.character);
    dismissDeathScreen();
    toast.show({ icon: 'health', title: 'Revived', text: 'Half health', tone: 'var(--icon-health)' });
    activityLogStore.addEntry({ kind: 'revived', gems: result.gemsSpent });
    return true;
  }

  /** The run as the high-score list keeps it, read before anything resets it. */
  function snapshotRun(character: Character, boss: Boss, habits: Habit[]): HighScoreRunInput {
    return {
      bossIndex: bossNumber(boss),
      level: character.level,
      endedDayKey: dailyPeriodKey(debugClockStore.now()),
      stats: {
        physicalDamage: effectiveStat(character, 'physicalDamage'),
        magicDamage: effectiveStat(character, 'magicDamage'),
        healing: effectiveStat(character, 'healing'),
        health: effectiveStat(character, 'health'),
        trueDamage: effectiveStat(character, 'trueDamage'),
        critChance: effectiveCritChance(character),
      },
      habits: habits.map((h) => ({
        name: h.name,
        period: h.period,
        damageType: h.damageType,
        isBad: h.isBad,
        streakCount: h.streakCount,
        rank: h.rank ?? 0,
      })),
      items: character.ownedItemIds.flatMap((id) => {
        const item = ITEM_CATALOG.find((i) => i.id === id);
        if (!item) return [];
        const factor = itemDoubleFactor(character, id);
        return [
          {
            id: item.id,
            name: item.name,
            icon: item.icon,
            equipped: character.equippedItemIds.includes(id),
            stats: describeItemBonus(item, factor),
            enchanted: factor > 1,
          },
        ];
      }),
      heroName: character.name ?? DEFAULT_HERO_NAME,
      heroClass: heroClassFor(character),
      bossPersonality: boss.personality,
      bossArt: bossArt(boss),
      ...(character.deaths && { deaths: character.deaths }),
    };
  }

  /** Drops the beats still queued from the run that just turned (drops, celebrations, the level-up, boss skills). */
  function clearRunBeats(): void {
    clearItemDrops();
    clearCelebration();
    clearLevelUp();
    clearBossSkills();
  }

  /**
   * The death screen's "Rise again": takes the death setback (see
   * resolvePlayerDeathIfDead), logs what it took, and closes the death screen.
   * The run goes on with the same hero; no-op if somehow not dead.
   */
  function restart(): void {
    const toll = deathToll(characterStore.character);
    // A fall in a dungeon ends the run: the setback, then the waiting road boss as it was (see resolveDungeonDeath).
    const fallen = characterStore.character;
    const deathResult = fallen.dungeonRun && Math.round(fallen.currentHealth) <= 0
      ? { ...resolveDungeonDeath(fallen, rng), died: true }
      : characterStore.resolvePlayerDeathIfDead(bossStore.boss, rng);
    if (fallen.dungeonRun && deathResult.died) characterStore.setCharacter(deathResult.character);
    if (deathResult.died) {
      bossStore.setBoss(deathResult.boss);
      activityLogStore.addEntry({ kind: 'fell', levels: toll.levels, gold: toll.gold, ...(deathResult.lostItem && { itemName: deathResult.lostItem.name }) });
      // Beats from a boss kill on the fatal pass belong to before the fall. Its
      // drops are already owned, so they stay queued and show once the hero rises.
      clearCelebration();
      clearLevelUp();
      clearBossSkills();
      refreshMark();
    }
    dismissDeathScreen();
  }

  /**
   * Takes the next prestige rank (see prestigeRun): the run is recorded on the
   * high-score list, the account pays the rank's gems and special, and a new
   * hero starts at level 1 on the new-hero screen. False, with nothing
   * changed, unless the hero can prestige now (a second tap finds them on
   * the new-hero screen, so it does nothing).
   */
  function prestige(): boolean {
    const rank = prestigeRank(accountStore.account);
    const character = characterStore.character;
    if (!canAffordPrestige(character, rank)) return false;
    const result = prestigeRun(character, bossStore.boss, habitStore.habits, rank, rng);
    if (!result) return false;
    highScoreStore.recordRunEnd({ ...snapshotRun(character, bossStore.boss, habitStore.habits), prestige: rank + 1 });
    const gemsBefore = accountStore.account.gems;
    accountStore.prestige();
    // Quests survive, and an open Quests tab stays open (prestigeRun); quests
    // carried over open it too (and never show the level-2 "Quests unlocked" popup).
    characterStore.setCharacter(questStore.quests.length > 0 ? unlockQuests(result.character) : result.character);
    bossStore.setBoss(result.boss);
    habitStore.setHabits(result.habits);
    recordRetired({ name: character.name ?? DEFAULT_HERO_NAME, level: character.level });
    activityLogStore.addEntry({ kind: 'prestiged', rank: rank + 1, gems: accountStore.account.gems - gemsBefore });
    clearRunBeats();
    useTabStore().tab = 'skills';
    return true;
  }

  /**
   * Starts the run from the new-hero screen: a new run gets the picked hero
   * (Fate rolls one; see chooseHero), then the hero is named, which closes
   * that screen. The hooded figure then speaks: his opening to the very first
   * hero, a return line to any after a death (a past run on the board says so,
   * which a reload can't lose).
   */
  function beginRun(name: string, pick: HeroPick): void {
    const heroClass = pick === 'fate' ? pickRandom(HERO_CLASSES, rng) : pick;
    const chosen = chooseHero(characterStore.character, habitStore.habits, heroClass, rng);
    characterStore.setCharacter(chosen.character);
    habitStore.setHabits(chosen.habits);
    characterStore.setName(name);
    clearRetired();
    startScene(highScoreStore.topRuns.length > 0 ? 'back' : 'intro');
  }

  /**
   * Completes a quest — used both for an on-time checkbox tap (QuestSection)
   * and an "I actually did this" override from the missed-deadline gate (see
   * useQuestMissGate); the two cases resolve identically. A quest already
   * checked off is left alone (null).
   *
   * Regular: grants the weekly-curve EXP for the next slot (questRewardExp, at
   * the level held right now), bumps this calendar week's completion count,
   * and resolves any level-ups. An overdue quest (its miss already landed)
   * pays half the next slot's EXP instead and takes no slot. A quest with no
   * deadline pays half the next slot's EXP and still takes the slot.
   * Either way it logs a quest-completed entry and keeps the quest, checked
   * off for today (the rollover removes it). Returns what was paid out (null
   * for an unknown or already checked id) so the caller can celebrate it.
   */
  function completeQuest(questId: string): { amount: number } | null {
    const quest = questStore.quests.find((q) => q.id === questId);
    if (!quest || quest.doneDayKey) return null;
    const dayKey = dailyPeriodKey(debugClockStore.now());

    const weekKey = weeklyPeriodKey(debugClockStore.now());
    const beforeLevelUp = characterStore.character;
    const week = questWeekFor(beforeLevelUp.questWeek, weekKey);
    const amount = quest.overdue
      ? questOverdueExp(beforeLevelUp, quest.difficulty, week.completed)
      : !quest.dueDateKey
        ? questNoDeadlineExp(beforeLevelUp, quest.difficulty, week.completed)
        : questRewardExp(beforeLevelUp, quest.difficulty, week.completed);
    const { character } = addExpAndResolveLevelUps(beforeLevelUp, amount, dayKey);
    logLevelUpIfAny(beforeLevelUp, character);
    characterStore.setCharacter(quest.overdue ? character : { ...character, questWeek: recordQuestCompletion(beforeLevelUp.questWeek, weekKey) });
    handOutLevelRewards();

    activityLogStore.addEntry({ kind: 'quest-completed', description: quest.description, amount });
    questStore.markDone(questId, dayKey);
    if (!quest.overdue) reportTrial({ type: 'quest-completed', createdDayKey: quest.createdDayKey });
    return { amount };
  }

  /**
   * Resolves a quest's missed due date (not overridden): the boss hits the
   * character exactly as for a missed daily of the same difficulty
   * (`missQuest` + `landBossStrike`: armor, crit, lifesteal, the strike
   * animation and the death check), logs a
   * quest-failed entry, and flags the quest overdue — it stays in the list,
   * still finishable for half EXP. Called only from
   * useQuestMissGate.acknowledge() for a quest the player didn't flag as
   * "I actually did this".
   */
  function failQuest(questId: string): void {
    const quest = questStore.quests.find((q) => q.id === questId);
    if (!quest) return;

    const healthBefore = characterStore.character.currentHealth;
    const bossBefore = bossStore.boss;
    const currentDayKey = dailyPeriodKey(debugClockStore.now());
    const result = missQuest(characterStore.character, quest, bossBefore, currentDayKey, rng);

    questStore.markOverdue(questId);
    landBossStrike(result, healthBefore, bossBefore, quest.description, (hit) => ({ kind: 'quest-failed', description: quest.description, ...hit }));
  }

  /**
   * Lands the current boss's Doom if its day has come (see `resolveDoom`).
   * Called from the daily rollover, and from the missed-skills popup's OK
   * once the day's misses have resolved. Doom never kills, so there's no
   * death check.
   */
  function landDoom(currentDayKey: string = dailyPeriodKey(debugClockStore.now())): void {
    const result = resolveDoom(characterStore.character, bossStore.boss, currentDayKey);
    // A Doom due on a fallen hero is spent without a hit (see resolveDoom).
    if (result.amount === undefined) {
      if (result.boss !== bossStore.boss) bossStore.setBoss(result.boss);
      return;
    }
    characterStore.setCharacter(result.character);
    bossStore.setBoss(result.boss);
    playHit({ kind: 'hurt', amount: result.amount, hp: -result.amount });
    activityLogStore.addEntry({ kind: 'doom-landed', amount: result.amount });
  }

  /** Remembers the quest list as `todayKey` begins, for settleDay's trial report. Called by the rollover before it clears the done ones. */
  function noteDayTurn(todayKey: string, quests: Quest[]): void {
    turnQuests = { todayKey, quests: [...quests] };
  }

  /**
   * What runs once a day's misses have landed (the rollover when nothing is
   * queued, else the last popup's OK): Doom, the trials' report on the ended
   * day (a miss flipped to "I did this" counts), then every signature's settle
   * (Venom's and the Heart's ticks, a skill a tick crosses). The signatures settle
   * once per ended day, and not for a fallen hero. `todayKey` is the day that
   * just began; the ended day is the one before.
   */
  function settleDay(todayKey: string = dailyPeriodKey(debugClockStore.now())): void {
    landDoom(todayKey);
    const endedDayKey = addDaysToDayKey(todayKey, -1);
    const endedDate = dateOfDayKey(endedDayKey);
    const quests = turnQuests?.todayKey === todayKey ? turnQuests.quests : questStore.quests;
    reportTrial({ type: 'day-end', endedDate, habits: habitStore.habits, quests }, todayKey);

    // A clock that went back (the debug skip resets on reload; a device clock changed) leaves
    // the settle mark, and a poison dated by the old clock, ahead of today: pull them back to
    // today's timeline, or no day would settle until the clock caught up.
    let hero = characterStore.character;
    const pulledBack: Partial<Character> = {};
    if (hero.settledDayKey !== undefined && hero.settledDayKey >= todayKey) pulledBack.settledDayKey = addDaysToDayKey(endedDayKey, -1);
    if (hero.poison && hero.poison.sinceDayKey > todayKey) pulledBack.poison = { sinceDayKey: todayKey };
    if (Object.keys(pulledBack).length > 0) {
      hero = { ...hero, ...pulledBack };
      characterStore.setCharacter(hero);
    }
    const settled = hero.settledDayKey;
    // Not for one still being chosen or the Practice Dummy's tutorial. A fallen hero settles nothing,
    // but the day is marked settled all the same: revived later, it must not tick for a day it missed.
    if (!hero.heroPending && !bossStore.boss.dummy && (settled === undefined || settled < endedDayKey)) {
      if (Math.round(hero.currentHealth) <= 0) {
        characterStore.setCharacter({ ...hero, settledDayKey: endedDayKey });
        refreshMark();
        return;
      }
      const boss = bossStore.boss;
      const perfect = isPerfectDay(habitStore.habits, hero, endedDate);
      const out = settleSignatures({ character: hero, boss, habits: habitStore.habits, endedDayKey, perfect, rng });
      characterStore.setCharacter({ ...out.character, settledDayKey: endedDayKey });
      if (out.boss !== boss) bossStore.setBoss(out.boss);
      let landsInMs = 0;
      for (const event of out.events) {
        if (event.who === 'hero') landsInMs = playHit({ kind: 'hurt', amount: event.amount, hp: -event.amount });
        activityLogStore.addEntry({ kind: 'poison-tick', who: event.who, amount: event.amount });
      }
      if (out.fired) {
        logBossSkill(out.fired);
        showBossSkill(out.fired, landsInMs);
      }
    }
    refreshMark();
  }

  /**
   * Goes into a dungeon (see enterDungeon in dungeons.ts): buys it first when
   * it isn't bought, parks the road boss and brings boss I. False, with
   * nothing changed, on the new-hero screen, against the Practice Dummy,
   * mid-run or when the gems are short.
   */
  function enterDungeon(id: DungeonId): boolean {
    const character = characterStore.character;
    if (character.heroPending || bossStore.boss.dummy) return false;
    const result = enterDungeonRun(character, bossStore.boss, accountStore.account, id, rng);
    if (!result) return false;
    accountStore.setAccount(result.account);
    characterStore.setCharacter(result.character);
    bossStore.setBoss(result.boss);
    clearBossSkills();
    refreshMark();
    return true;
  }

  /** Leaves the dungeon partway: the road boss comes back at the counter. No-op outside a run. */
  function leaveDungeon(): void {
    if (!characterStore.character.dungeonRun) return;
    const result = leaveDungeonRun(characterStore.character);
    characterStore.setCharacter(result.character);
    bossStore.setBoss(result.boss);
    clearBossSkills();
    refreshMark();
  }

  /** The clear screen's Return: closes it (the road boss is already back on the stage), then a first clear's arena skin shows on its reveal screen, offering Wear, then the relic on its own (useShop's showWon). */
  function returnFromClear(): void {
    const cleared = pendingClear.value;
    pendingClear.value = null;
    if (cleared?.skinId) useSkins().showWon(cleared.skinId);
    const relic = cleared?.relicId && ITEM_CATALOG.find((item) => item.id === cleared.relicId);
    if (relic) useShop().showWon(relic, dungeonDef(cleared.id).bosses.at(-1)!.name.replace(/^The /, ''));
  }

  return {
    enterDungeon,
    leaveDungeon,
    pendingClear,
    returnFromClear,
    refreshMark,
    checkOffHabit,
    checkMissedHabit,
    checkAvoidedHabit,
    activateOverdrive,
    landDoom,
    settleDay,
    noteDayTurn,
    addHabit,
    editHabit,
    addQuest,
    reportTrial,
    claimTrial,
    restart,
    prestige,
    revive,
    raiseDeathIfFallen,
    beginRun,
    completeQuest,
    failQuest,
  };
}
