// The sim player's spending under the proposed economy (the economy rework
// design; the rules are listed in the stage 0 plan, Task 4). No fixed buying
// order: the player saves for one goal at a time, picked at random. Talents
// follow the player's talent style: eager buys a rank for each point first,
// balanced and light give them the sheet's share of the gold. Gems go to second
// chances, then the looks still to buy (dungeons for a free player; the first
// dungeon, a hero skin and the second dungeon for a payer), then time savers from the pot: a payer's shortcut share of
// its bought gems, or, for a player who buys none, whatever is left above a
// revive and a week of freezes once the looks are bought.

import { createAccount } from '../../../src/game-engine/account';
import type { Account } from '../../../src/game-engine/account';
import { STARTING_GEMS, bossGold } from '../../../src/game-engine/constants/economy';
import type { PouchSize } from '../../../src/game-engine/constants/economy';
import { ITEM_CATALOG } from '../../../src/game-engine/constants/itemCatalog';
import { TUNING } from '../../../src/game-engine/constants/tuning';
import { characterGold } from '../../../src/game-engine/gold';
import { drawStock as engineDrawStock, stockBand as engineStockBand } from '../../../src/game-engine/shop';
import type { ItemRarity } from '../../../src/game-engine/items';
import { activeExpBoost, applyExpBoost, clampHealthToMax } from '../../../src/game-engine/leveling';
import { deeperRootsCount } from '../../../src/game-engine/prestige';
import type { Rng } from '../../../src/game-engine/rng';
import { TALENT_DEFS, isTalentUnlocked, talentMaxRank, talentRank, talentsOpen } from '../../../src/game-engine/talents';
import type { TalentId, TalentShoot } from '../../../src/game-engine/talents';
import type { Character, Habit } from '../../../src/game-engine/types';
import { chooseGear } from '../brain';
import { createLedger, log, sum } from './ledger';
import type { Ledger } from './ledger';
import type { GearSource, Hit, MilestoneId } from './milestones';
import { PRICES, catalogPrice, dealPrice, ladderPrice, nodeHeight, sellPrice, shopPrice, talentGold } from './prices';
import type { PayerKind, PriceSheet, StockBand } from './prices';

export type TalentStyle = 'eager' | 'balanced' | 'light';
/** A time saver bought from the pot. */
export type Shortcut = 'pouch' | 'exp' | 'double-exp' | 'restock';
/** A look or dungeon bought from the account's gems. */
export type Look = 'dungeon' | 'skin';

/** The speed spender's savers, first wanted first. */
export const SPEED_SHORTCUTS: Shortcut[] = ['double-exp', 'exp', 'pouch', 'restock'];
/**
 * The looks a player buys, in order. A free player's gems go to dungeons (the
 * user, 2026-12-03: about 2 by rank V; the third shows whether more fit). A
 * payer buys the first dungeon, a hero skin, then the second dungeon.
 */
const FREE_LOOKS: Look[] = ['dungeon', 'dungeon', 'dungeon'];
const PAYER_LOOKS: Look[] = ['dungeon', 'skin', 'dungeon'];
export type UpgradeId = 'enchant' | 'overdrive' | 'reroll';

/** Where an item sells: the week's stock at full price, the week's stock as a deal, or the catalog. */
export type Place = 'stock' | 'deal' | 'catalog';

export type Goal = { kind: 'slot' | UpgradeId } | { kind: 'item'; itemId: string; from: Place };

/** A week's stock: its items, and those of them sold as deals. */
export interface Stock {
  itemIds: string[];
  deals: string[];
}

export interface GoalWeights {
  slot: number;
  item: number;
  /** Split evenly over enchant, Overdrive and reroll. */
  upgrade: number;
}

export interface Econ {
  payer: PayerKind;
  /** The time savers bought from the pot, first wanted first. */
  shortcuts: Shortcut[];
  /** The looks still to buy, next first. */
  looks: Look[];
  shortcutShare: number;
  talentStyle: TalentStyle;
  goalWeights: GoalWeights;
  account: Account;
  /** Gems for time savers, apart from the account's. */
  shortcutPot: number;
  /** Unspent talent points: one per level gained, kept through prestige. */
  points: number;
  /** Every item ever owned, kept through prestige. */
  catalog: Set<string>;
  /** Where each item held came from, by item id (the latest way it came in). */
  sources: Map<string, GearSource>;
  /** Saving for the prestige price: set once prestige opens while the gold is short, until the hero prestiges. No buys meanwhile. */
  saving: boolean;
  stock: ({ weekKey: string } & Stock) | null;
  climb: number;
  /** The account day the climb began on. */
  climbStart: number;
  /** Upgrades bought this climb, for their ladders. */
  upgrades: Record<UpgradeId, number>;
  revivedThisClimb: boolean;
  frozeThisClimb: boolean;
  restocksToday: number;
  restockDay: number;
  /** Weekly stocks in a row with no relic, in bands that can stock one. */
  dryStocks: number;
  lastPouchDay: Record<PouchSize, number>;
  lastBoughtDay: number;
  goal: Goal | null;
  ledger: Ledger;
  hits: Partial<Record<MilestoneId, Hit>>;
}

const SHOOT_WEIGHTS: [TalentShoot, number][] = [['damage', 0.7], ['tank', 0.15], ['support', 0.15]];
const RARITIES: ItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'relic'];
const UPGRADES: UpgradeId[] = ['enchant', 'overdrive', 'reroll'];
/** The milestone for the nth slot bought (5th to 8th), and for an item of a rarity or better. */
const SLOT_HITS: MilestoneId[] = ['slot-5', 'slot-6', 'slot-7', 'slot-8'];
const ITEM_HITS: [ItemRarity, MilestoneId][] = [['uncommon', 'first-uncommon'], ['rare', 'first-rare'], ['epic', 'first-epic'], ['relic', 'first-relic']];
/** The milestone for wearing an item of a rarity or better, from any source. */
const WORN_HITS: [ItemRarity, MilestoneId][] = [['rare', 'worn-rare'], ['epic', 'worn-epic'], ['relic', 'worn-relic']];
/** How many candidates of a rarity are tried for a wearable one, per place. */
const WEAR_TRIES = 4;
const byId = new Map(ITEM_CATALOG.map((item) => [item.id, item]));

export function createEcon(payer: PayerKind, opts: { shortcuts?: Shortcut[]; shortcutShare?: number; talentStyle?: TalentStyle; goalWeights?: GoalWeights }): Econ {
  const ledger = createLedger();
  const gems = Math.round(STARTING_GEMS * PRICES.freeGemScale.start);
  log(ledger, 1, 1, 'gems', 'earn', 'start', gems);
  return {
    payer,
    shortcuts: opts.shortcuts ?? (payer === 'speed' ? SPEED_SHORTCUTS : ['pouch']),
    looks: payer === 'speed' ? [] : [...(PRICES.boughtGems[payer] > 0 ? PAYER_LOOKS : FREE_LOOKS)],
    shortcutShare: opts.shortcutShare ?? 0.5,
    talentStyle: opts.talentStyle ?? 'balanced',
    goalWeights: opts.goalWeights ?? { slot: 1, item: 1, upgrade: 1 },
    account: { ...createAccount(), gems },
    shortcutPot: 0,
    points: 0,
    catalog: new Set(),
    sources: new Map(),
    saving: false,
    stock: null,
    climb: 1,
    climbStart: 1,
    upgrades: { enchant: 0, overdrive: 0, reroll: 0 },
    revivedThisClimb: false,
    frozeThisClimb: false,
    restocksToday: 0,
    restockDay: 0,
    dryStocks: 0,
    lastPouchDay: { small: 0, large: 0 },
    lastBoughtDay: 0,
    goal: null,
    ledger,
    hits: {},
  };
}

/** Records milestone `id` on account day `day`, the first time only; `from` for a worn milestone. */
export function noteHit(econ: Econ, id: MilestoneId, day: number, from?: GearSource): void {
  if (!econ.hits[id]) econ.hits[id] = { day, climb: econ.climb, climbDay: day - econ.climbStart + 1, ...(from ? { from } : {}) };
}

function pick<T>(options: [T, number][], rng: Rng): T | null {
  const live = options.filter(([, w]) => w > 0);
  const total = live.reduce((s, [, w]) => s + w, 0);
  if (!live.length) return null;
  let roll = rng() * total;
  return live.find(([, w]) => (roll -= w) < 0)?.[0] ?? live[live.length - 1][0];
}

const gold = (character: Character) => characterGold(character);
const withGold = (character: Character, amount: number): Character => ({ ...character, gold: gold(character) + amount });

/** The stock band for a hero's level, on the sim's sheet (the engine's stockBand). */
export function stockBand(level: number, stock: PriceSheet['stock'] = PRICES.stock): StockBand {
  return engineStockBand(level, stock);
}

/** A week's stock, on the sim's sheet: the engine's drawStock, which the game's shop draws with too. */
export function drawStock(character: Character, rng: Rng, stock: PriceSheet['stock'] = PRICES.stock, forceRelic = false, found: ReadonlySet<string> = new Set()): Stock {
  return engineDrawStock(character, rng, stock, forceRelic, found);
}

function wouldWear(character: Character, habits: Habit[], id: string): boolean {
  return chooseGear({ ...character, ownedItemIds: [...character.equippedItemIds, id] }, habits).equippedItemIds.includes(id);
}

/** Where a held item came from ('other' when nothing recorded it). */
export function sourceOf(econ: Econ, id: string): GearSource {
  return econ.sources.get(id) ?? 'other';
}

/** The worn items as `rarity|source`, for the gear a climb ends with. */
export function wornGear(character: Character, econ: Econ): string[] {
  return character.equippedItemIds.filter((id) => byId.has(id)).map((id) => `${byId.get(id)!.rarity}|${sourceOf(econ, id)}`);
}

const NON_RELICS = ITEM_CATALOG.filter((item) => item.rarity !== 'relic').map((item) => item.id);

/** Wears the best set from what the hero owns, adds it all to the catalog (noting when it first holds every non-relic, then every item), notes the first rare, epic and relic worn (with where each came from), and sells each worn item the swap replaced. */
export function wearAndSell(character: Character, habits: Habit[], econ: Econ, day: number): Character {
  for (const id of character.ownedItemIds) econ.catalog.add(id);
  if (NON_RELICS.every((id) => econ.catalog.has(id))) noteHit(econ, 'catalog-gear', day);
  if (econ.catalog.size >= ITEM_CATALOG.length) noteHit(econ, 'catalog-full', day);
  const before = character.equippedItemIds;
  const after = chooseGear(character, habits);
  for (const id of after.equippedItemIds) {
    const rank = byId.has(id) ? RARITIES.indexOf(byId.get(id)!.rarity) : -1;
    for (const [rarity, hit] of WORN_HITS) if (rank >= RARITIES.indexOf(rarity)) noteHit(econ, hit, day, sourceOf(econ, id));
  }
  const sale = before.filter((id) => !after.equippedItemIds.includes(id)).reduce((s, id) => s + (byId.has(id) ? sellPrice(byId.get(id)!.rarity) : 0), 0);
  log(econ.ledger, day, econ.climb, 'gold', 'earn', 'sell', sale);
  return withGold(after, sale);
}

/** Gold coming in: what the last REACH_DAYS days earned. */
const REACH_DAYS = 3;
/** An upgrade is a goal only within the gold held plus this many days of income: no one saves weeks for an enchant. */
const UPGRADE_REACH_DAYS = 7;

/** Gold earned over the `days` days through `day`. */
const recentIncome = (econ: Econ, day: number, days: number) => sum(econ.ledger, { currency: 'gold', flow: 'earn', toDay: day }) - sum(econ.ledger, { currency: 'gold', flow: 'earn', toDay: day - days });

const PLACES: Place[] = ['deal', 'stock', 'catalog'];

/** An item's price at a place. */
const priceAt = (from: Place, rarity: ItemRarity) => (from === 'stock' ? shopPrice(rarity) : from === 'deal' ? dealPrice(rarity) : catalogPrice(rarity));

/** Where the week's stock sells an item: as a deal, at full price, or not at all. */
const stockPlace = (econ: Econ, id: string): Place | null => (!econ.stock?.itemIds.includes(id) ? null : econ.stock.deals.includes(id) ? 'deal' : 'stock');

/** Each item the hero doesn't hold, at the cheapest place selling it (a tie to the earlier in PLACES); the catalog has every item found and every item of PRICES.catalogAll. */
function offers(character: Character, econ: Econ): Map<string, Place> {
  const held = new Set(character.ownedItemIds);
  const stock = econ.stock?.itemIds ?? [];
  const at: Record<Place, string[]> = {
    deal: stock.filter((id) => stockPlace(econ, id) === 'deal'),
    stock: stock.filter((id) => stockPlace(econ, id) === 'stock'),
    catalog: [...econ.catalog, ...ITEM_CATALOG.filter((item) => PRICES.catalogAll.includes(item.rarity)).map((item) => item.id)],
  };
  const best = new Map<string, Place>();
  for (const from of PLACES) {
    for (const id of at[from]) {
      const item = byId.get(id);
      const was = best.get(id);
      if (item && !held.has(id) && (!was || priceAt(from, item.rarity) < priceAt(was, item.rarity))) best.set(id, from);
    }
  }
  return best;
}

/**
 * A wearable item goal, each item at the cheapest place selling it, the
 * cheapest place tried first: the best rarity in reach (the gold held plus
 * about REACH_DAYS days of income), else the best rarity there is, to save for.
 */
function itemGoal(character: Character, habits: Habit[], econ: Econ, day: number): Goal | null {
  const best = [...offers(character, econ)];
  const options: { goal: Goal & { kind: 'item' }; price: number }[] = [];
  for (const rarity of [...RARITIES].reverse()) {
    for (const from of [...PLACES].sort((a, b) => priceAt(a, rarity) - priceAt(b, rarity))) {
      const ids = best.filter(([id, place]) => place === from && byId.get(id)!.rarity === rarity).map(([id]) => id);
      const found = ids.slice(0, WEAR_TRIES).find((id) => wouldWear(character, habits, id));
      if (!found) continue;
      options.push({ goal: { kind: 'item', itemId: found, from }, price: priceAt(from, rarity) });
      break;
    }
  }
  const income = recentIncome(econ, day, REACH_DAYS);
  return (options.find((o) => o.price <= gold(character) + income) ?? options[0])?.goal ?? null;
}

/** The next rank to buy: a shoot by SHOOT_WEIGHTS among those with an open node, then its lowest open node. Null when none is open. */
function nextRank(character: Character, rng: Rng): TalentId | null {
  if (!talentsOpen(character)) return null;
  const open = TALENT_DEFS.filter((def) => isTalentUnlocked(character, def.id) && talentRank(character, def.id) < talentMaxRank(character, def));
  const shoot = pick(SHOOT_WEIGHTS.filter(([s]) => open.some((def) => def.shoot === s)), rng);
  const nodes = open.filter((def) => def.shoot === shoot);
  if (!nodes.length) return null;
  return nodes.reduce((low, def) => (nodeHeight(def.id) < nodeHeight(low.id) ? def : low)).id;
}

function buyRank(character: Character, econ: Econ, id: TalentId, day: number): Character {
  const cost = talentGold(id);
  const def = TALENT_DEFS.find((d) => d.id === id)!;
  const next = clampHealthToMax({ ...withGold(character, -cost), talents: { ...character.talents, [id]: talentRank(character, id) + 1 } });
  econ.points--;
  log(econ.ledger, day, econ.climb, 'gold', 'spend', 'talents', cost);
  if (def.kind === 'top') noteHit(econ, 'first-top-node', day);
  if (deeperRootsCount(next.prestige ?? 0) === 2 && TALENT_DEFS.every((d) => talentRank(next, d.id) >= talentMaxRank(next, d))) noteHit(econ, 'tree-full', day);
  return next;
}

/** Gold a balanced or light player's talents still have this climb (eager: all of it); none while no rank can be bought, so nothing is held back for nothing. */
function talentPot(econ: Econ, character: Character): number {
  const canBuy = econ.points > 0 && talentsOpen(character) && TALENT_DEFS.some((def) => isTalentUnlocked(character, def.id) && talentRank(character, def.id) < talentMaxRank(character, def));
  if (!canBuy) return 0;
  if (econ.talentStyle === 'eager') return gold(character);
  const earned = sum(econ.ledger, { currency: 'gold', flow: 'earn', climb: econ.climb });
  return Math.max(0, PRICES.talentShare[econ.talentStyle] * earned - sum(econ.ledger, { currency: 'gold', key: 'talents', climb: econ.climb }));
}

/** One of the open goals at random by the goal weights; an upgrade only within UPGRADE_REACH_DAYS of income. */
export function pickGoal(character: Character, habits: Habit[], econ: Econ, rng: Rng, day: number): Goal | null {
  const w = econ.goalWeights;
  const options: [Goal, number][] = [];
  if ((character.slotUpgrades ?? 0) < PRICES.slots.length) options.push([{ kind: 'slot' }, w.slot]);
  const item = w.item > 0 ? itemGoal(character, habits, econ, day) : null;
  if (item) options.push([item, w.item]);
  const reach = gold(character) + recentIncome(econ, day, UPGRADE_REACH_DAYS);
  for (const kind of UPGRADES) if (ladderPrice(PRICES.upgrades[kind], econ.upgrades[kind]) <= reach) options.push([{ kind }, w.upgrade / UPGRADES.length]);
  return pick(options, rng);
}

/** A stock or deal item goal whose item left (or changed place) at the weekly turnover goes on as the new stock's first wearable item of the same rarity that sells cheapest there, so the saving isn't lost; otherwise the goal as it was. */
export function retarget(character: Character, habits: Habit[], econ: Econ, goal: Goal): Goal {
  if (goal.kind !== 'item' || goal.from === 'catalog' || stockPlace(econ, goal.itemId) === goal.from) return goal;
  const rarity = byId.get(goal.itemId)!.rarity;
  const best = offers(character, econ);
  const next = econ.stock?.itemIds.find((id) => best.get(id) !== undefined && best.get(id) === stockPlace(econ, id) && byId.get(id)?.rarity === rarity && wouldWear(character, habits, id));
  return next ? { kind: 'item', itemId: next, from: best.get(next)! } : goal;
}

function goalPrice(character: Character, econ: Econ, goal: Goal): number {
  switch (goal.kind) {
    case 'slot': return PRICES.slots[character.slotUpgrades ?? 0];
    case 'item': return priceAt(goal.from, byId.get(goal.itemId)!.rarity);
    default: return ladderPrice(PRICES.upgrades[goal.kind], econ.upgrades[goal.kind]);
  }
}

/** Whether a saved-for goal still stands: the slot still to buy, the item still there and still worth wearing. */
function goalStands(character: Character, habits: Habit[], econ: Econ, goal: Goal): boolean {
  switch (goal.kind) {
    case 'slot': return (character.slotUpgrades ?? 0) < PRICES.slots.length;
    case 'item':
      if (character.ownedItemIds.includes(goal.itemId)) return false;
      if (goal.from !== 'catalog' && stockPlace(econ, goal.itemId) !== goal.from) return false;
      return wouldWear(character, habits, goal.itemId);
    default: return true;
  }
}

function buyGoal(character: Character, habits: Habit[], econ: Econ, goal: Goal, price: number, day: number): Character {
  let next = withGold(character, -price);
  switch (goal.kind) {
    case 'slot': {
      const slots = (character.slotUpgrades ?? 0) + 1;
      next = { ...next, slotUpgrades: slots };
      log(econ.ledger, day, econ.climb, 'gold', 'spend', 'slots', price);
      log(econ.ledger, day, econ.climb, 'count', 'spend', 'slots', 1);
      const slot = SLOT_HITS[slots - 1];
      if (slot) noteHit(econ, slot, day);
      return wearAndSell(next, habits, econ, day);
    }
    case 'item': {
      const key = goal.from === 'stock' ? 'shop' : goal.from;
      log(econ.ledger, day, econ.climb, 'gold', 'spend', key, price);
      log(econ.ledger, day, econ.climb, 'count', 'spend', key, 1);
      econ.sources.set(goal.itemId, key);
      if (econ.stock) econ.stock = { ...econ.stock, itemIds: econ.stock.itemIds.filter((id) => id !== goal.itemId), deals: econ.stock.deals.filter((id) => id !== goal.itemId) };
      const rank = RARITIES.indexOf(byId.get(goal.itemId)!.rarity);
      for (const [rarity, id] of ITEM_HITS) if (rank >= RARITIES.indexOf(rarity)) noteHit(econ, id, day);
      return wearAndSell({ ...next, ownedItemIds: [...next.ownedItemIds, goal.itemId] }, habits, econ, day);
    }
    default:
      econ.upgrades[goal.kind]++;
      log(econ.ledger, day, econ.climb, 'gold', 'spend', 'upgrades', price);
      log(econ.ledger, day, econ.climb, 'count', 'spend', 'upgrades', 1);
      log(econ.ledger, day, econ.climb, 'count', 'spend', goal.kind, 1);
      return next;
  }
}

function spendPot(econ: Econ, gems: number, key: Shortcut, day: number): boolean {
  if (econ.shortcutPot < gems) return false;
  econ.shortcutPot -= gems;
  log(econ.ledger, day, econ.climb, 'gems', 'spend', key, gems);
  return true;
}

/**
 * A day's gold: the week's stock (and a restock, for the restock shortcut),
 * the ranks the talent style's share covers, then the goal, bought once the wallet covers it
 * (Gold Pouches first, for the pouch shortcut, when it doesn't: the large,
 * then the small if still short, each once every `everyDays`), and the next
 * goal after it. Nothing is bought while saving for the prestige price, though
 * the week's stock still turns over. `day` is the account day, 1-based.
 */
export function spendGold(character: Character, habits: Habit[], econ: Econ, bossIndex: number, day: number, weekKey: string, rng: Rng): Character {
  if (econ.stock?.weekKey !== weekKey) {
    const relics = stockBand(character.level).relicChance > 0;
    econ.stock = { weekKey, ...drawStock(character, rng, PRICES.stock, relics && econ.dryStocks >= PRICES.stock.relicAfterDry, econ.catalog) };
    econ.dryStocks = !relics || econ.stock.itemIds.some((id) => byId.get(id)!.rarity === 'relic') ? 0 : econ.dryStocks + 1;
  }
  if (econ.restockDay !== day) {
    econ.restockDay = day;
    econ.restocksToday = 0;
  }
  const stockWearable = () => econ.stock!.itemIds.some((id) => !character.ownedItemIds.includes(id) && wouldWear(character, habits, id));
  while (econ.shortcuts.includes('restock') && econ.restocksToday < PRICES.gems.restockCap && !stockWearable() && spendPot(econ, PRICES.gems.restock, 'restock', day)) {
    econ.restocksToday++;
    econ.stock = { weekKey, ...drawStock(character, rng, PRICES.stock, false, econ.catalog) };
  }
  if (econ.saving) return character;

  for (let guard = 0; guard < 50 && econ.points > 0; guard++) {
    const id = nextRank(character, rng);
    if (!id) break;
    const cost = talentGold(id);
    if (gold(character) < cost || talentPot(econ, character) < cost) break;
    character = buyRank(character, econ, id, day);
  }

  for (let guard = 0; guard < 20; guard++) {
    if (econ.goal) econ.goal = retarget(character, habits, econ, econ.goal);
    if (econ.goal && !goalStands(character, habits, econ, econ.goal)) econ.goal = null;
    econ.goal ??= pickGoal(character, habits, econ, rng, day);
    if (!econ.goal) break;
    const price = goalPrice(character, econ, econ.goal);
    const reserve = econ.talentStyle === 'eager' ? 0 : Math.min(gold(character), talentPot(econ, character));
    for (const size of ['large', 'small'] as const) {
      const pouch = PRICES.gems.pouches[size];
      const due = !econ.lastPouchDay[size] || day - econ.lastPouchDay[size] >= PRICES.gems.pouches.everyDays;
      if (gold(character) - reserve >= price || !econ.shortcuts.includes('pouch') || !due || !spendPot(econ, pouch.gems, 'pouch', day)) continue;
      econ.lastPouchDay[size] = day;
      const pouchGold = Math.round(pouch.bossKills * bossGold(bossIndex));
      log(econ.ledger, day, econ.climb, 'gold', 'earn', 'pouch', pouchGold);
      character = withGold(character, pouchGold);
    }
    if (gold(character) - reserve < price) break;
    character = buyGoal(character, habits, econ, econ.goal, price, day);
    econ.goal = null;
  }
  return character;
}

function spendAccount(econ: Econ, gems: number, key: 'freeze' | 'skin' | 'dungeon' | 'revive', day: number): void {
  econ.account = { ...econ.account, gems: econ.account.gems - gems };
  log(econ.ledger, day, econ.climb, 'gems', 'spend', key, gems);
}

/** Whether the player buys gems (a payer), rather than playing on free gems alone. */
function buysGems(econ: Econ): boolean {
  return PRICES.boughtGems[econ.payer] > 0;
}

/** Whether to revive on a fall: a gem buyer every fall, anyone else once a climb, while the gems cover it. */
export function wantsRevive(econ: Econ): boolean {
  return econ.account.gems >= PRICES.gems.revive && (buysGems(econ) || !econ.revivedThisClimb);
}

/**
 * A day's gems: a payer's buy (day 1 and every 30 days, the shortcut share to
 * its pot), a week of freezes from climb day 14, then the looks in order, each
 * keeping a revive's worth back. A player who buys no gems, its looks bought,
 * moves what's above a revive and a week of freezes into the pot. Then an EXP
 * boost from the pot when none runs: the first of Double EXP and the EXP
 * Potion on the saver list that the pot covers. `day` is the account day, 1-based.
 */
export function spendGems(character: Character, econ: Econ, day: number, dayKey: string): Character {
  const bought = PRICES.boughtGems[econ.payer];
  if (bought > 0 && (day - 1) % 30 === 0 && econ.lastBoughtDay !== day) {
    econ.lastBoughtDay = day;
    const pot = Math.round(bought * econ.shortcutShare);
    econ.shortcutPot += pot;
    econ.account = { ...econ.account, gems: econ.account.gems + bought - pot };
    log(econ.ledger, day, econ.climb, 'gems', 'earn', 'bought', bought);
  }
  const g = PRICES.gems;
  const freeze = 7 * g.freezePerDay;
  if (!econ.frozeThisClimb && day - econ.climbStart + 1 >= 14 && econ.account.gems >= freeze + g.revive) {
    econ.frozeThisClimb = true;
    spendAccount(econ, freeze, 'freeze', day);
  }
  while (econ.looks.length) {
    const look = econ.looks[0];
    const price = look === 'skin' ? g.heroSkin : g.dungeon;
    if (econ.account.gems < price + g.revive) break;
    spendAccount(econ, price, look, day);
    if (look === 'skin') noteHit(econ, 'first-skin', day);
    else noteHit(econ, econ.hits['first-dungeon'] ? 'second-dungeon' : 'first-dungeon', day);
    econ.looks.shift();
  }
  const spare = econ.account.gems - g.revive - freeze;
  if (!buysGems(econ) && !econ.looks.length && spare > 0) {
    econ.account = { ...econ.account, gems: econ.account.gems - spare };
    econ.shortcutPot += spare;
  }
  if (!activeExpBoost(character, dayKey)) {
    const boost = econ.shortcuts.find((s) => (s === 'double-exp' && econ.shortcutPot >= g.doubleExp) || (s === 'exp' && econ.shortcutPot >= g.expPotion));
    if (boost === 'double-exp' && spendPot(econ, g.doubleExp, 'double-exp', day)) character = applyExpBoost(character, dayKey, TUNING.DOUBLE_EXP_BONUS, TUNING.DOUBLE_EXP_DAYS);
    if (boost === 'exp' && spendPot(econ, g.expPotion, 'exp', day)) character = applyExpBoost(character, dayKey, TUNING.EXP_BOOST_BONUS, TUNING.EXP_BOOST_DAYS);
  }
  return character;
}

/** Spends a revive's gems from the account (the runner revives the hero). */
export function payRevive(econ: Econ, day: number): void {
  econ.revivedThisClimb = true;
  spendAccount(econ, PRICES.gems.revive, 'revive', day);
}
