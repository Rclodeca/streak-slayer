// The milestones the economy is paced by (the economy rework design, §9).
// The shopping-list buys are checked by time to afford (shoppingList.ts); the
// rest against time targets for a free player and a payer ("~" read as ±20%).
// "Payer" is the heavy payer; the light payer should land between the two.

export type MilestoneId =
  | 'first-uncommon'
  | 'slot-5'
  | 'first-rare'
  | 'first-epic'
  | 'slot-6'
  | 'slot-7'
  | 'slot-8'
  | 'first-top-node'
  | 'tree-full'
  | 'first-relic'
  | 'worn-rare'
  | 'worn-epic'
  | 'worn-relic'
  | 'first-skin'
  | 'first-dungeon'
  | 'second-dungeon'
  | 'catalog-gear'
  | 'catalog-full';

/** Where a worn item came from: a boss drop, the weekly shop, the catalog, or anything else (a trial, say). */
export type GearSource = 'drop' | 'shop' | 'deal' | 'catalog' | 'other';

/** When a milestone landed: the account's day, the climb (1 = before the first prestige) and the day within that climb, all 1-based; for a worn milestone, where the item came from. */
export interface Hit {
  day: number;
  climb: number;
  climbDay: number;
  from?: GearSource;
}

/** A window of account days; a climb (late = its last third); or a share of the free player's day. */
export type Target = { days: [number, number] } | { climb: number; late?: boolean } | { ofFree: number };

export type Check = 'hit' | 'early' | 'late' | 'missed';

/**
 * Every milestone's name in the report, in report order. "Bought" counts a buy
 * of that rarity or better; "worn" counts the first time one is worn, from any
 * source (drops included).
 */
export const LABELS: Record<MilestoneId, string> = {
  'first-uncommon': 'Uncommon+ bought',
  'slot-5': '5th slot',
  'first-rare': 'Rare+ bought',
  'first-epic': 'Epic+ bought',
  'slot-6': '6th slot',
  'slot-7': '7th slot',
  'slot-8': '8th slot',
  'first-relic': 'Relic bought',
  'worn-rare': 'Rare+ worn',
  'worn-epic': 'Epic+ worn',
  'worn-relic': 'Relic worn',
  'first-top-node': 'First top talent node',
  'tree-full': 'Tree full',
  'first-skin': 'First bought skin',
  'first-dungeon': 'First gem dungeon',
  'second-dungeon': 'Second gem dungeon',
  'catalog-gear': 'Every non-relic found',
  'catalog-full': 'Every item found',
};

/** The time targets for the milestones off the shopping list (the relic is on it too, but keeps its climb target); no `free` for one only payers aim for. */
export const TARGETS: Partial<Record<MilestoneId, { free?: Target; payer: Target; text: [string, string] }>> = {
  'first-top-node': { free: { climb: 2, late: true }, payer: { climb: 1, late: true }, text: ['late climb II', 'late climb I'] },
  'tree-full': { free: { days: [200, 300] }, payer: { climb: 4 }, text: ['~rank V (~day 250)', '~rank IV'] },
  // Moved from climb II (payer late climb I) on 2026-12-02: with all slots, 1–2 Overdrives and rerolls and the prestige price in climb II, the relic is climb III's save.
  'first-relic': { free: { climb: 3 }, payer: { climb: 2 }, text: ['climb III', 'climb II'] },
  // Stage 3's gem targets (the rework design §9; the user, 2026-12-03): a free player's gems buy dungeons, about 2 by rank V; skins are for payers.
  'first-skin': { payer: { days: [1, 1] }, text: ['—', 'day 1'] },
  'first-dungeon': { free: { climb: 2 }, payer: { days: [1, 1] }, text: ['early climb II (~day 35)', 'day 1'] },
  'second-dungeon': { free: { climb: 4 }, payer: { days: [24, 36] }, text: ['climb IV', '~day 30'] },
};

const LATE_FROM = 2 / 3;
const OF_FREE_SLACK = 0.2;

/** How `hit` sits against `target`. `climbLength` is the length of the hit's climb; `freeDay` is the free player's day, for an `ofFree` target. */
export function checkTarget(target: Target, hit: Hit | undefined, climbLength: number, freeDay?: number): Check {
  if (!hit) return 'missed';
  if ('days' in target) {
    const [lo, hi] = target.days;
    return hit.day < lo ? 'early' : hit.day > hi ? 'late' : 'hit';
  }
  if ('climb' in target) {
    if (hit.climb < target.climb) return 'early';
    if (hit.climb > target.climb) return 'late';
    return target.late && hit.climbDay < LATE_FROM * climbLength ? 'early' : 'hit';
  }
  if (freeDay === undefined) return 'missed';
  const aim = target.ofFree * freeDay;
  if (hit.day < aim * (1 - OF_FREE_SLACK)) return 'early';
  return hit.day > aim * (1 + OF_FREE_SLACK) ? 'late' : 'hit';
}

/** Whether the light payer's day sits between the heavy payer's and the free player's (a missing bound is open). */
export function checkBetween(light: number | undefined, free: number | undefined, heavy: number | undefined): 'between' | 'outside' | 'missed' {
  if (light === undefined) return 'missed';
  return light >= (heavy ?? 0) && light <= (free ?? Infinity) ? 'between' : 'outside';
}
