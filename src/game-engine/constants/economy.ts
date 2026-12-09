// Every gold and gem number in one place. Gold prices are fixed (the economy
// rework, docs/superpowers/specs/2026-12-01-economy-rework-design.md §5): set
// from days of income, the same at every boss and prestige, and the run sim's
// price sheet (scripts/sim/economy/prices.ts) reads them from here. Gems are
// still as in docs/superpowers/specs/2026-11-17-gem-economy-design.md.

import type { ItemRarity } from '../items';
import type { TonicId } from '../types';
import { TALENT_DEFS, talentNodeHeight } from './talentTree';
import type { TalentId } from './talentTree';
import { TRIAL_GEMS_TOTAL } from './trials';

/** Gold a boss pays when slain: rises with the boss's place in the run. */
export function bossGold(bossIndex: number): number {
  return Math.round(40 + 10 * bossIndex);
}

/** A shop price: rounded to the nearest 5 gold, never under 5. */
export function roundPrice(gold: number): number {
  return Math.max(5, Math.round(gold / 5) * 5);
}

/** An item's gold price by rarity, as the shop sells it. */
export const ITEM_PRICES: Record<ItemRarity, number> = { common: 30, uncommon: 235, rare: 375, epic: 1235, relic: 2110 };

/** A worn item replaced on a swap sells for this share of its price. */
export const SELL_SHARE = 0.2;

/** What an item of `rarity` sells for on a swap (an enchant adds nothing). */
export function sellPrice(rarity: ItemRarity): number {
  return roundPrice(ITEM_PRICES[rarity] * SELL_SHARE);
}

/** The permanent shop sells at this share of the price, so a rebuy after prestige never costs more than the first buy. */
export const CATALOG_SHARE = 0.6;

/** A deal (an item found before, filling a weekly slot no unfound item can) sells at this share, half the permanent shop's. */
export const DEAL_SHARE = 0.3;

/** Every item of these rarities is in the permanent shop, found or not. */
export const CATALOG_ALL: readonly ItemRarity[] = ['common'];

/** An item's price in the permanent shop. */
export function catalogPrice(rarity: ItemRarity): number {
  return roundPrice(ITEM_PRICES[rarity] * CATALOG_SHARE);
}

/** An item's price as a weekly deal. */
export function dealPrice(rarity: ItemRarity): number {
  return roundPrice(ITEM_PRICES[rarity] * DEAL_SHARE);
}

/** How many of a rarity a weekly stock has: a set number, or [fewest, most], picked evenly. */
export type StockCount = number | [number, number];

/** One step of the weekly stock, from a hero level up. */
export interface StockBand {
  fromLevel: number;
  /** Each rarity's count; `rest` fills the stock to its size. */
  counts: Partial<Record<Exclude<ItemRarity, 'relic'>, StockCount>>;
  rest: Exclude<ItemRarity, 'relic'>;
  /** The chance of one relic, in place of a `rest` item. */
  relicChance: number;
}

/** The weekly stock's rules: its size, its bands, the relic guarantee, and whether it stocks only items never found. */
export interface StockRules {
  size: number;
  bands: StockBand[];
  /** After this many weekly stocks in a row with no relic (in a band that can stock one), the next has one. */
  relicAfterDry: number;
  /** Stock only items never found (none in the permanent shop), then deals; otherwise anything the hero isn't holding. */
  unfoundOnly: boolean;
}

/**
 * The weekly stock (§7 of the rework): 4 items by the hero's level when it's
 * drawn. Uncommons sell here until found, then in the permanent shop; drops
 * find most of them early. Level resets at every prestige, so each climb
 * starts over at the first step; relics open at level 30.
 */
export const WEEKLY_STOCK: StockRules = {
  size: 4,
  bands: [
    { fromLevel: 1, counts: { uncommon: 2 }, rest: 'rare', relicChance: 0 },
    { fromLevel: 5, counts: { uncommon: [0, 1], epic: 2 }, rest: 'rare', relicChance: 0 },
    { fromLevel: 30, counts: { epic: [1, 3] }, rest: 'rare', relicChance: 1 / 3 },
  ],
  relicAfterDry: 2,
  unfoundOnly: true,
};

/** A restock of the week's four: gems, and how many a day. */
export const RESTOCK_GEMS = 15;
export const RESTOCK_CAP = 1;
/** How many of the week's four can be pinned at once: a pinned ware stays through restocks and new weeks until unpinned or bought. */
export const PIN_CAP = 2;
/** The week's first restock, once a week: gold (about a day's gold in climbs I–II). */
export const RESTOCK_GOLD = 250;

/** The 5th, 6th, 7th and 8th item slots. */
export const SLOT_PRICES = [255, 535, 780, 1040] as const;

/** Each upgrade's price ladder: the nth buy this run takes the nth step, the last step repeats. */
export const UPGRADE_PRICES = {
  enchant: [1370, 2130, 3300, 5120, 7945, 12325, 19120, 29660],
  overdrive: [385, 770, 1545],
  reroll: [145, 310, 660],
} as const;

/** The price of the next buy on `ladder` with `bought` already bought. */
export function ladderPrice(ladder: readonly number[], bought: number): number {
  return ladder[Math.max(0, Math.min(bought, ladder.length - 1))];
}

/** A gold potion: every potion but the EXP ones (GEM_POTION_PRICES). */
export type GoldTonicId = Exclude<TonicId, keyof typeof GEM_POTION_PRICES>;

/** Each gold potion's price in kills of gold at the boss up now (2026-12-09), so it keeps pace with income. */
export const TONIC_KILLS: Record<GoldTonicId, number> = { draught: 0.5, heal: 0.5, crit: 0.5, antidote: 1 };

/** No gold potion costs less than this, so the first bosses keep the old 60. */
export const TONIC_FLOOR = 60;
/** The old flat potion price's name, still read by the untracked scripts/sim-fang copy of the sim. */
export const TONIC_GOLD = TONIC_FLOOR;

/** A talent rank's gold by its node's height (1 = the foot; the last band for anything higher), and a top node's (★). */
export const TALENT_GOLD = { byHeight: [25, 50, 100, 175, 275, 400], top: 1500 } as const;

/** The gold for one rank of talent `id` (it also takes one talent point). */
export function talentRankGold(id: TalentId): number {
  const def = TALENT_DEFS.find((d) => d.id === id)!;
  if (def.kind === 'top') return TALENT_GOLD.top;
  const bands = TALENT_GOLD.byHeight;
  return bands[Math.min(talentNodeHeight(id), bands.length) - 1];
}

/** Gold to prestige, by rank taken: the 1st prestige takes the 1st step. A gate, not a charge: the old gold is wiped anyway. */
export const PRESTIGE_GOLD = [1000, 1325, 1750, 2315, 3060] as const;

/** The gold to take the next prestige with `rank` ranks held (0–4; the last step repeats). */
export function prestigeGold(rank: number): number {
  return ladderPrice(PRESTIGE_GOLD, rank);
}

/** A trial rung's gold: `goldKills` boss kills' worth at boss `bossIndex`, rounded; none for a rung that pays none. */
export function trialGold(goldKills: number, bossIndex: number): number {
  return goldKills > 0 ? roundPrice(goldKills * bossGold(bossIndex)) : 0;
}

/** A gold potion's price at boss `bossIndex`: its TONIC_KILLS share of a kill's gold, never under TONIC_FLOOR. */
export function tonicPrice(id: GoldTonicId, bossIndex: number): number {
  return Math.max(TONIC_FLOOR, roundPrice(TONIC_KILLS[id] * bossGold(bossIndex)));
}

/** The price of a reroll, Overdrive or enchant with `bought` of it bought this run (see UPGRADE_PRICES). */
export function servicePrice(id: keyof typeof UPGRADE_PRICES, bought: number): number {
  return ladderPrice(UPGRADE_PRICES[id], bought);
}

/** The price of the next slot with `upgrades` bought this run, or null once all 8 are open. */
export function slotPrice(upgrades: number): number | null {
  return SLOT_PRICES[upgrades] ?? null;
}

/** Gems paid once per account on first reaching each level: 4 to L20, 8 to L40, then 12 every 5 levels to L70. */
export const LEVEL_GEM_MILESTONES: readonly { level: number; gems: number }[] = [
  { level: 5, gems: 4 },
  { level: 10, gems: 4 },
  { level: 15, gems: 4 },
  { level: 20, gems: 4 },
  { level: 25, gems: 8 },
  { level: 30, gems: 8 },
  { level: 35, gems: 8 },
  { level: 40, gems: 8 },
  { level: 45, gems: 12 },
  { level: 50, gems: 12 },
  { level: 55, gems: 12 },
  { level: 60, gems: 12 },
  { level: 65, gems: 12 },
  { level: 70, gems: 12 },
];

/** Gems a new account starts with, so the first revive is in reach from day one. */
export const STARTING_GEMS = 30;

/** Gold every new hero starts with: the first launch and every prestige (createCharacter). */
export const STARTING_GOLD = 200;

/** Gems paid at each prestige. */
export const PRESTIGE_GEMS = 80;

/** Every one-time free gem an account can earn (the login bonus repeats, so it isn't here). */
export const FREE_GEM_SOURCES = {
  start: STARTING_GEMS,
  levels: LEVEL_GEM_MILESTONES.reduce((sum, m) => sum + m.gems, 0),
  trials: TRIAL_GEMS_TOTAL,
  prestige: PRESTIGE_GEMS * 5,
};

/** The EXP potions' gem prices: EXP is the speed knob, so gold can't buy it. The other potions cost gold (tonicPrice). */
export const GEM_POTION_PRICES = { exp: 30, 'double-exp': 80 } as const;

/** The potions come back every this many days (and with a prestige's fresh hero): one of each. */
export const POTION_STOCK_DAYS = 3;

/** The Gold Pouches' sizes. */
export type PouchSize = 'small' | 'large';

/**
 * The Gold Pouches: `gems` for `bossKills` boss kills' worth of gold, each
 * once a day. A poor rate on purpose, a payer's convenience; the large one a
 * small bulk deal (the gem sim, 2026-12-03).
 */
export const GOLD_POUCHES: Record<PouchSize, { gems: number; bossKills: number }> = {
  small: { gems: 25, bossKills: 1 },
  large: { gems: 45, bossKills: 2 },
};

/** The gold a `size` Gold Pouch pays while boss `bossIndex` is up: its `bossKills` of that boss's gold, the same at every prestige. */
export function pouchGold(size: PouchSize, bossIndex: number): number {
  return roundPrice(GOLD_POUCHES[size].bossKills * bossGold(bossIndex));
}

/** The daily purse: boss kills' worth of gold for the first open of each day. Small: about a fifth of a climb's gold. */
export const DAILY_PURSE_BOSS_KILLS = 0.2;

/** The days in a set of purses (the login bonus's 7). */
const PURSE_SET_DAYS = 7;

/**
 * The gold of a set of seven purses priced while boss `bossIndex` is up: each
 * day priced one boss further on, about where a player who kills a boss a day
 * will be, so locking the set loses nothing to the old daily price. Whole gold,
 * so the steps show.
 */
export function purseSet(bossIndex: number): number[] {
  return Array.from({ length: PURSE_SET_DAYS }, (_, day) => Math.round(DAILY_PURSE_BOSS_KILLS * bossGold(bossIndex + day)));
}

/**
 * The streak freeze, bought for one skill: gems per frozen day (a daily) or
 * week (a weekly), the most one buy covers, and how far ahead it may start
 * (in days for a daily, weeks for a weekly).
 */
export const FREEZE = { gemsPerDay: 2, gemsPerWeek: 5, maxDays: 7, maxLeadDays: 30, maxWeeks: 4, maxLeadWeeks: 4 };

/** The login bonus: `gems` for every `everyDays` days the daily purse is claimed, in a row or not (see claimPurse). The one free source that never runs out. */
export const LOGIN_BONUS = { gems: 2, everyDays: 7 } as const;

/** A revive on the death screen: one fixed price that never climbs, once per boss. */
export const REVIVE_GEMS = 30;

/** A dungeon's gem unlock, permanent once bought (the gem sim: about 2 by rank V for a free player). Dungeons come later. */
export const DUNGEON_GEMS = 200;

/** What a death takes (the prestige design §3): levels, a share of carried gold, equipped items, and boss power. */
export const DEATH_SETBACK = { levels: 1, goldPct: 10, items: 1, bossPower: 3 } as const;

/** A skin's gem price by kind (see skins.ts); a premium home or arena costs `premium` instead of its kind's price. */
export const SKIN_PRICES = { hero: 120, home: 90, arena: 90, premium: 150 };
