// What the player keeps across every run: gems and the highest level ever
// reached. Death resets the Character but never this. Pure rules only; the
// store layer (store/accountStore.ts) saves it.

import { LEVEL_GEM_MILESTONES, LOGIN_BONUS, purseSet, STARTING_GEMS } from './constants/economy';
import { ITEM_CATALOG } from './constants/itemCatalog';
import { expCurveLevel } from './leveling';
import type { SkinSlot } from './skins';
import type { DungeonId, TaskGroup, WeeklyStock } from './types';

export interface Account {
  gems: number;
  // Highest level any run ever reached, so a level milestone pays once per
  // account, not once per run.
  highestLevel: number;
  // Skins bought, and the one worn in each slot (a hero class, the home base,
  // the arena; see skins.ts). Missing on saves from before skins.
  ownedSkinIds?: string[];
  wornSkins?: Partial<Record<SkinSlot, string>>;
  // Prestige rank, 0 to 5 (see prestige.ts). Missing on saves from before prestige.
  prestige?: number;
  // The day the daily purse was last claimed (see claimPurse), on the account so
  // a death and a new run the same day don't pay it twice. Missing until the first.
  purseDayKey?: string;
  // Days the daily purse was claimed, in a row or not; every
  // LOGIN_BONUS.everyDays-th pays LOGIN_BONUS.gems (see claimPurse). Missing = 0.
  loginDays?: number;
  // The gold of the current set of seven purses, priced on its day 1 from the
  // boss then and locked until the seven are done (see purseWeekOf).
  purseWeek?: number[];
  // Whether STARTING_GEMS has been paid. A new account starts with it paid;
  // missing on saves from before it, which payStartingGems pays once.
  startingGemsPaid?: boolean;
  // Whether highestLevel was moved to the 2026-11-18 EXP curve (see
  // applyExpCurveToAccount). A new account starts with it set.
  expCurveApplied?: boolean;
  // The player's names for the task group slots (see taskGroups.ts). Only
  // renamed slots are kept; missing = every slot has its default name.
  taskGroupNames?: Partial<Record<TaskGroup, string>>;
  // Every item that ever entered a hero's held items, in the order found, so
  // the permanent shop and the weekly stock know them through every prestige
  // (see recordFound). Missing = none; an old save is seeded from its hero.
  foundItemIds?: string[];
  // This week's four on the Wares side (see stockWeek in shop.ts). Missing
  // until the Wares side is first shown.
  weeklyStock?: WeeklyStock;
  // Each dungeon's account-wide progress (see dungeons.ts): bought, the bosses
  // (0-5) beaten at least once (their first kill pays 2x gold), cleared, and the
  // day of the first clear (missing on a clear from before it was kept).
  // Kept through every prestige. Missing = none.
  dungeons?: Partial<Record<DungeonId, { bought?: true; beaten?: number[]; cleared?: true; clearedDayKey?: string }>>;
  // Dungeon keys held: each opens one dungeon for good, used ahead of gems
  // (see enterDungeon). Gifts only, never sold. Missing = 0.
  keys?: number;
}

export function createAccount(): Account {
  return { gems: STARTING_GEMS, highestLevel: 1, startingGemsPaid: true, expCurveApplied: true };
}

/** Moves the account's best level to the 2026-11-18 EXP curve, once, as applyExpCurve moves a run's, so no milestone pays again for a level the move skipped over. */
export function applyExpCurveToAccount(account: Account): Account {
  if (account.expCurveApplied) return account;
  return { ...account, highestLevel: expCurveLevel(account.highestLevel), expCurveApplied: true };
}

/** Pays STARTING_GEMS, once, to an account from before them. The same account back once paid. */
export function payStartingGems(account: Account): Account {
  if (account.startingGemsPaid) return account;
  return { ...account, gems: account.gems + STARTING_GEMS, startingGemsPaid: true };
}

/** Pays every level milestone above the account's best up to `level`, and raises the best. A lower level (a new run) pays nothing and lowers nothing. */
export function recordLevel(account: Account, level: number): { account: Account; gemsPaid: number } {
  if (level <= account.highestLevel) return { account, gemsPaid: 0 };
  const gemsPaid = LEVEL_GEM_MILESTONES
    .filter((m) => m.level > account.highestLevel && m.level <= level)
    .reduce((sum, m) => sum + m.gems, 0);
  return { account: { ...account, gems: account.gems + gemsPaid, highestLevel: level }, gemsPaid };
}

/** The account with `gems` added. */
export function addGems(account: Account, gems: number): Account {
  return { ...account, gems: account.gems + gems };
}

/** The account with `gems` spent, or null if it holds too few. */
export function spendGems(account: Account, gems: number): Account | null {
  if (account.gems < gems) return null;
  return { ...account, gems: account.gems - gems };
}

/** The ids of every item the account has found. */
export function foundOf(account: Account): readonly string[] {
  return account.foundItemIds ?? [];
}

/** Adds the ids in `itemIds` not found before, in order. The same account back when none are new. */
export function recordFound(account: Account, itemIds: readonly string[]): Account {
  const found = foundOf(account);
  const fresh = itemIds.filter((id, i) => !found.includes(id) && itemIds.indexOf(id) === i);
  return fresh.length ? { ...account, foundItemIds: [...found, ...fresh] } : account;
}

const KNOWN_ITEM_IDS = new Set(ITEM_CATALOG.map((item) => item.id));

/** Drops item ids the catalog no longer has from the found list and the week's four, as discardUnknownItems does for the hero. The same account when every id is known. */
export function discardUnknownAccountItems(account: Account): Account {
  const known = (id: string) => KNOWN_ITEM_IDS.has(id);
  const found = account.foundItemIds ?? [];
  const wares = account.weeklyStock?.wares ?? [];
  if (found.every(known) && wares.every((ware) => known(ware.itemId))) return account;
  return {
    ...account,
    ...(account.foundItemIds && { foundItemIds: found.filter(known) }),
    ...(account.weeklyStock && { weeklyStock: { ...account.weeklyStock, wares: wares.filter((ware) => known(ware.itemId)) } }),
  };
}

/** Whether the daily purse is still to claim on `dayKey`. */
export function purseDue(account: Account, dayKey: string): boolean {
  return account.purseDayKey !== dayKey;
}

/** Whether the next purse claimed makes a LOGIN_BONUS.everyDays-th login day, and so pays the login bonus. */
export function loginBonusDue(account: Account): boolean {
  return ((account.loginDays ?? 0) + 1) % LOGIN_BONUS.everyDays === 0;
}

/** Which of the seven the next purse claimed is, 0 for day 1. */
export function purseDay(account: Account): number {
  return (account.loginDays ?? 0) % LOGIN_BONUS.everyDays;
}

/** The set of seven the next purse is paid from: the locked one, or on a day 1 (or an old save with none) a new one priced at boss `bossIndex`. */
export function purseWeekOf(account: Account, bossIndex: number): number[] {
  return purseDay(account) === 0 || !account.purseWeek ? purseSet(bossIndex) : account.purseWeek;
}

/**
 * The account with the daily purse claimed on `dayKey` while boss
 * `bossIndex` is up: the day counted, its set of seven locked, the login bonus
 * paid if due. Null if it already was claimed. The caller pays the gold
 * (purseWeekOf at purseDay, read before the claim).
 */
export function claimPurse(account: Account, dayKey: string, bossIndex: number): Account | null {
  if (!purseDue(account, dayKey)) return null;
  const gems = account.gems + (loginBonusDue(account) ? LOGIN_BONUS.gems : 0);
  return { ...account, gems, purseDayKey: dayKey, loginDays: (account.loginDays ?? 0) + 1, purseWeek: purseWeekOf(account, bossIndex) };
}
