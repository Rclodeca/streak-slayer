// The proposed price sheet the sim plays (the economy rework design, §5–§10):
// fixed gold prices, gem prices, the free gem scale and the payers' bought
// gems. Draft numbers until stage 0's tables are reviewed. A plain object so
// the worker can patch it (--set PRICES.items.rare=700) before the runner loads.

import { roundPrice } from '../../../src/game-engine/constants/economy';
import { TALENT_DEFS } from '../../../src/game-engine/constants/talentTree';
import type { TalentId } from '../../../src/game-engine/constants/talentTree';
import type { ItemRarity } from '../../../src/game-engine/items';

export type PayerKind = 'free' | 'light' | 'heavy';

export const PRICES = {
  /** Catalog price by rarity: what a repurchase costs. */
  items: { common: 50, uncommon: 150, rare: 600, epic: 2500, relic: 8000 } as Record<ItemRarity, number>,
  /** The weekly stock sells at this share of the catalog price. */
  shopShare: 0.6,
  /** A worn item replaced on a swap sells for this share of its catalog price. */
  sellShare: 0.1,
  /** The 5th, 6th, 7th and 8th slots. */
  slots: [300, 800, 2000, 4500],
  /** Each upgrade's price ladder: the nth buy takes the nth step, the last step repeats. */
  upgrades: { enchant: [400, 800, 1600, 3200], overdrive: [1000, 2000, 4000], reroll: [200, 400, 800] },
  /** A talent rank's gold by node height (1 = the foot), the last band for anything higher; top nodes (★) at `top`. */
  talentGold: { byHeight: [50, 100, 200, 350, 550, 800], top: 3000 },
  supplies: { health: 60 },
  gems: {
    pouch: { gems: 15, bossKills: 3 },
    doubleExp: 25,
    restock: 10,
    restockCap: 1,
    revive: 15,
    freezePerDay: 2,
    heroSkin: 120,
    dungeon: 300,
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
