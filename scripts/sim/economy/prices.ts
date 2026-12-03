// The proposed price sheet the sim plays (the economy rework design, §5–§10):
// fixed gold prices, gem prices, the free gem scale and the payers' bought
// gems. Tuned in stage 0 (docs/superpowers/specs/2026-12-01-economy-numbers.md);
// 20% sell, 40% balanced talents and a 2-kill, 25-gem pouch from 2026-12-02's
// experiments. Every gold price but the talents' now comes from days of income
// (effort.ts, the user's goals of 2026-12-02; a 50-seed run's "To apply"
// line), including the new prestige price; up for review. A plain object so the worker can patch it
// (--set PRICES.items.rare=700) before the runner loads.

import { roundPrice } from '../../../src/game-engine/constants/economy';
import { TALENT_DEFS } from '../../../src/game-engine/constants/talentTree';
import type { TalentId } from '../../../src/game-engine/constants/talentTree';
import type { ItemRarity } from '../../../src/game-engine/items';
import { MAX_PRESTIGE } from '../../../src/game-engine/prestige';
import { talentMaxRank } from '../../../src/game-engine/talents';

export type PayerKind = 'free' | 'light' | 'heavy';

/** How many of a rarity a weekly stock has: a set number, or [fewest, most], picked evenly. */
export type StockCount = number | [number, number];

export interface StockBand {
  fromLevel: number;
  /** Each rarity's count; `rest` fills the stock to its size. */
  counts: Partial<Record<Exclude<ItemRarity, 'relic'>, StockCount>>;
  rest: Exclude<ItemRarity, 'relic'>;
  /** The chance of one relic, in place of a `rest` item. */
  relicChance: number;
}

export const PRICES = {
  /** Price by rarity, as the weekly stock sells it: the catalog, a deal and a swap's sale each take a share of it. */
  items: { common: 30, uncommon: 235, rare: 375, epic: 1235, relic: 2110 } as Record<ItemRarity, number>,
  /**
   * The catalog (the permanent shop: every item found, and every item of
   * `catalogAll`) sells at this share of the price, so a rebuy after prestige
   * never costs more than the first buy (the user's pick of 2026-12-02, after
   * 0.4).
   */
  catalogShare: 0.6,
  /** Every item of these rarities is in the catalog, found or not (the user's pick of 2026-12-02). */
  catalogAll: ['common', 'uncommon'] as ItemRarity[],
  /** A deal (an item found before, filling a weekly slot no unfound item can) sells at this share of the price, half the catalog's. */
  dealShare: 0.3,
  /**
   * The weekly stock (a stage 2 proposal; the user's steps of 2026-12-02):
   * `size` items, by the hero's level when it's drawn. Level resets at every
   * prestige, so each climb starts over at the first step; relics open in
   * climb II (level 30 of 45, about day 24; the user's pick of 2026-12-02,
   * after 40), so a payer's first relic can come in climb II and a free
   * player's in climb III.
   */
  stock: {
    size: 4,
    bands: [
      { fromLevel: 1, counts: {}, rest: 'rare', relicChance: 0 },
      { fromLevel: 5, counts: { epic: 2 }, rest: 'rare', relicChance: 0 },
      { fromLevel: 30, counts: { epic: [1, 3] }, rest: 'rare', relicChance: 1 / 3 },
    ] as StockBand[],
    /** After this many weekly stocks in a row with no relic (in a band that can stock one), the next has one. */
    relicAfterDry: 2,
    /** Stock only items never owned (none in the catalog), then deals; otherwise anything the hero isn't holding. The user's pick of 2026-12-02. */
    unfoundOnly: true,
  },
  /** A worn item replaced on a swap sells for this share of its price. */
  sellShare: 0.3,
  /** The 5th, 6th, 7th and 8th slots. */
  slots: [255, 535, 780, 1040],
  /** Each upgrade's price ladder: the nth buy takes the nth step, the last step repeats. */
  upgrades: { enchant: [1370, 2130, 3300, 5120, 7945, 12325, 19120, 29660], overdrive: [385, 770, 1545], reroll: [145, 310, 660] },
  /** A talent rank's gold by node height (1 = the foot), the last band for anything higher; top nodes (★) at `top`. */
  talentGold: { byHeight: [25, 50, 100, 175, 275, 400], top: 1500 },
  /** A balanced or light player's talents get this share of the climb's gold (eager has no cap); balanced is the shopping list's share too. */
  talentShare: { balanced: 0.4, light: 0.1 },
  supplies: { health: 60 },
  /**
   * Gold to prestige, by rank taken (the 1st prestige takes the 1st step; the
   * last repeats). Paid from the climb's gold, the rest wiped as before. The
   * user's idea (2026-12-02, "maybe 1k"), rising so every prestige is a short
   * save: ~4½ days of climb I's gold to ~7 of climb V's. Steps 2–5 from days
   * of income; the first kept at the user's 1,000 (the days give ~900).
   */
  prestige: [1000, 1325, 1750, 2315, 3060],
  gems: {
    /** `gems` for `bossKills` boss kills of gold, at most once every `everyDays` days. */
    pouch: { gems: 25, bossKills: 2, everyDays: 1 },
    doubleExp: 25,
    restock: 10,
    restockCap: 1,
    revive: 15,
    freezePerDay: 2,
    heroSkin: 250,
    dungeon: 170,
  },
  /** Scales each free gem source, for setting the cut. */
  freeGemScale: { start: 1, levels: 1, trials: 1, prestige: 1, perfectWeek: 1 },
  /** Gems bought on day 1 and every 30 days after. */
  boughtGems: { free: 0, light: 125, heavy: 500 } as Record<PayerKind, number>,
};

export type PriceSheet = typeof PRICES;

/** A node's height on its shoot: main nodes 1, 2, 3… from the foot, an offshoot at its parent's, the top node above the last main. */
export function nodeHeight(id: TalentId): number {
  const def = TALENT_DEFS.find((d) => d.id === id)!;
  const mains = TALENT_DEFS.filter((d) => d.shoot === def.shoot && d.kind === 'main');
  if (def.kind === 'top') return mains.length + 1;
  const main = def.kind === 'offshoot' ? def.parent! : def.id;
  return mains.findIndex((d) => d.id === main) + 1;
}

/** A talent rank's gold: the top price for a top node, else its height's band. */
export function talentGold(id: TalentId, sheet: PriceSheet = PRICES): number {
  const def = TALENT_DEFS.find((d) => d.id === id)!;
  if (def.kind === 'top') return sheet.talentGold.top;
  const bands = sheet.talentGold.byHeight;
  return bands[Math.min(nodeHeight(id), bands.length) - 1];
}

/** The gold to fill the whole tree, both Deeper roots included: every node's ranks at its price. */
export function treeGold(sheet: PriceSheet = PRICES): number {
  return TALENT_DEFS.reduce((total, def) => total + talentMaxRank({ prestige: MAX_PRESTIGE }, def) * talentGold(def.id, sheet), 0);
}

export function catalogPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return roundPrice(sheet.items[rarity] * sheet.catalogShare);
}

export function dealPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return roundPrice(sheet.items[rarity] * sheet.dealShare);
}

export function shopPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return sheet.items[rarity];
}

export function sellPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return roundPrice(sheet.items[rarity] * sheet.sellShare);
}

/** The gold to take prestige rank `rank` + 1 with `rank` ranks held. */
export function prestigePrice(rank: number, sheet: PriceSheet = PRICES): number {
  return ladderPrice(sheet.prestige, rank);
}

/** The price of the next buy on a ladder with `bought` already bought. */
export function ladderPrice(ladder: number[], bought: number): number {
  return ladder[Math.min(bought, ladder.length - 1)];
}
