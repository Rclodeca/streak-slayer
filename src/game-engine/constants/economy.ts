// Every gold and gem number in one place. Gold prices are fixed (the economy
// rework, docs/superpowers/specs/2026-12-01-economy-rework-design.md §5): set
// from days of income, the same at every boss and prestige, and the run sim's
// price sheet (scripts/sim/economy/prices.ts) reads them from here. Gems are
// still as in docs/superpowers/specs/2026-11-17-gem-economy-design.md.

import type { ItemRarity } from '../items';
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
export const SELL_SHARE = 0.3;

/** What an item of `rarity` sells for on a swap (an enchant adds nothing). */
export function sellPrice(rarity: ItemRarity): number {
  return roundPrice(ITEM_PRICES[rarity] * SELL_SHARE);
}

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

/** A Health, Crit or Mending Potion. */
export const TONIC_GOLD = 60;

/** The first restock of the day; each one after doubles. A stopgap: stage 2 of the rework moves restock to gems. */
export const RESTOCK_GOLD = 100;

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

/** The price of an item of `rarity` in the shop. Locked into the stock when it's drawn. */
export function warePrice(rarity: ItemRarity): number {
  return ITEM_PRICES[rarity];
}

/** The fee for the next restock, after `restocksToday` already: doubling each time, back to the start with the next day's stock. */
export function restockFee(restocksToday: number): number {
  return RESTOCK_GOLD * 2 ** restocksToday;
}

/** A Health, Crit or Mending Potion's gold price. Cheap, to be bought again and again. */
export function tonicPrice(): number {
  return TONIC_GOLD;
}

/** The price of a reroll, Overdrive or enchant with `bought` of it bought this run (see UPGRADE_PRICES). */
export function servicePrice(id: keyof typeof UPGRADE_PRICES, bought: number): number {
  return ladderPrice(UPGRADE_PRICES[id], bought);
}

/** The price of the next slot with `upgrades` bought this run, or null once all 8 are open. */
export function slotPrice(upgrades: number): number | null {
  return SLOT_PRICES[upgrades] ?? null;
}

/**
 * Each day's stock: `size` items, each rolled like a boss drop on the shop's
 * rarity table (see shopRarityShares in shop.ts), an epic turning relic
 * `relicShare` of the time. The best is the headline, never below
 * `headlineFloor` at a level; other items of its rarity cost gems, at most
 * `gemCap` of them.
 */
export const SHOP_STOCK = {
  size: 7,
  relicShare: 0.1,
  gemCap: 2,
  headlineFloor: [
    [1, 'uncommon'],
    [14, 'rare'],
  ] as [number, 'uncommon' | 'rare'][],
};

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

/** The free dungeons (unlocked by prestige), and what each of a dungeon's six bosses pays on its first clear. Dungeons come later. */
export const FREE_DUNGEONS = 2;
export const FREE_DUNGEON_BOSS_GEMS = [4, 5, 7, 9, 11, 14] as const;

/** Every one-time free gem an account can earn (the perfect week repeats, so it isn't here). */
export const FREE_GEM_SOURCES = {
  start: STARTING_GEMS,
  levels: LEVEL_GEM_MILESTONES.reduce((sum, m) => sum + m.gems, 0),
  trials: TRIAL_GEMS_TOTAL,
  dungeonFirstClears: FREE_DUNGEONS * FREE_DUNGEON_BOSS_GEMS.reduce((sum, gems) => sum + gems, 0),
  prestige: PRESTIGE_GEMS * 5,
};

/** What a gem-priced shop item costs, by rarity. Flat, not by boss: gems don't grow with the run. */
export const GEM_WARE_PRICES = { rare: 6, epic: 12, relic: 20 } as const;

/** The EXP potions' gem prices: EXP is the speed knob, so gold can't buy it. The other potions cost gold (tonicPrice). */
export const GEM_POTION_PRICES = { exp: 5, 'double-exp': 25 } as const;

/** The shop's potions come back every this many days (and with a restock, and after a death): one of each. */
export const POTION_STOCK_DAYS = 3;

/** The Gold Pouch: `gems` for `bossKills` boss kills' worth of gold, once a day. A poor rate on purpose. */
export const GOLD_POUCH = { gems: 15, bossKills: 3 };

/** The gold the Gold Pouch pays while boss `bossIndex` is up: `GOLD_POUCH.bossKills` of its gold, the same at every prestige. */
export function pouchGold(bossIndex: number): number {
  return roundPrice(GOLD_POUCH.bossKills * bossGold(bossIndex));
}

/** The daily purse: boss kills' worth of gold for the first open of each day. Small: about a fifth of a climb's gold. */
export const DAILY_PURSE_BOSS_KILLS = 0.2;

/** The gold the daily purse pays while boss `bossIndex` is up. */
export function purseGold(bossIndex: number): number {
  return roundPrice(DAILY_PURSE_BOSS_KILLS * bossGold(bossIndex));
}

/**
 * The streak freeze, bought for one skill: gems per frozen day (a daily) or
 * week (a weekly), the most one buy covers, and how far ahead it may start
 * (in days for a daily, weeks for a weekly).
 */
export const FREEZE = { gemsPerDay: 2, gemsPerWeek: 5, maxDays: 7, maxLeadDays: 30, maxWeeks: 4, maxLeadWeeks: 4 };

/** The perfect week: gems for a calendar week with every due skill checked (see perfectWeek.ts). The one free source that never runs out. */
export const PERFECT_WEEK_GEMS = 2;

/** A revive on the death screen: one fixed price that never climbs, once per boss. */
export const REVIVE_GEMS = 15;

/** What a death takes (the prestige design §3): levels, a share of carried gold, equipped items, and boss power. */
export const DEATH_SETBACK = { levels: 1, goldPct: 10, items: 1, bossPower: 3 } as const;

/** A skin's gem price by kind (see skins.ts); a premium home or arena costs `premium` instead of its kind's price. */
export const SKIN_PRICES = { hero: 120, home: 90, arena: 90, premium: 150 };
