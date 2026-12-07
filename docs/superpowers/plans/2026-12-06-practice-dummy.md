# Practice Dummy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fresh save's first boss is a one-hit Practice Dummy that levels the hero to 2; then the Tasks tab gets a dot and a one-time add-a-task spotlight.

**Architecture:** A `dummy?: true` flag on `Boss` at power index 1. The engine branches on it in `completeHabit` (any check kills) and `resolveBossDefeatIfDead` (EXP to level 2, then a normal boss 1). The UI branches on it for name, number and sprite. The hint is a new `addTask` id in `hintStore`, shown by `QuestSection` with `SpotlightHint`.

**Tech Stack:** Vue 3, Pinia, vitest, TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-06-practice-dummy-design.md`

## Global Constraints

- Copy, verbatim: name `Practice Dummy`; hint title `Swear a task`, text `Add something you need to do.`, rules `Done by its deadline, it gives EXP.`, action `Got it`.
- Dummy: `maxHealth`/`health` 50, attacks/armor/magicResist/lifestealPct 0, no skills, `index` 1.
- Build on main; stage only this plan's hunks (other sessions edit live). Push only when asked.
- The 28 level-gate test failures before this plan are known; compare against `baseline.txt` in the scratchpad, don't fix them here.

## Review Focus

- A heal-type first habit must still kill the dummy (resolveCompletion's heal branch never touches the boss).
- Reloading with the dummy up must keep it a dummy (load-time migrations are flag-gated no-ops on a fresh character; covered by the store test).
- A missed habit or a given-in bad habit while the dummy is up deals 0 and can't kill the hero.
- The Tasks hint must not show over the level-up popup on desktop, where Tasks opens the moment Onward is tapped.
- An existing player with Tasks already open must never see the dot or the hint.

---

### Task 1: The dummy in the engine

**Files:**
- Modify: `src/game-engine/types.ts` (Boss), `src/game-engine/boss.ts`, `src/game-engine/combat.ts`, `src/store/bossStore.ts`
- Test: `src/game-engine/practiceDummy.spec.ts` (new), `src/store/bossStore` cases inside it via a fresh pinia

**Interfaces:**
- Produces: `Boss.dummy?: true`; `PRACTICE_DUMMY_HEALTH = 50`; `makePracticeDummy(): Boss`; `bossName(boss: Pick<Boss, 'personality' | 'dummy'>): string` (`'Practice Dummy'` or `PERSONALITY_NAME[personality]`), all exported from `game-engine`.

- [ ] **Step 1: Failing tests** in `practiceDummy.spec.ts`:
  - `makePracticeDummy()` → `{ index: 1, dummy: true, maxHealth: 50, health: 50, physicalAttack: 0, magicAttack: 0, armor: 0, magicResist: 0, lifestealPct: 0 }`, no `skills`.
  - `completeHabit` on the dummy with a physical habit, a magic habit and a healing habit each returns `boss.health === 0` and `damageDealt > 0`.
  - `resolveBossDefeatIfDead` on a slain dummy for a level-1 hero with some EXP: `defeated`, `level === 2`, `exp === 0`, `goldReward === 0`, `itemsDropped` empty, next boss `index === 1`, no `dummy`, `bossNumber === 1`.
  - `missHabit` against the dummy leaves `currentHealth` unchanged.
  - `bossName(makePracticeDummy()) === 'Practice Dummy'`; `bossName({ personality: 'tank' }) === 'Colossus'`.
  - `useBossStore().initFromSave(null, rng)` gives a dummy; `initFromSave(savedBoss, rng)` keeps the saved boss.
- [ ] **Step 2: Run** `npx vitest run src/game-engine/practiceDummy.spec.ts` — Expected: FAIL (exports missing).
- [ ] **Step 3: Implement.** `makePracticeDummy` in boss.ts (personality `'balanced'`, `art` 0). In `completeHabit`, after the breakpoints, a dummy boss ends at health 0 and `damageDealt` at least its health before the hit. In `resolveBossDefeatIfDead`, a slain dummy takes its own branch: EXP `expToNextLevel(level) - exp` (min 0) through `addExpAndResolveLevelUps`, no gold/drops/heals, next boss `generateBoss(1, rng, undefined, bossAttackAnchorHealth(1, health, level))`. `bossStore.initFromSave(null)` uses `makePracticeDummy()`.
- [ ] **Step 4: Run** the new spec plus `boss.spec`, `combat.spec`, `store/index.spec` — Expected: new spec PASS; any old test that assumed a fresh save starts on a generated boss is updated to the dummy with a comment.
- [ ] **Step 5: Commit** `Practice dummy: a fresh save's first boss, killed by any check, EXP to level 2`.

### Task 2: Art and the dummy on screen

**Files:**
- Modify: `scripts/boss-art/families.json`, `src/components/boss/bossSprites.ts`, `src/components/boss/BossPanel.vue`, `src/components/boss/BossBar.vue`, `src/components/fight/FightStage.vue`
- Create: `public/sprites/bosses/dummy/1.png`, `1@3x.png` (built)
- Test: `src/components/boss/bossSprites.spec.ts`, `src/components/boss/BossPanel.spec.ts`

**Interfaces:**
- Consumes: `bossName`, `Boss.dummy` from Task 1.
- Produces: `bossSprite(boss)` returns `'bosses/dummy/1'` for a dummy; BossBar's `bossIndex` prop becomes `number | null` (null hides the number).

- [ ] **Step 1: Failing tests:** `bossSprite(makePracticeDummy()) === 'bosses/dummy/1'`; BossPanel with the dummy shows `Practice Dummy` and no `#1`.
- [ ] **Step 2: Run** both specs — Expected: FAIL.
- [ ] **Step 3: Implement.** Add `"dummy": ["2026-12-06-practice-dummy/tile-10.png"]` to families.json and run `npm run boss-art`; `git status public/sprites` must show only the new `dummy/` files. Use `bossName` and hide the number for the dummy in BossPanel (name, slain stamp, details), FightStage→BossBar.
- [ ] **Step 4: Run** both specs and `src/pwaPrecache.spec.ts` — Expected: PASS.
- [ ] **Step 5: Look** at it with `npm run dev` on a fresh save (phone width): the dummy stands on the arena facing left; check that its head clears the purse plate, else add an `ARENA_DROP` entry.
- [ ] **Step 6: Commit** `Practice dummy art (12-06 tile 10, mirrored) and its name on the stage`.

### Task 3: The Tasks dot and spotlight

**Files:**
- Modify: `src/store/hintStore.ts`, `src/store/index.ts`, `src/components/habits/HabitList.vue`, `src/components/quests/QuestSection.vue`, `src/components/layout/TabBar.vue`
- Create: `src/composables/useHintBlockers.ts`
- Test: `src/store/hintStore.spec.ts` (new or existing), `src/components/quests/QuestSection.spec.ts`, `src/components/layout/TabBar.spec.ts`

**Interfaces:**
- Produces: `HintId` adds `'addTask'`; `settle(hasHabits: boolean, questsAlreadyOpen: boolean)`; `useHintBlockers(): ComputedRef<boolean>` (true while any of HabitList's current global popups is up: death, item drop, purse, habit miss, quest miss, boss skill, quest unlock, enchant reveal, service done).

- [ ] **Step 1: Failing tests:**
  - hintStore: nothing stored → `settle(false, false)` leaves `addTask` unseen; a stored record without `addTask` → `settle(true, true)` marks it seen, `settle(true, false)` leaves it unseen; stored `addTask: true` loads seen.
  - TabBar: Tasks open and `addTask` unseen → the Tasks tab has `.tab-new`; seen → none; sealed → lock, no dot.
  - QuestSection: Tasks open, unseen, no popups → a `.spotlight-hint` titled `Swear a task`; tapping the hole opens the `New task` modal and marks seen; `Got it` marks seen and hides it; while `levelUpVisible` would be true (a pending level-up) → no hint; Tasks sealed → no hint.
- [ ] **Step 2: Run** the three specs — Expected: FAIL.
- [ ] **Step 3: Implement.** Move HabitList's global popup list into `useHintBlockers` (HabitList keeps its local `showAddModal`/`openHabitId`). QuestSection shows the hint when `open && !seen.addTask && !blockers && !levelUpVisible && !showAdd && !(isPhone && tab !== 'quests')`. TabBar shows the dot after the due count when `!hintStore.seen.addTask`. `store/index.ts` passes `questsOpen(characterStore.character)` to `settle`.
- [ ] **Step 4: Run** the three specs, HabitList.spec (rerun once if its two known-flaky hint tests fail) — Expected: PASS.
- [ ] **Step 5: Full suite** `npx vitest run` — Expected: only the baseline's failures.
- [ ] **Step 6: Commit** `Tasks tutorial: a dot on the Tasks tab and a one-time add-a-task spotlight`.
