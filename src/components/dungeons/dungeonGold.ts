import { bossGold } from '../../game-engine';
import { TUNING } from '../../game-engine/constants/tuning';

/** What boss `slot` pays when the run started at power `start`: 2x on its first kill on the account, 1x once beaten (see dungeonGold). */
export function rowGold(start: number, slot: number, firstBeaten: readonly number[]): number {
  return (firstBeaten.includes(slot) ? 1 : TUNING.DUNGEONS.FIRST_GOLD_FACTOR) * bossGold(start + slot);
}

/** The gold of bosses 0 to `count - 1`. */
export function goldThrough(start: number, count: number, firstBeaten: readonly number[]): number {
  let sum = 0;
  for (let slot = 0; slot < count; slot++) sum += rowGold(start, slot, firstBeaten);
  return sum;
}
