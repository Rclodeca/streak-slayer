// The milestones the economy is paced by, and their time targets for a free
// player and a payer (the economy rework design, §9; "~" read as ±20%).
// "Payer" is the heavy payer; the light payer should land between the two.

export type MilestoneId =
  | 'first-rare'
  | 'first-epic'
  | 'slot-6'
  | 'slot-8'
  | 'first-top-node'
  | 'tree-full'
  | 'first-relic'
  | 'first-skin'
  | 'first-dungeon';

/** When a milestone landed: the account's day, the climb (1 = before the first prestige) and the day within that climb, all 1-based. */
export interface Hit {
  day: number;
  climb: number;
  climbDay: number;
}

/** A window of account days; a climb (late = its last third); or a share of the free player's day. */
export type Target = { days: [number, number] } | { climb: number; late?: boolean } | { ofFree: number };

export type Check = 'hit' | 'early' | 'late' | 'missed';

export const TARGETS: Record<MilestoneId, { label: string; free: Target; payer: Target; text: [string, string] }> = {
  'first-rare': { label: 'First rare from the shop', free: { days: [2, 3] }, payer: { days: [1, 1] }, text: ['climb I, day 2–3', 'day 1'] },
  'first-epic': { label: 'First epic from the shop', free: { days: [8, 12] }, payer: { days: [4, 6] }, text: ['~day 10', '~day 5'] },
  'slot-6': { label: '6th slot', free: { days: [6, 8] }, payer: { ofFree: 0.5 }, text: ['day 7', 'half the time'] },
  'slot-8': { label: '8th slot', free: { days: [20, 30] }, payer: { ofFree: 0.5 }, text: ['~day 25', 'half the time'] },
  'first-top-node': { label: 'First top talent node', free: { climb: 2, late: true }, payer: { climb: 1, late: true }, text: ['late climb II', 'late climb I'] },
  'tree-full': { label: 'Tree full', free: { days: [200, 300] }, payer: { climb: 4 }, text: ['~rank V (~day 250)', '~rank IV'] },
  'first-relic': { label: 'First relic', free: { climb: 2 }, payer: { climb: 1, late: true }, text: ['climb II', 'late climb I'] },
  'first-skin': { label: 'First hero skin', free: { days: [48, 72] }, payer: { days: [1, 1] }, text: ['~day 60', 'day 1'] },
  'first-dungeon': { label: 'First gem dungeon', free: { days: [96, 144] }, payer: { days: [24, 36] }, text: ['~day 120', '~day 30'] },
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
