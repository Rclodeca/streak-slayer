// One sim run on the real engine: a hero, their habits and a boss, played day
// by day. The day's turnover follows the app (useDailyRollover,
// useMissedSkillsGate.acknowledge, useCombatActions): rewards for bad habits
// held, then misses, then Doom and Ember Heart, then the death check. The
// player's choices live in brain.ts.
//
// Imported only after the worker has applied any tuning overrides, since some
// engine constants are copied when their modules load.

import { recordLevel } from '../../src/game-engine/account';
import { bossAttackAnchorHealth, bossNumber, generateBoss } from '../../src/game-engine/boss';
import { resolveDoom } from '../../src/game-engine/bossSkills';
import { createCharacter } from '../../src/game-engine/character';
import type { HeroClass } from '../../src/game-engine/character';
import { completeHabit, missHabit, resolveBossDefeatIfDead, resolvePlayerDeathIfDead, reviveForGems } from '../../src/game-engine/combat';
import { ITEM_CATALOG } from '../../src/game-engine/constants/itemCatalog';
import { UNLOCK_LEVELS } from '../../src/game-engine/constants/unlocks';
import { DEATH_SETBACK, LOGIN_BONUS, PRESTIGE_GEMS, bossGold, purseSet } from '../../src/game-engine/constants/economy';
import { characterGold } from '../../src/game-engine/gold';
import { createHabit, healingAllowed, healingRequired } from '../../src/game-engine/habits';
import { applyDailyRegen } from '../../src/game-engine/itemEffects';
import { rollItemDrops } from '../../src/game-engine/items';
import { grantLevelRewards } from '../../src/game-engine/levelRewards';
import { activeExpBoost, addExpAndResolveLevelUps, applyExpBoost, skillCompletionExp } from '../../src/game-engine/leveling';
import { TUNING } from '../../src/game-engine/constants/tuning';
import { PRESTIGE_RANKS, canPrestige } from '../../src/game-engine/prestige';
import { prestigeRun } from '../../src/game-engine/prestigeRun';
import { questRewardExp, questWeekFor, recordQuestCompletion } from '../../src/game-engine/quests';
import { createRng } from '../../src/game-engine/rng';
import type { Rng } from '../../src/game-engine/rng';
import { unlockTalents } from '../../src/game-engine/talents';
import { dailyPeriodKey, periodKeyFor, weeklyPeriodKey } from '../../src/game-engine/time';
import { applyTrialEvent, claimableTrials, markTrialClaimed, recordBadCheck, seedTrials } from '../../src/game-engine/trials';
import type { TrialEvent } from '../../src/game-engine/trials';
import type { Boss, Character, Difficulty, Habit, Period, Quest } from '../../src/game-engine/types';
import { buyTalents, chooseGear, gearRarities, maybeDrinkPotion, wearAtRandom } from './brain';
import { doneChance, missRate } from './players';
import type { PlayerKind } from './players';
import { log, toJSON } from './economy/ledger';
import type { CountKey } from './economy/ledger';
import type { Hit, MilestoneId } from './economy/milestones';
import { PRICES, prestigePrice } from './economy/prices';
import type { PayerKind } from './economy/prices';
import { createEcon, payRevive, spendGems, spendGold, wantsRevive, wearAndSell, wornGear } from './economy/shopper';
import type { Shortcut, TalentStyle } from './economy/shopper';

export interface RunOptions {
  player: PlayerKind;
  habits: number;
  /** Good weekly habits, on top of the daily ones: each done once a week (at the profile's chance) on a random day of it. */
  weeklyHabits?: number;
  badHabits: number;
  tasksPerWeek: number;
  days: number;
  heroClass: HeroClass;
  seed: number;
  talentShare: number;
  slotBosses: number[];
  /** Days to snapshot the level, gear and talents on. */
  snapshotDays: number[];
  /** A hypothetical EXP rush: EXP items first, and Double EXP kept running (gems unlimited). */
  expRush?: boolean;
  /** A no-RPG player: wears each drop (into a free slot, or over a random one), buys nothing, no talents, potions or slots. */
  noRpg?: boolean;
  /** Prestige as soon as each rank opens, through rank V (prestigeRun keeps talents, habit ranks and unlocks). */
  prestige?: boolean;
  /** Play the proposed economy (scripts/sim/economy/) in place of the shop, slot and talent shortcuts above. Always prestiges. */
  economy?: { payer: PayerKind; shortcuts?: Shortcut[]; shortcutShare?: number; talentStyle?: TalentStyle };
}

export interface RunResult {
  /** The first day (1 = the first day) each level was reached. */
  levelDay: Record<number, number>;
  unlockDay: Record<string, number>;
  prestigeDay?: number;
  deathDays: number[];
  killDays: number[];
  levelOn: Record<number, number>;
  bossOn: Record<number, number>;
  talentsOn: Record<number, number>;
  gearOn: Record<number, Record<string, number>>;
  /** The hero's level when each boss power index first spawned (what EXPECTED_LEVEL_BY_BOSS_INDEX models). */
  levelAtBoss: Record<number, number>;
  /** With `prestige`: the day each rank was taken, and the talents and kills each run had by then. */
  prestigeDays: number[];
  runTalents: number[];
  runKills: number[];
  /** With `prestige`, per finished run: gold earned (kills and the daily purse), gold spent on talents, and the mean gold of the bosses killed. */
  runGold: number[];
  runTalentGold: number[];
  runKillGold: number[];
  runPotions: number[];
  killsByPrestige?: number;
  talentsByPrestige?: number;
  potions: number;
  /**
   * With `economy`: the milestones hit, the ledger rows, the day each climb
   * began (1 first), the catalog's size at each climb's end, the gear worn at
   * each climb's end (`rarity|source` per worn item, the last climb at the run's
   * end), per prestige the days from its opening to taking it (saving for
   * its price), and the relics found by the run's end.
   */
  economy?: { hits: Partial<Record<MilestoneId, Hit>>; ledger: [string, number][]; climbStarts: number[]; catalogSizes: number[]; relicsFound?: number; pointsEarned: number; climbPeaks: number[]; climbGear: string[][]; prestigeWaits: number[] };
}

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'medium', 'hard'];
const START = new Date(2026, 0, 5, 12); // a Monday at noon, so weeks line up with day 0

function dateFor(day: number): Date {
  return new Date(START.getFullYear(), START.getMonth(), START.getDate() + day, 12);
}

function shuffle<T>(items: T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function runOnce(opts: RunOptions): RunResult {
  const rng = createRng(opts.seed);
  let character: Character = { ...createCharacter(rng, opts.heroClass), heroPending: false, name: 'Sim' };
  const startKey = dailyPeriodKey(dateFor(0));

  // The habit list, made as the app makes it (healing capped, one required).
  let habits: Habit[] = [];
  const add = (isBad: boolean, i: number, period: Period = 'daily') => {
    const excludeHealing = !healingAllowed(habits, habits.length + 1);
    const difficulty = DIFFICULTIES[Math.floor(rng() * DIFFICULTIES.length)];
    const name = `${isBad ? 'Bad' : period === 'weekly' ? 'Weekly' : 'Habit'} ${i + 1}`;
    const habit = createHabit(name, period, difficulty, isBad, rng, undefined, habits.length === 0, excludeHealing, opts.heroClass, isBad ? false : healingRequired(habits));
    habits.push({ ...habit, lastCheckedPeriodKey: periodKeyFor(period, dateFor(0)), createdDayKey: startKey });
  };
  for (let i = 0; i < opts.habits; i++) add(false, i);
  for (let i = 0; i < opts.badHabits; i++) add(true, i);
  // Weeklies last, so a run without them draws the same rolls as before.
  for (let i = 0; i < (opts.weeklyHabits ?? 0); i++) add(false, i, 'weekly');
  const goodIds = habits.filter((h) => !h.isBad && h.period === 'daily').map((h) => h.id);
  const weeklyIds = habits.filter((h) => h.period === 'weekly').map((h) => h.id);
  /** The day of the week each weekly gets done this week, for the ones that will be. */
  let weeklyPlan = new Map<string, number>();

  let boss: Boss = generateBoss(1, rng, undefined, bossAttackAnchorHealth(1, character.starterStats.health, character.level));

  // The proposed economy: an account, a ledger and the spending rules. Days in it are 1-based.
  const eco = opts.economy ? createEcon(opts.economy.payer, opts.economy) : null;
  const scale = PRICES.freeGemScale;
  const climbStarts = [1];
  const catalogSizes: number[] = [];
  const climbGear: string[][] = [];
  const prestigeWaits: number[] = [];
  /** The day this climb's prestige opened, while saving for its price. */
  let prestigeOpened: number | undefined;
  /** The potion window a potion was last missed in for want of gold, so a window counts once. */
  let missedWindow = -1;
  /** Talent points come from levels above the climb's best, so levels lost to a death don't pay twice. */
  let climbBest = character.level;
  let pointsEarned = 0;
  /** The highest level each climb reached, kept apart from the point paying so the test can check it. */
  const climbPeaks = [character.level];
  const quests = [{ id: 'sim-quest' } as Quest];
  const trial = (event: TrialEvent) => {
    if (eco) character = applyTrialEvent(character, event, dayKey);
  };
  if (eco) {
    log(eco.ledger, 1, 1, 'gold', 'earn', 'start', characterGold(character));
    character = seedTrials(character, startKey, { bossesBeaten: 0, habits });
  }

  const result: RunResult = { levelDay: { 1: 1 }, levelAtBoss: { 1: character.level }, unlockDay: {}, prestigeDays: [], runTalents: [], runKills: [], runGold: [], runTalentGold: [], runKillGold: [], runPotions: [], deathDays: [], killDays: [], levelOn: {}, bossOn: {}, talentsOn: {}, gearOn: {}, potions: 0 };
  const unlocks = Object.entries(UNLOCK_LEVELS) as [string, number][];
  const prestigeBar = PRESTIGE_RANKS[0].bar;
  let goldEarned = 0;
  let goldOnTalents = 0;
  let talentsBought = 0;
  let potionWindow = -1;
  let day = 0;
  let dayKey = startKey;
  for (const habit of habits) trial({ type: 'habit-added', habit });
  trial({ type: 'quest-added', questId: quests[0].id });
  let fell = false;
  const FANG = process.env.FANG === '1';
  let fangDays = 0;
  let perfectN = 0, ticks = 0, tickHp = 0, bossLives: number[] = [], bornDay = 0;
  let gaveIn = false;
  let rank = 0;
  let runKillsStart = 0;
  let runPurse = 0;
  // The set of seven purses being paid out, priced on its day 1 (the game's purseWeekOf).
  let purseWeek: number[] = [];
  let runPotionsStart = 0;
  let runKillGold = 0;

  const handOutLevelRewards = () => {
    const granted = grantLevelRewards(habits, character.level, rng);
    if (granted.habits !== habits) habits = granted.habits;
  };
  const noteLevel = () => {
    for (let l = 2; l <= character.level; l++) if (!(l in result.levelDay)) result.levelDay[l] = day + 1;
    for (const [id, level] of unlocks) if (!(id in result.unlockDay) && character.level >= level) result.unlockDay[id] = day + 1;
    if (result.prestigeDay === undefined && character.level >= prestigeBar) {
      result.prestigeDay = day + 1;
      result.killsByPrestige = result.killDays.length;
      result.talentsByPrestige = talentsBought;
    }
    if (character.level >= UNLOCK_LEVELS.talents) character = unlockTalents(character);
    climbPeaks[climbPeaks.length - 1] = Math.max(climbPeaks[climbPeaks.length - 1], character.level);
  };
  /** A level's talent point and the account's level gems. */
  const payLevels = () => {
    if (!eco || character.level <= climbBest) return;
    eco.points += character.level - climbBest;
    pointsEarned += character.level - climbBest;
    climbBest = character.level;
    const paid = recordLevel(eco.account, character.level);
    const gems = Math.round(paid.gemsPaid * scale.levels);
    eco.account = { ...paid.account, gems: paid.account.gems - paid.gemsPaid + gems };
    log(eco.ledger, day + 1, eco.climb, 'gems', 'earn', 'levels', gems);
  };
  /** Pays every trial rung waiting: gems, and its boss kills of gold at the boss up now. */
  const claimTrials = () => {
    if (!eco) return;
    for (const entry of claimableTrials(character)) {
      const claim = markTrialClaimed(character, entry.id);
      character = claim.character;
      if (!claim.rung) continue;
      const gems = Math.round(claim.rung.gems * scale.trials);
      const gold = Math.round((claim.rung.goldKills ?? 0) * bossGold(boss.index));
      eco.account = { ...eco.account, gems: eco.account.gems + gems };
      character = { ...character, gold: characterGold(character) + gold };
      log(eco.ledger, day + 1, eco.climb, 'gems', 'earn', 'trials', gems);
      log(eco.ledger, day + 1, eco.climb, 'gold', 'earn', 'trials', gold);
    }
  };
  const addExp = (amount: number) => {
    if (amount <= 0) return;
    character = addExpAndResolveLevelUps(character, amount, dayKey).character;
    handOutLevelRewards();
    noteLevel();
    payLevels();
  };
  const isDead = () => Math.round(character.currentHealth) <= 0;
  const afterHit = () => {
    if (isDead()) fell = true;
    else if (!opts.noRpg) {
      const drink = maybeDrinkPotion(character, day, potionWindow);
      if (eco && drink.window !== potionWindow && characterGold(character) < PRICES.supplies.health) {
        // Wanted one but the gold's short: no potion, and the window stays open for later.
        if (missedWindow !== drink.window) log(eco.ledger, day + 1, eco.climb, 'count', 'lose', 'potions-missed', 1);
        missedWindow = drink.window;
        return;
      }
      if (drink.window !== potionWindow) {
        result.potions++;
        if (eco) {
          drink.character = { ...drink.character, gold: characterGold(drink.character) - PRICES.supplies.health };
          log(eco.ledger, day + 1, eco.climb, 'gold', 'spend', 'supplies', PRICES.supplies.health);
          log(eco.ledger, day + 1, eco.climb, 'count', 'spend', 'potions', 1);
        }
      }
      character = drink.character;
      potionWindow = drink.window;
    }
  };

  /** A habit's blow (or a held bad habit's reward), with its EXP, any kill, the drops and the talents a kill pays for. */
  const strike = (habitId: string, stampKey?: string) => {
    const habit = habits.find((h) => h.id === habitId)!;
    const blow = completeHabit(character, habit, habits, boss, dayKey, rng);
    character = blow.character;
    boss = blow.boss;
    const updated = stampKey ? { ...blow.updatedHabit, lastCompletedPeriodKey: stampKey, lastCheckedPeriodKey: stampKey } : blow.updatedHabit;
    habits = habits.map((h) => (h.id === habitId ? updated : h));
    addExp(blow.milestoneExp + skillCompletionExp(character.level, habit, habits, dateFor(day)));
    const slain = boss;
    const defeat = resolveBossDefeatIfDead(character, boss, rng, dayKey);
    if (defeat.defeated) {
      fangDays = 0;
      bossLives.push(day - bornDay + 1); bornDay = day;
      character = defeat.character;
      boss = defeat.boss;
      result.killDays.push(day + 1);
      if (!(boss.index in result.levelAtBoss)) result.levelAtBoss[boss.index] = character.level;
      handOutLevelRewards();
      noteLevel();
      payLevels();
      if (eco) {
        log(eco.ledger, day + 1, eco.climb, 'gold', 'earn', 'kills', defeat.goldReward);
        log(eco.ledger, day + 1, eco.climb, 'count', 'earn', 'kills', 1);
        trial({ type: 'boss-defeated', boss: slain, byTrueSkill: false, byCrit: false });
        trial({ type: 'items-found', rarities: defeat.itemsDropped.map((item) => item.rarity) });
        for (const item of defeat.itemsDropped) {
          eco.sources.set(item.id, 'drop');
          log(eco.ledger, day + 1, eco.climb, 'count', 'earn', `drops-${item.rarity}` as CountKey, 1);
        }
        character = wearAndSell(character, habits, eco, day + 1);
        log(eco.ledger, day + 1, eco.climb, 'count', 'earn', 'drops-worn', defeat.itemsDropped.filter((item) => character.equippedItemIds.includes(item.id)).length);
      } else if (opts.noRpg) {
        character = wearAtRandom(character, defeat.itemsDropped.map((item) => item.id), rng);
      } else {
        // The shop, as one more item to choose from (see the design doc).
        const shopItem = rollItemDrops(character, rng, 1);
        character = { ...character, ownedItemIds: [...character.ownedItemIds, ...shopItem.map((item) => item.id)] };
        const slotsDue = opts.slotBosses.filter((b) => bossNumber(boss) >= b).length;
        if (slotsDue > (character.slotUpgrades ?? 0)) character = { ...character, slotUpgrades: slotsDue };
        character = chooseGear(character, habits, opts.expRush);
      }
      goldEarned += defeat.goldReward;
      runKillGold += defeat.goldReward;
      if (!eco) {
        const talents = buyTalents(character, goldEarned * opts.talentShare - goldOnTalents, rng);
        character = talents.character;
        goldOnTalents += talents.spent;
        talentsBought += talents.bought;
      }
    }
    trial({ type: 'state-changed', habits });
    afterHit();
  };

  /** A boss hit for a missed habit, or a bad habit given in. */
  const penalty = (habitId: string, stampKey?: string) => {
    const habit = habits.find((h) => h.id === habitId)!;
    const hit = missHabit(character, habit, boss, dayKey, rng);
    character = hit.character;
    boss = hit.boss;
    const updated = stampKey ? { ...hit.updatedHabit, lastCompletedPeriodKey: stampKey, lastCheckedPeriodKey: stampKey } : hit.updatedHabit;
    habits = habits.map((h) => (h.id === habitId ? updated : h));
    if (eco && habit.isBad && stampKey) character = recordBadCheck(character, dayKey);
    afterHit();
  };

  const rise = () => {
    if (!fell) return;
    if (eco && wantsRevive(eco)) {
      const revived = reviveForGems(character, Infinity);
      if (revived) {
        log(eco.ledger, day + 1, eco.climb, 'count', 'earn', 'revives', 1);
        log(eco.ledger, day + 1, eco.climb, 'count', 'earn', 'revive-gold', Math.round((characterGold(character) * DEATH_SETBACK.goldPct) / 100));
        character = revived.character;
        payRevive(eco, day + 1);
        fell = false;
        return;
      }
    }
    const goldBefore = characterGold(character);
    const death = resolvePlayerDeathIfDead(character, boss, rng);
    if (death.died) {
      if (eco) {
        log(eco.ledger, day + 1, eco.climb, 'gold', 'lose', 'death', goldBefore - characterGold(death.character));
        log(eco.ledger, day + 1, eco.climb, 'count', 'earn', 'deaths', 1);
      }
      character = opts.noRpg ? death.character : chooseGear(death.character, habits, opts.expRush);
      boss = death.boss;
      result.deathDays.push(day + 1);
    }
    fell = false;
  };

  /**
   * Takes the next rank when it's open: a fresh run with the talents, habit
   * ranks and unlocks kept. In the economy it costs its price first: while the
   * gold is short the hero saves for it (buying nothing), and takes it the
   * moment the gold covers it.
   */
  const maybePrestige = () => {
    if (!(opts.prestige || eco) || !canPrestige(character, rank)) return;
    if (eco) {
      prestigeOpened ??= day + 1;
      if (characterGold(character) < prestigePrice(rank)) {
        eco.saving = true;
        return;
      }
    }
    const next = prestigeRun(character, boss, habits, rank, rng);
    if (!next) return;
    if (eco) {
      const price = prestigePrice(rank);
      log(eco.ledger, day + 1, eco.climb, 'gold', 'spend', 'prestige', price);
      log(eco.ledger, day + 1, eco.climb, 'gold', 'lose', 'prestige', characterGold(character) - price);
      catalogSizes.push(eco.catalog.size);
      climbGear.push(wornGear(character, eco));
      prestigeWaits.push(day + 1 - prestigeOpened!);
      prestigeOpened = undefined;
      eco.saving = false;
    }
    // The purse days still ahead are repriced from boss 1 (prestigeAccount).
    const purseDay = day % LOGIN_BONUS.everyDays;
    if (purseWeek.length > 0 && purseDay > 0) purseWeek = [...purseWeek.slice(0, purseDay), ...purseSet(1).slice(0, purseWeek.length - purseDay)];
    result.prestigeDays.push(day + 1);
    result.runTalents.push(Object.values(character.talents ?? {}).reduce((a, b) => a + b, 0));
    result.runKills.push(result.killDays.length - runKillsStart);
    result.runGold.push(goldEarned + runPurse);
    result.runTalentGold.push(goldOnTalents);
    result.runKillGold.push(runKillGold / Math.max(1, result.killDays.length - runKillsStart));
    result.runPotions.push(result.potions - runPotionsStart);
    runPotionsStart = result.potions;
    runPurse = 0;
    runKillGold = 0;
    runKillsStart = result.killDays.length;
    // The same hero picked again on the new-hero screen (chooseHero keeps everything for the same class).
    character = { ...next.character, heroPending: false, name: 'Sim' };
    boss = next.boss;
    habits = next.habits;
    rank++;
    goldEarned = 0;
    goldOnTalents = 0;
    if (eco) {
      eco.climb++;
      eco.climbStart = day + 1;
      climbStarts.push(day + 1);
      eco.upgrades = { enchant: 0, overdrive: 0, reroll: 0 };
      eco.revivedThisClimb = false;
      eco.frozeThisClimb = false;
      eco.stock = null;
      eco.goal = null;
      climbBest = character.level;
      climbPeaks.push(character.level);
      const gems = Math.round(PRESTIGE_GEMS * scale.prestige);
      eco.account = { ...eco.account, gems: eco.account.gems + gems };
      log(eco.ledger, day + 1, eco.climb, 'gems', 'earn', 'prestige', gems);
      log(eco.ledger, day + 1, eco.climb, 'gold', 'earn', 'start', characterGold(character));
    }
  };

  const snapshot = () => {
    const d = day + 1;
    if (!opts.snapshotDays.includes(d)) return;
    result.levelOn[d] = character.level;
    result.bossOn[d] = bossNumber(boss);
    result.talentsOn[d] = talentsBought;
    result.gearOn[d] = gearRarities(character);
  };

  const badGiveIn = missRate(opts.player);
  const taskDays = [0, 2, 4, 1, 3, 5, 6].slice(0, Math.max(0, Math.min(7, opts.tasksPerWeek)));

  for (day = 0; day < opts.days; day++) {
    const date = dateFor(day);
    dayKey = dailyPeriodKey(date);

    // The login bonus: the sim's player opens the app every day, so it pays every `everyDays`-th day.
    const login = PRICES.gems.login;
    if (eco && (day + 1) % login.everyDays === 0) {
      const gems = Math.round(login.gems * scale.login);
      eco.account = { ...eco.account, gems: eco.account.gems + gems };
      log(eco.ledger, day + 1, eco.climb, 'gems', 'earn', 'login', gems);
    }

    // The turnover for yesterday (and, on a Monday, last week): held bad habits pay first, then the misses land.
    if (day > 0) {
      const nowKey = (h: Habit) => periodKeyFor(h.period, date);
      const lastKey = (h: Habit) => periodKeyFor(h.period, dateFor(day - (h.period === 'weekly' ? 7 : 1)));
      const due = habits.filter((h) => h.lastCheckedPeriodKey !== nowKey(h));
      trial({ type: 'day-end', endedDate: dateFor(day - 1), habits, quests });
      if (FANG) {
        const yKey = dailyPeriodKey(dateFor(day - 1));
        const dailies = habits.filter((h) => !h.isBad && h.period === 'daily');
        if (dailies.length > 0 && dailies.every((h) => h.lastCompletedPeriodKey === yKey) && !gaveIn) { fangDays = Number(process.env.FANG_DAYS ?? 3); perfectN++; }
      }
      for (const h of due.filter((h) => h.isBad && h.lastCompletedPeriodKey !== lastKey(h))) {
        trial({ type: 'bad-resisted' });
        strike(h.id);
      }
      const missed = due.filter((h) => !h.isBad && h.lastCompletedPeriodKey !== lastKey(h));
      for (const h of missed) penalty(h.id);
      habits = habits.map((h) => (h.lastCheckedPeriodKey !== nowKey(h) ? { ...h, lastCheckedPeriodKey: nowKey(h) } : h));
      if (FANG && fangDays > 0) {
        const before = boss.health;
        const line = process.env.FANG_LINE ? Math.max(1, ...(boss.skills ?? []).filter((sl) => !sl.spent && !sl.fired).map((sl) => sl.at * boss.maxHealth)) : 1;
        boss = { ...boss, health: Math.max(Math.min(line, boss.health), boss.health - Number(process.env.FANG_PCT ?? 0.15) * boss.maxHealth) };
        ticks++; tickHp += (before - boss.health) / boss.maxHealth;
        fangDays--;
      }
      const doom = resolveDoom(character, boss, dayKey);
      character = doom.character;
      boss = doom.boss;
      character = applyDailyRegen(character, dayKey).character;
      afterHit();
      rise();
      maybePrestige();
    }

    // The purse: the sim's player claims it every day, so day d is day d % 7 of a set.
    if (day % LOGIN_BONUS.everyDays === 0 || purseWeek.length === 0) purseWeek = purseSet(boss.index);
    const purse = purseWeek[day % LOGIN_BONUS.everyDays];
    runPurse += purse;
    if (eco) {
      character = { ...character, gold: characterGold(character) + purse };
      log(eco.ledger, day + 1, eco.climb, 'gold', 'earn', 'purse', purse);
    }
    if (opts.expRush && !activeExpBoost(character, dayKey)) character = applyExpBoost(character, dayKey, TUNING.DOUBLE_EXP_BONUS, TUNING.DOUBLE_EXP_DAYS);
    // Gems in the morning, before the day's play, so an EXP boost bought today plays all its days.
    if (eco) character = spendGems(character, eco, day + 1, dayKey);

    // The day: each habit done or not, bad habits given in at the miss rate, the day's task.
    const actions: (() => void)[] = [];
    goodIds.forEach((id, j) => {
      if (rng() < doneChance(opts.player, j, goodIds.length)) actions.push(() => strike(id, dayKey));
    });
    if (weeklyIds.length) {
      if (day % 7 === 0) {
        weeklyPlan = new Map();
        weeklyIds.forEach((id, j) => {
          if (rng() < doneChance(opts.player, j, weeklyIds.length)) weeklyPlan.set(id, Math.floor(rng() * 7));
        });
      }
      for (const [id, weekday] of weeklyPlan) if (weekday === day % 7) actions.push(() => strike(id, weeklyPeriodKey(date)));
    }
    gaveIn = false;
    for (const h of habits.filter((h) => h.isBad)) if (rng() < badGiveIn) actions.push(() => { gaveIn = true; penalty(h.id, dayKey); });
    if (taskDays.includes(day % 7)) {
      actions.push(() => {
        const weekKey = weeklyPeriodKey(date);
        const week = questWeekFor(character.questWeek, weekKey);
        const amount = questRewardExp(character, 'medium', week.completed);
        character = { ...character, questWeek: recordQuestCompletion(character.questWeek, weekKey) };
        trial({ type: 'quest-completed' });
        addExp(amount);
      });
    }
    for (const act of shuffle(actions, rng)) {
      act();
      rise();
      maybePrestige();
    }
    if (eco && Math.round(character.currentHealth) > 0) {
      claimTrials();
      character = spendGold(character, habits, eco, boss.index, day + 1, weeklyPeriodKey(date), rng);
    }
    snapshot();
  }
  if (process.env.FANG_DEBUG) { const m = [...bossLives].sort((a,b)=>a-b)[Math.floor(bossLives.length/2)]; require('fs').appendFileSync(process.env.FANG_DEBUG, JSON.stringify({p: opts.player, h: opts.habits, perfectN, ticks, hpShareFromFang: +tickHp.toFixed(2), kills: bossLives.length, medianBossDays: m }) + '\n'); }
  if (eco) {
    catalogSizes.push(eco.catalog.size);
    climbGear.push(wornGear(character, eco));
    const relicsFound = ITEM_CATALOG.filter((item) => item.rarity === 'relic' && eco.catalog.has(item.id)).length;
    result.economy = { hits: eco.hits, ledger: toJSON(eco.ledger), climbStarts, catalogSizes, relicsFound, pointsEarned, climbPeaks, climbGear, prestigeWaits };
  }
  return result;
}
