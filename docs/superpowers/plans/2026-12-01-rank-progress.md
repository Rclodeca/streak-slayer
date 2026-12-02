# Rank Progress Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the user prefers inline execution) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ranks become checkpoints that come sooner (3/10/20/30/50/100/200/300), and a miss costs 25% of a hidden per-skill rank progress instead of nothing, while the streak stays accurate.

**Architecture:** A new optional `Habit.rankProgress` climbs +1 per completion and is cut to 75% (floored, never below the current rank's line) on a miss. `rank` stays stored and never drops. All the maths lives in `src/game-engine/streaks.ts`; the saves migration and the stats modal read it.

**Tech Stack:** Vue 3, Pinia, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-01-rank-progress-design.md`

## Global Constraints

- Daily rank lines: `[3, 10, 20, 30, 50, 100, 200, 300]`. Weekly: `[3, 6, 10, 16, 25, 40, 65, 100]`.
- A miss keeps `floor(progress * 0.75)`, never below the current rank's line. Rank never drops. `streakCount` still resets to 0.
- `rankProgress` is optional on `Habit` so old saves load; every reader goes through `rankProgressOf`.
- Overdrive uses change neither streak nor progress.
- Milestone EXP (`MILESTONES`, `MILESTONE_EXP`), `RANK_BONUS`, `STREAK_BONUS` and boss scaling are not touched.
- Work on `main`, one commit per task, do not push.
- Baseline note: two `HabitList.spec` hint tests are flaky; rerun before chasing them.

## Review Focus

- A miss exactly at a rank line loses nothing (rank V at progress 50 stays 50).
- Odd numbers floor: progress 45 at rank IV (line 30) becomes 33; rank 0 progress 1 becomes 0.
- Past the top rank: rank VIII at progress 400 misses to 300; the modal bar stays 100% with no "at" caption.
- A habit with no `rankProgress` (old save, tests, `src/dev/screenFrame.ts`) behaves as `max(streakCount, line of rank)`; migrating twice changes nothing.
- A saved skill whose streak already earns several new ranks jumps straight to the highest.
- A weekly uses the weekly table in every one of these.

---

### Task 1: Rank table and engine

**Files:**
- Modify: `src/game-engine/constants/tuning.ts:57-72`
- Modify: `src/game-engine/types.ts:450`
- Modify: `src/game-engine/streaks.ts`
- Modify: `src/game-engine/index.ts:97-106`
- Modify: `src/store/highScoreStore.ts:11,95`
- Test: `src/game-engine/streaks.spec.ts`, `src/game-engine/combat.spec.ts:876`

**Interfaces:**
- Produces, all in `streaks.ts` and re-exported from `src/game-engine/index.ts`:
  - `rankForProgress(progress: number, period: Period): number` (the renamed `rankForStreak`; same counting, new table)
  - `rankLine(rank: number, period: Period): number` (0 for rank 0, else `RANK_MILESTONES[period][rank - 1]`; a rank past the table reads as the last line)
  - `rankProgressOf(habit: Habit): number` = `max(habit.rankProgress ?? habit.streakCount, rankLine(habit.rank ?? 0, habit.period))`
  - `nextRankMilestone` unchanged in signature.
  - `completeHabitStreak` and `resetHabitStreak` keep their signatures.
- Produces in `TUNING`: `RANK_PROGRESS_MISS_LOSS: 0.25`. `RANK_MILESTONES` takes the new tables.
- Produces on `Habit`: `rankProgress?: number`.

- [ ] **Step 1: Write the failing tests** in `src/game-engine/streaks.spec.ts`, replacing the `skill ranks` assertions that depend on the old table and adding:
  - `rankForProgress`: `[2,3,9,10,299,300,9999]` daily gives `[0,1,1,2,7,8,8]`; weekly `[2,3,5,6,100]` gives `[0,1,1,2,8]`.
  - `rankLine`: `(0,'daily')` 0, `(1,'daily')` 3, `(4,'daily')` 30, `(8,'daily')` 300, `(3,'weekly')` 10.
  - `nextRankMilestone`: `(0,'daily')` 3, `(5,'daily')` 100, `(2,'weekly')` 10, `(8,'daily')` undefined.
  - `rankProgressOf`: no field and streak 7 gives 7; `rank: 4, streakCount: 0` gives 30; `rankProgress: 40, rank: 4` gives 40.
  - `completeHabitStreak` adds 1 to progress and ranks up at the line: `{rank: 0, rankProgress: 2}` gives rank 1 and progress 3; `{rank: 3, rankProgress: 49}` gives rank 5 at 50; `{period: 'weekly', rankProgress: 2}` gives rank 1; `{rank: 8, rankProgress: 599}` stays rank 8.
  - Progress and streak move independently: `{streakCount: 0, rank: 4, rankProgress: 37}` after one completion has `streakCount` 1 and `rankProgress` 38.
  - `resetHabitStreak`: `{streakCount: 40, rank: 4, rankProgress: 40}` gives `{streakCount: 0, rank: 4, rankProgress: 30}`; progress 45 at rank 4 gives 33; `{rank: 5, rankProgress: 52}` gives 50; `{rank: 0, rankProgress: 1}` gives 0; `{rank: 8, rankProgress: 400}` gives 300; a weekly `{rank: 3, rankProgress: 14}` gives 10 (floor of 10.5 is 10, line is 10). A habit with no `rankProgress` and streak 40, rank 0 gives progress 30.
  - Keep the existing "a miss resets the streak but never the rank" intent and the `rankMultiplier` cases (they read `rank` and `streakCount`, so they hold).
  Also in `src/game-engine/combat.spec.ts:876`, extend "Overdrive never bumps the streak or the rank" with `expect(result.updatedHabit.rankProgress).toBe(habit.rankProgress)`, giving that habit a `rankProgress`.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/game-engine/streaks.spec.ts src/game-engine/combat.spec.ts`
Expected: FAIL (missing exports `rankForProgress`, `rankLine`, `rankProgressOf`).

- [ ] **Step 3: Implement.** In `tuning.ts` set `RANK_MILESTONES` to the tables above, update its comment (ranks are checkpoints; progress, not streak, reaches them) and add `RANK_PROGRESS_MISS_LOSS: 0.25` beside `RANK_BONUS`. Add `rankProgress?: number` to `Habit` with a comment and fix the `rank?` comment to say earned at progress lines. In `streaks.ts` add `rankLine` and `rankProgressOf`, rename `rankForStreak` to `rankForProgress`, and rewrite `completeHabitStreak` (progress = `rankProgressOf(habit) + 1`, rank = `max(habit.rank ?? 0, rankForProgress(progress, period))`) and `resetHabitStreak` (`streakCount: 0`, `rankProgress: max(rankLine(rank), floor(progress * (1 - RANK_PROGRESS_MISS_LOSS)))`). Update the docs comments on both. `MILESTONE_EXP` logic stays on `streakCount`. Update the `index.ts` exports and the `highScoreStore.ts` import and call (`runHabitRank` uses `rankForProgress`, comment updated).

- [ ] **Step 4: Run the whole suite**

Run: `npx vitest run`
Expected: `streaks.spec.ts` and `combat.spec.ts` pass. Other specs that assert the old thresholds (streaks of 10/20/30/50 earning ranks, boss or sim snapshots, `highScoreStore` older-run ranks) fail; update each to the new table, changing the expected numbers only, not what is tested. If the failing set looks like more than a handful of assertions, stop and report before editing further.

- [ ] **Step 5: Commit**

```bash
git add src/game-engine src/store/highScoreStore.ts
git commit -m "Make ranks checkpoints at 3/10/20/30/50/100/200/300 with a rank progress a miss cuts by 25%"
```

### Task 2: Saves migration

**Files:**
- Modify: `src/game-engine/streaks.ts` (`migrateHabitRank`)
- Modify: `src/store/habitStore.ts:11-19` (doc comment only)
- Test: `src/game-engine/streaks.spec.ts`, `src/store/habitStore.spec.ts`

**Interfaces:**
- Consumes: `rankLine`, `rankForProgress`, `rankProgressOf` from Task 1.
- Produces: `migrateHabitRank(habit: Habit): Habit`. A habit with `rankProgress !== undefined` comes back as the same object. Otherwise it returns a copy with `rankProgress = max(streakCount, rankLine(habit.rank ?? 0))` and `rank = max(habit.rank ?? 0, rankForProgress(rankProgress))`.

- [ ] **Step 1: Write the failing tests.** In `streaks.spec.ts` replace the old migrate test: a habit with no rank and streak 34 gives rank 4, progress 34; a weekly with no rank and streak 12 gives rank 3, progress 12; `{rank: 4, streakCount: 0}` gives rank 4, progress 30; `{rank: 2, streakCount: 25}` gives rank 3 (old rank 2 on the new table), progress 25; a habit whose streak 120 earns six ranks gets rank 6; a habit with `rankProgress: 5` comes back `toBe` the same object; migrating a migrated habit returns the same object. In `habitStore.spec.ts` add one test that `initFromSave` of a habit with no `rankProgress` loads with one.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/game-engine/streaks.spec.ts src/store/habitStore.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `migrateHabitRank`** as specified in Interfaces; update its doc comment and the `initFromSave` comment ("giving a habit from before rank progress its progress and the ranks it earns").

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run src/game-engine src/store`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/game-engine/streaks.ts src/game-engine/streaks.spec.ts src/store
git commit -m "Give saved skills a rank progress and the ranks it earns on the new table"
```

### Task 3: Stats modal shows rank progress

**Files:**
- Modify: `src/components/habits/HabitStatsModal.vue:66-73,164-174`
- Test: `src/components/habits/HabitStatsModal.spec.ts:101-152`

**Interfaces:**
- Consumes: `rankProgressOf(habit)` and `nextRankMilestone` from `../../game-engine`.
- Produces: the `.rank-bar i` width is `min(100, progress * 100 / next)` (100 with no next rank), and the left `.rank-caption` span reads `{progress}{unit}`. The Streak line in the multiplier list still shows `streakCount`.

- [ ] **Step 1: Write the failing tests** in the `rank and sum` block, replacing the old numbers:
  - Ranked daily: `{rank: 5, rankProgress: 75, streakCount: 12}`: caption contains `75` and `VI at 100`, bar width `75%`, Rank row `×6.0`, Streak row `×1.02` (1 + 5 + 0.12 is 6.12, over 6).
  - A miss shows: `{rank: 4, rankProgress: 30, streakCount: 0}`: bar `60%`, caption contains `V at 50`, the Streak note reads `0`.
  - Weekly `{rank: 2, rankProgress: 9, streakCount: 9}`: caption contains `9 wk` and `III at 10 wk`.
  - Unranked `{rank: 0, streakCount: 1}` (no `rankProgress`): caption contains `I at 3`; Rank row `—`.
  - Rank VIII `{rank: 8, rankProgress: 400}`: bar `100%`, no ` at ` in the caption.

- [ ] **Step 2: Run to verify they fail**

Run: `npx vitest run src/components/habits/HabitStatsModal.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement.** Add `const rankProgress = computed(() => rankProgressOf(props.habit))`, use it in `rankBarPct` and the left caption span, and update the comment above the rank block ("the rank's progress toward the next one").

- [ ] **Step 4: Run to verify they pass**

Run: `npx vitest run src/components/habits`
Expected: PASS (rerun once if only the known flaky `HabitList.spec` hint tests fail).

- [ ] **Step 5: Commit**

```bash
git add src/components/habits
git commit -m "Show rank progress, not the streak, on the stats modal's rank bar"
```

### Task 4: Wrap up

**Files:**
- Modify: `docs/todo.md` (the "Rank progress rework" line)

- [ ] **Step 1: Update the todo line** to say the rework is built (date 2026-12-01) and leave only the open work: run `npm run sim` and retune boss HP, since every rank now comes sooner.

- [ ] **Step 2: Run the full checks**

Run: `npx vitest run && npm run lint && npm run build`
Expected: all pass (rerun once for the flaky hint tests only).

- [ ] **Step 3: Commit**

```bash
git add docs/todo.md
git commit -m "Mark the rank progress rework built; the sim and boss retune stay open"
```
