// The proposed price sheet the sim plays (the economy rework design, §5–§10):
// fixed gold prices, gem prices, the free gem scale and the payers' bought
// gems. Tuned in stage 0 (docs/superpowers/specs/2026-12-01-economy-numbers.md);
// 20% sell and 40% balanced talents from 2026-12-02's experiments; stage 3's
// starting gem prices (§10). Every gold price but the talents' now comes from days of income
// (effort.ts, the user's goals of 2026-12-02; a 50-seed run's "To apply"
// line), including the new prestige price. The gold prices the game charges, the
// shop's shares, the weekly stock and the gem prices (but the hero skin's) are
// the engine's (constants/economy.ts), copied in here; a plain object so the
// worker can patch it (--set PRICES.items.rare=700) before the runner loads.

import {
  CATALOG_ALL,
  CATALOG_SHARE,
  DEAL_SHARE,
  DUNGEON_GEMS,
  FREEZE,
  GEM_POTION_PRICES,
  GOLD_POUCHES,
  ITEM_PRICES,
  LOGIN_BONUS,
  PRESTIGE_GOLD,
  RESTOCK_CAP,
  RESTOCK_GEMS,
  REVIVE_GEMS,
  SELL_SHARE,
  SLOT_PRICES,
  TALENT_GOLD,
  TONIC_FLOOR,
  UPGRADE_PRICES,
  WEEKLY_STOCK,
  ladderPrice as engineLadderPrice,
  roundPrice,
} from '../../../src/game-engine/constants/economy';
import { TALENT_DEFS, talentNodeHeight } from '../../../src/game-engine/constants/talentTree';
import type { PouchSize } from '../../../src/game-engine/constants/economy';
import type { TalentId } from '../../../src/game-engine/constants/talentTree';
import type { ItemRarity } from '../../../src/game-engine/items';
import { MAX_PRESTIGE } from '../../../src/game-engine/prestige';
import { talentMaxRank } from '../../../src/game-engine/talents';

/** Who plays: the free player, the speed spender (free, no looks, every gem on time savers), and two payers. */
export type PayerKind = 'free' | 'speed' | 'light' | 'heavy';

export type { StockBand } from '../../../src/game-engine/constants/economy';

export const PRICES = {
  /** Price by rarity, as the weekly stock sells it: the catalog, a deal and a swap's sale each take a share of it. */
  items: { ...ITEM_PRICES } as Record<ItemRarity, number>,
  /**
   * The catalog (the permanent shop: every item found, and every item of
   * `catalogAll`) sells at this share of the price, so a rebuy after prestige
   * never costs more than the first buy (the user's pick of 2026-12-02, after
   * 0.4).
   */
  catalogShare: CATALOG_SHARE as number,
  /** Every item of these rarities is in the catalog, found or not (the user's pick of 2026-12-02). */
  catalogAll: [...CATALOG_ALL] as ItemRarity[],
  /** A deal (an item found before, filling a weekly slot no unfound item can) sells at this share of the price, half the catalog's. */
  dealShare: DEAL_SHARE as number,
  /**
   * The weekly stock (the engine's WEEKLY_STOCK, copied so --set can patch
   * it; the user's steps of 2026-12-02): `size` items, by the hero's level
   * when it's drawn. Level resets at every
   * prestige, so each climb starts over at the first step; relics open in
   * climb II (level 30 of 45, about day 24; the user's pick of 2026-12-02,
   * after 40), so a payer's first relic can come in climb II and a free
   * player's in climb III.
   */
  stock: structuredClone(WEEKLY_STOCK),
  /** A worn item replaced on a swap sells for this share of its price. */
  sellShare: SELL_SHARE as number,
  /** The 5th, 6th, 7th and 8th slots. */
  slots: [...SLOT_PRICES] as number[],
  /** Each upgrade's price ladder: the nth buy takes the nth step, the last step repeats. */
  upgrades: { enchant: [...UPGRADE_PRICES.enchant] as number[], overdrive: [...UPGRADE_PRICES.overdrive] as number[], reroll: [...UPGRADE_PRICES.reroll] as number[] },
  /** A talent rank's gold by node height (1 = the foot), the last band for anything higher; top nodes (★) at `top`. */
  talentGold: { byHeight: [...TALENT_GOLD.byHeight] as number[], top: TALENT_GOLD.top as number },
  /** A balanced or light player's talents get this share of the climb's gold (eager has no cap); balanced is the shopping list's share too. */
  talentShare: { balanced: 0.4, light: 0.1 },
  /** The Health Potion's floor: a run pays the engine's tonicPrice at the boss up now, never under this. */
  supplies: { health: TONIC_FLOOR as number },
  /**
   * Gold to prestige, by rank taken (the 1st prestige takes the 1st step; the
   * last repeats). Paid from the climb's gold, the rest wiped as before. The
   * user's idea (2026-12-02, "maybe 1k"), rising so every prestige is a short
   * save: ~4½ days of climb I's gold to ~7 of climb V's. Steps 2–5 from days
   * of income; the first kept at the user's 1,000 (the days give ~900).
   */
  prestige: [...PRESTIGE_GOLD] as number[],
  /**
   * Stage 3's gem prices (the rework design §10), set from the gem sim
   * (2026-12-03) and now the engine's: each time saver priced against its own
   * effect, the second chances cheap. The hero skin is still the sim's own.
   */
  gems: {
    /** Gold Pouches: `gems` for `bossKills` boss kills of gold, each at most once every `everyDays` days. */
    pouches: { small: { ...GOLD_POUCHES.small }, large: { ...GOLD_POUCHES.large }, everyDays: 1 } as Record<PouchSize, { gems: number; bossKills: number }> & { everyDays: number },
    /** The EXP Potion (+25% EXP, 3 days) and Double EXP (+50%, 3 days); one boost at a time. */
    expPotion: GEM_POTION_PRICES.exp as number,
    doubleExp: GEM_POTION_PRICES['double-exp'] as number,
    restock: RESTOCK_GEMS as number,
    restockCap: RESTOCK_CAP as number,
    /** Flat, on every death. */
    revive: REVIVE_GEMS as number,
    freezePerDay: FREEZE.gemsPerDay,
    heroSkin: 280,
    /** A free player's gems buy about 2 by rank V at 200 (the gem sim, 2026-12-03; 150 gave about 3). */
    dungeon: DUNGEON_GEMS as number,
    /** The login bonus: `gems` for every `everyDays` days logged in (a missed day pauses the count). */
    login: { ...LOGIN_BONUS } as { gems: number; everyDays: number },
  },
  /** Scales each free gem source, for setting the cut. */
  freeGemScale: { start: 1, levels: 1, trials: 1, prestige: 1, login: 1 },
  /** Gems bought on day 1 and every 30 days after. The speed spender buys none, like the free player. */
  boughtGems: { free: 0, speed: 0, light: 125, heavy: 500 } as Record<PayerKind, number>,
};

export type PriceSheet = typeof PRICES;

/** A node's height on its shoot (the engine's talentNodeHeight). */
export const nodeHeight = talentNodeHeight;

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

/** The price of the next buy on a ladder with `bought` already bought (the engine's). */
export const ladderPrice = engineLadderPrice;
