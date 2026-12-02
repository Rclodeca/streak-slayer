# Rank progress: ranks as checkpoints, a miss costs progress

Approved by the user 2026-12-01. Small change: short design.

## Intent and why

A miss today resets the streak to 0 and, to rank up again, the player climbs from 0. The user wants rank earned sooner (an easy rank 1), and a miss that hurts in proportion to how much was built, without wiping it. The streak must stay honest: it still shows the true run and drops to 0 on a miss.

## Design

- **Rank table.** Daily ranks I-VIII at 3/10/20/30/50/100/200/300 (was 10/20/30/50/100/200/300/500). Weekly ranks at 3/6/10/16/25/40/65/100 (was 3/7/10/17/33/67/100/167). The weekly start of 3 and top of 100 are the user's picks; the middle is my call.
- **Rank is a checkpoint.** It never drops. The damage formula is unchanged (1 + rank bonus + streak bonus).
- **Rank progress.** A new per-skill number, `Habit.rankProgress`. Each completion adds 1. A rank-up happens when progress reaches the next rank line. It is separate from `streakCount`, which keeps its exact meaning.
- **A miss.** `streakCount` goes to 0. Progress becomes `floor(progress * 0.75)` but never below the current rank's line (the line of rank 0 is 0). Example: rank IV (line 30) at progress 40 drops to 30; at 45 to 33; rank V at 52 stays at 50.
- **Overdrive uses** change neither streak nor progress (as today).
- **Display.** The modal's rank bar and its left caption show rank progress instead of the streak. The streak keeps its own line in the multiplier list. The skill row is unchanged.
- **Saves.** A saved skill with no `rankProgress` gets one when loaded: `max(streakCount, line of its rank)`, then its rank is raised to what that progress earns on the new table. It never lowers a rank. A skill with `rankProgress` is left alone.
- **Untouched:** milestone EXP (streak 5/10/20/30/50/100), the streak bonus (1% a day, 3% a week), RANK_BONUS, boss scaling.

## Goals, non-goals, anti-goals

- Goals: rank 1 is easy; a big streak costs more to lose than a small one; a new player is barely hurt; the streak is always accurate.
- Non-goals: retuning boss HP or damage (every rank now comes sooner; run `npm run sim` afterwards, tracked in `docs/todo.md`); changing milestone EXP; a new row on the skill list.
- Anti-goals: any way to save a streak from a miss; a rank that can drop.

## Approaches

1. **A new `rankProgress` field (picked).** Streak untouched, rank a checkpoint, one extra number per skill, one small migration.
2. Reuse `streakCount` as the progress. Rejected: the streak would stop being accurate, which the user ruled out.
3. Derive rank from progress, so rank can fall. Rejected by the user: ranks are checkpoints.

## Consequences to know

- If a player misses every k days, progress settles near 3 x k, so a rank with line L needs runs of about L/3 days between misses (rank V about 17, rank VI about 34, rank VIII about 100). Ranks already earned stay. The user accepted this: it is still far gentler than restarting from 0.
- Every rank arrives sooner, so damage rises across the board. The sim and boss retune come later.

## Left to the builder

Names and tests inside the constraints above; where the helpers sit in `streaks.ts`.
