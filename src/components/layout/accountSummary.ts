import { MAX_PRESTIGE, prestigeMark } from '../../game-engine';
import type { Habit, HeroClass } from '../../game-engine';
import { runHero } from '../../store/highScoreStore';
import type { HighScoreRun } from '../../store/highScoreStore';

// What the menu's Account page shows across every prestige
// (docs/superpowers/specs/2026-12-09-main-menu-account-design.md). Each prestige
// records its run with the rank it earned, so the hero who made it played at one
// below: that is the pedestal they stand on, 0 to IV. The hero now is never one.

export interface PastHero {
  pedestal: number;
  name: string;
  heroClass: HeroClass;
  level: number;
  bossIndex: number;
  daysLived: number;
}

/** The past heroes by the prestige they played at: always MAX_PRESTIGE places, null where none stood. Of two runs for one place, the later. */
export function pastHeroes(runs: readonly HighScoreRun[]): (PastHero | null)[] {
  const places: (HighScoreRun | null)[] = Array.from({ length: MAX_PRESTIGE }, () => null);
  for (const run of runs) {
    const pedestal = (run.prestige ?? 0) - 1;
    if (pedestal < 0 || pedestal >= MAX_PRESTIGE) continue;
    const held = places[pedestal];
    if (!held || run.endedDayKey > held.endedDayKey) places[pedestal] = run;
  }
  return places.map((run, pedestal) => {
    if (!run) return null;
    const { name, heroClass } = runHero(run);
    return { pedestal, name, heroClass, level: run.level, bossIndex: run.bossIndex, daysLived: run.daysLived };
  });
}

/** Every level the account's heroes reached: the past heroes' and the hero now. Levels lost to a death don't count. */
export function accountLevel(runs: readonly HighScoreRun[], currentLevel: number): number {
  return pastHeroes(runs).reduce((sum, hero) => sum + (hero?.level ?? 0), currentLevel);
}

/** The highest-ranked habits, the longer streak first on a tie; unranked ones never. */
export function topHabits(habits: readonly Habit[], count = 3): Habit[] {
  return habits
    .filter((habit) => (habit.rank ?? 0) > 0)
    .sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0) || b.streakCount - a.streakCount)
    .slice(0, count);
}

const WALL_ROW = 5;
const WALL_SHIELDS = 10;

/**
 * The Dungeons wall: the slain kings on shields, five to a row, at most ten
 * (past ten, nine and a +N in the last place). Empty shields fill out the row
 * the kings end on, a whole row with none, so it never reads as "out of".
 */
export function kingWall<T>(kings: readonly T[]): { shown: T[]; empties: number; more: number } {
  const n = kings.length;
  if (n > WALL_SHIELDS) return { shown: kings.slice(0, WALL_SHIELDS - 1), empties: 0, more: n - (WALL_SHIELDS - 1) };
  return { shown: [...kings], empties: n === 0 ? WALL_ROW : (WALL_ROW - (n % WALL_ROW)) % WALL_ROW, more: 0 };
}

export type PrestigeTier ='none' | 'rare' | 'epic' | 'relic';

/** The colour a prestige rank wears: its rarity, or plain grey before the first. */
export function prestigeTier(rank: number): PrestigeTier {
  const rarity = prestigeMark(rank)?.rarity;
  return rarity === 'rare' || rarity === 'epic' || rarity === 'relic' ? rarity : 'none';
}

// Each tier's colour and its dark, as the rarity plates wear them on the night stage.
const TIER_COLOURS: Record<PrestigeTier, [string, string]> = {
  none: ['#8384a0', '#2c2c47'],
  rare: ['#5f95e6', '#1f3c70'],
  epic: ['#b57be8', '#4a2a70'],
  relic: ['#f58a35', '#6a3410'],
};

/** The --c and --d custom properties a prestige rank's banner, plate or rim is dyed with. */
export function tierStyle(rank: number): Record<'--c' | '--d', string> {
  const [c, d] = TIER_COLOURS[prestigeTier(rank)];
  return { '--c': c, '--d': d };
}
