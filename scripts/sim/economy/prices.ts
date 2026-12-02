// The proposed price sheet the sim plays (the economy rework design, §5–§10):
// fixed gold prices, gem prices, the free gem scale and the payers' bought
// gems. Tuned in stage 0 (docs/superpowers/specs/2026-12-01-economy-numbers.md);
// shop items and slots re-priced from the shopping list on 2026-12-02, with
// tiers kept in order (the rare set by hand at 1.5× the uncommon), 20% sell,
// 40% balanced talents and a 2-kill, 25-gem pouch; by hand, enchants from 750
// on a ×1.6 ladder for all 8 slots and Overdrive halved
// (shoppingList.ts); up for review. A plain object so the worker can patch it
// (--set PRICES.items.rare=700) before the runner loads.

import { roundPrice } from '../../../src/game-engine/constants/economy';
import { TALENT_DEFS } from '../../../src/game-engine/constants/talentTree';
import type { TalentId } from '../../../src/game-engine/constants/talentTree';
import type { ItemRarity } from '../../../src/game-engine/items';

export type PayerKind = 'free' | 'light' | 'heavy';

export interface StockBand {
  fromLevel: number;
  top: ItemRarity;
  rare: number;
  epic: number;
  relicChance: number;
}

export const PRICES = {
  /** Catalog price by rarity: what a repurchase costs. */
  items: { common: 40, uncommon: 385, rare: 575, epic: 1810, relic: 3125 } as Record<ItemRarity, number>,
  /** The weekly stock sells at this share of the catalog price. */
  shopShare: 0.7,
  /**
   * The weekly stock (a stage 2 proposal, the design's 2026-12-02 bands): `size`
   * items, and by the hero's level when it's drawn, the highest rarity allowed,
   * the fewest rares and epics, and the chance of one relic.
   */
  stock: {
    size: 10,
    bands: [
      { fromLevel: 1, top: 'rare', rare: 3, epic: 0, relicChance: 0 },
      { fromLevel: 5, top: 'relic', rare: 3, epic: 2, relicChance: 1 / 3 },
    ] as StockBand[],
    /** After this many weekly stocks in a row with no relic (in a band that can stock one), the next has one. */
    relicAfterDry: 2,
  },
  /** A worn item replaced on a swap sells for this share of its catalog price. */
  sellShare: 0.2,
  /** The 5th, 6th, 7th and 8th slots. */
  slots: [280, 515, 700, 1005],
  /** Each upgrade's price ladder: the nth buy takes the nth step, the last step repeats. */
  upgrades: { enchant: [750, 1200, 1920, 3070, 4915, 7865, 12585, 20135], overdrive: [400, 800, 1600], reroll: [150, 300, 600] },
  /** A talent rank's gold by node height (1 = the foot), the last band for anything higher; top nodes (★) at `top`. */
  talentGold: { byHeight: [25, 50, 100, 175, 275, 400], top: 1500 },
  /** A balanced or light player's talents get this share of the climb's gold (eager has no cap); balanced is the shopping list's share too. */
  talentShare: { balanced: 0.4, light: 0.1 },
  supplies: { health: 60 },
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

export function catalogPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return roundPrice(sheet.items[rarity]);
}

export function shopPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return roundPrice(sheet.items[rarity] * sheet.shopShare);
}

export function sellPrice(rarity: ItemRarity, sheet: PriceSheet = PRICES): number {
  return roundPrice(sheet.items[rarity] * sheet.sellShare);
}

/** The price of the next buy on a ladder with `bought` already bought. */
export function ladderPrice(ladder: number[], bought: number): number {
  return ladder[Math.min(bought, ladder.length - 1)];
}
