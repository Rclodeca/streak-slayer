# Economy rework, stage 3 (Gems, the game) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the gem sim's prices into the game, swap the perfect week for the login bonus, and remove the free dungeons.

**Architecture:** Every gem number lives in `src/game-engine/constants/economy.ts` (Double EXP's strength in `TUNING`), and the sim's `PRICES.gems` imports them instead of keeping its own copies, the way stage 2 did for gold. So game and sim can't drift. The login bonus rides on the daily purse: claiming the purse counts the day on `Account.loginDays` and pays `LOGIN_BONUS.gems` on every 7th, so a missed day pauses the count without resetting it. The perfect week code goes entirely, along with the miss-span tracking that only it used. With the free dungeons gone, a prestige rank's `special` becomes optional, and ranks I and III show none (the user's pick, 2026-12-03).

**Tech Stack:** Vue 3, Pinia, TypeScript, SCSS, vitest (`npm run test:unit`), vue-tsc (`npm run build`), the run sim (`npm run sim`).

**Spec:** `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§10 gems, §12 stage 3, §14 stage 3's calls) and `docs/superpowers/specs/2026-12-03-gem-sim-report.md` ("After your picks"). The sim's sheet: `scripts/sim/economy/prices.ts` `PRICES.gems`.

## Global Constraints

- Prices (the sim's sheet, verbatim): Gold Pouch small **25** gems / 1 boss kill, large **45** / 2 kills; EXP Potion **30** (+25%, 3 days, unchanged); Double EXP **80**, **+50%** (`DOUBLE_EXP_BONUS = 0.5`), 3 days, no limit beyond today's 3-day potion window; Restock **15** (cap 1 a day, unchanged); Revive **30**, flat, once per boss; Dungeon **200** (a constant only: dungeons aren't built); Freeze 2 a day (unchanged).
- Login bonus (§10): **2 gems for every 7 days logged in**; the days needn't be in a row, a missed day pauses the count. Logged in = the daily purse claimed that day (§14: "the daily purse's first open"). The count starts at 0 for every save; a perfect week under way is dropped.
- No free dungeons (§10): `FREE_DUNGEONS`, `FREE_DUNGEON_BOSS_GEMS`, `FREE_GEM_SOURCES.dungeonFirstClears` and `Account.freeDungeons` go. Prestige ranks I and III get no special: no special line on the ladder, no special row on the prestige popup or the level-up card. Ranks II, IV (Deeper roots) and V (Mythic skin) are unchanged.
- Out of scope (not asked for this round): skin prices (still 120 / 90 / 150; the sheet's 280 hero skin isn't taken), class change mid-run, gem packs, dungeons themselves.
- Current saves: no refunds and nothing back-dated. A leftover `perfectWeek` or `freeDungeons` on a stored account is ignored, not migrated. A Double EXP boost bought at +100% before the update runs out at +100%.
- UI: mobile first, tap targets ~44px, safe areas respected, nothing behind hover; Pixel-cut look; no `localStorage` outside `src/store/`. Terse in-world text: the purse's line reads `+2  7 days`, never "login bonus".
- Code reads like its neighbours: a plain-English header comment per file, one doc comment per export, short names.
- `vue-tsc -b` checks `src/` (specs too), not `scripts/`; the sim is checked by running it. Sim runs are capped: `perl -e 'alarm 180; exec @ARGV' npm run sim -- …`. Two `HabitList.spec` hint tests are known to flake; rerun them alone first.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage with `git add -A`. Build on `main`. **Ask the user before pushing**, because a push deploys to the 3 players.

## Review Focus

- A save with a Double EXP boost running at +100% from before the update: it still reads as Double EXP (row shows Active, the EXP Potion stays buyable), not as an EXP Potion. (Task 1.)
- A death with 29 gems on hand: the revive button is greyed with `29 / 30`, nothing is spent, and the bar fills to 29/30. (Task 1.)
- The 7th login lands on the first-ever open (auto-claimed, no popup) or on a day the purse popup is closed without tapping: the auto-claim counts the day; an unclaimed purse doesn't, until it's claimed later that day. (Task 2.)
- An old save with `perfectWeek: { spoiled: false }` mid-week: loads fine, pays nothing for that week, and `loginDays` starts at 0. (Task 2.)
- A rank-0 hero reaching level 30: the level-up card's prestige news shows the rank's mark with no special row and no stray icon; the prestige popup still opens (it no longer waits on a special). (Task 3.)

---

## File structure

| File | Job |
|---|---|
| `src/game-engine/constants/economy.ts` | Every gem price; `LOGIN_BONUS`, `DUNGEON_GEMS` added; perfect week and free dungeon constants out |
| `src/game-engine/constants/tuning.ts` | `DOUBLE_EXP_BONUS: 0.5` |
| `src/game-engine/supplies.ts` | Tells the two EXP boosts apart by the potion's bonus, not Double EXP's |
| `src/game-engine/account.ts` | `loginDays`; `claimPurse` counts the day and pays the bonus; `perfectWeek`, `freeDungeons` out |
| `src/game-engine/perfectWeek.ts` (+spec), `src/composables/usePerfectWeek.ts` | Deleted |
| `src/composables/useDailyRollover.ts`, `useMissedSkillsGate.ts` | The perfect week and the miss spans out |
| `src/composables/useDailyPurse.ts`, `src/components/ui/DailyPursePopup.vue` | The purse's gem line is the login bonus |
| `src/store/accountStore.ts`, `activityLogStore.ts`, `src/components/ui/ActivityLog.vue` | Store and log the above |
| `src/game-engine/prestige.ts`, `prestigeRun.ts`, `src/components/talents/prestigeDisplay.ts`, `PrestigeLadder.vue`, `PrestigePopup.vue`, `src/components/ui/LevelUpPopup.vue` | Ranks I and III with no special |
| `scripts/sim/economy/prices.ts` | `PRICES.gems` reads the engine's numbers |

Tests sit next to each file as `*.spec.ts`. Run one with `npx vitest run <path>`.

---

### Task 1: The gem prices

**Files:**
- Modify: `src/game-engine/constants/economy.ts` (`RESTOCK_GEMS`, `GEM_POTION_PRICES`, `GOLD_POUCHES` and its comment, `REVIVE_GEMS`; add `DUNGEON_GEMS`)
- Modify: `src/game-engine/constants/tuning.ts:221-225` (Double EXP's comment and bonus)
- Modify: `src/game-engine/supplies.ts:35-36` (`isDouble`)
- Modify: `scripts/sim/economy/prices.ts` (`PRICES.gems`, the `--set DOUBLE_EXP_BONUS=0.5` note)
- Modify: `src/game-engine/index.ts:218` (export `DUNGEON_GEMS` beside the other prices; the sim imports from `constants/economy` directly, as today)
- Test: `src/game-engine/economy.spec.ts`, `src/game-engine/supplies.spec.ts`

**Interfaces:**
- Produces: `DUNGEON_GEMS = 200`; `GEM_POTION_PRICES = { exp: 30, 'double-exp': 80 }`; `GOLD_POUCHES = { small: { gems: 25, bossKills: 1 }, large: { gems: 45, bossKills: 2 } }`; `RESTOCK_GEMS = 15`; `REVIVE_GEMS = 30`; `TUNING.DOUBLE_EXP_BONUS = 0.5`.

- [ ] **Step 1: Write the failing tests**

In `economy.spec.ts`, replace `prices the gem sinks`:

```ts
it('prices the gem sinks (the gem sim, 2026-12-03)', () => {
  expect(REVIVE_GEMS).toBe(30);
  expect(RESTOCK_GEMS).toBe(15);
  expect(DUNGEON_GEMS).toBe(200);
  expect(GEM_POTION_PRICES).toEqual({ exp: 30, 'double-exp': 80 });
  expect(GOLD_POUCHES).toEqual({ small: { gems: 25, bossKills: 1 }, large: { gems: 45, bossKills: 2 } });
  expect(SKIN_PRICES).toEqual({ hero: 120, home: 90, arena: 90, premium: 150 });
});
```

and set the cover test's numbers for a 30-gem revive: `need` is `180`, spare is `745` (Task 3 changes the spare again when the dungeon gems leave). In `supplies.spec.ts`:

```ts
it('Double EXP is +50% for 3 days at 80 gems', () => {
  expect(TUNING.DOUBLE_EXP_BONUS).toBe(0.5);
  expect(tonicState(makeCharacter(), 'double-exp', DAY, 80)).toMatchObject({ price: 80, currency: 'gems', status: 'buy' });
  expect(tonicState(makeCharacter(), 'double-exp', DAY, 79).status).toBe('short');
});

it('a +100% boost from before the update still reads as Double EXP', () => {
  const old = applyExpBoost(makeCharacter(), DAY, 1, 3);
  expect(tonicState(old, 'double-exp', DAY, 999).status).toBe('active');
  expect(tonicState(old, 'exp', DAY, 999).status).toBe('buy');
});
```

(Use the spec file's existing `makeCharacter` / `DAY` helpers or their equivalents.)

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/game-engine/economy.spec.ts src/game-engine/supplies.spec.ts`
Expected: FAIL on the prices, `DUNGEON_GEMS` missing, and the +100% boost reading as `exp`.

- [ ] **Step 3: Set the prices**

Change the constants to the Interfaces values. Add `/** A dungeon's gem unlock, permanent once bought (the gem sim: 2 by rank V for a free player). Dungeons come later. */ export const DUNGEON_GEMS = 200;`. Rewrite the `GOLD_POUCHES` comment (it no longer matches the sim's old 25-gem pouch). In `supplies.ts`, `isDouble = (bonus) => bonus !== TUNING.EXP_BOOST_BONUS`, so any boost that isn't the potion's (+50% now, +100% from an old save) is Double EXP. Update the `TUNING` comment to say Double EXP is "+50% despite the name".

- [ ] **Step 4: Point the sim at the engine**

In `prices.ts`, `PRICES.gems` takes `pouches` from `GOLD_POUCHES` (keep `everyDays: 1`), `expPotion` / `doubleExp` from `GEM_POTION_PRICES`, `restock` from `RESTOCK_GEMS`, `revive` from `REVIVE_GEMS`, `freezePerDay` from `FREEZE.gemsPerDay`, `dungeon` from `DUNGEON_GEMS`. Keep `heroSkin: 280` as the sim's own number (skins are out of scope). Drop the "still 1 until the game takes it" note. Update the file header's list of what's copied from the engine.

- [ ] **Step 5: Run the tests, the type check, and fix the fallout**

Run: `npm run test:unit && npm run build`
Expected: PASS. Fix the specs that hard-code the old prices, e.g. `useCombatActions.spec.ts:599` (`25 - REVIVE_GEMS` goes negative at 30; give that test enough gems), and any `+100%` text in shop or supplies specs.

- [ ] **Step 6: Check the sim plays the same sheet**

Run: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 20` (the report's baseline run)
Expected: the baseline table matches the report's "With every pick" table (free player's rank V about d279, dungeons d33 / d139), now with no `--set DOUBLE_EXP_BONUS=0.5`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Economy stage 3: the gem sim's prices in the game (Double EXP +50% at 80, EXP Potion 30, pouches 25/45, revive 30, restock 15, dungeon 200); the sim reads them from the engine"
```

---

### Task 2: The login bonus replaces the perfect week

**Files:**
- Modify: `src/game-engine/constants/economy.ts` (`PERFECT_WEEK_GEMS` out, `LOGIN_BONUS` in; `FREE_GEM_SOURCES` comment)
- Modify: `src/game-engine/account.ts` (`loginDays`, `loginBonusDue`, `claimPurse`; `perfectWeek` out)
- Delete: `src/game-engine/perfectWeek.ts`, `src/game-engine/perfectWeek.spec.ts`, `src/composables/usePerfectWeek.ts`
- Modify: `src/game-engine/index.ts:212-213,218`, `src/store/accountStore.ts:50-54` (`settlePerfectWeek` out)
- Modify: `src/composables/useDailyRollover.ts` (the perfect week block, `missSpan`, `SPAN_LOOK_BACK`, the `missWeekKey` / `MissSpan` imports out)
- Modify: `src/composables/useMissedSkillsGate.ts` (`missSpan` on queued items and `queueMiss`, the `release` call out)
- Modify: `src/composables/useDailyPurse.ts`, `src/components/ui/DailyPursePopup.vue`, `src/store/activityLogStore.ts:41-42`, `src/components/ui/ActivityLog.vue:103`
- Test: `src/game-engine/account.spec.ts`, `src/composables/useDailyPurse.spec.ts`, `src/composables/useDailyRollover.spec.ts`

**Interfaces:**
- Produces: `LOGIN_BONUS = { gems: 2, everyDays: 7 }`; `Account.loginDays?: number` (missing = 0); `loginBonusDue(account: Account): boolean`; `claimPurse(account, dayKey): Account | null` now also adds one to `loginDays` and pays `LOGIN_BONUS.gems` when due. `useDailyPurse()` returns `loginGems` (a computed number, 0 or 2) in place of `weekGems`; `noticeWeek` goes. Activity log gem reason `'login'` added; `'perfect-week'` kept only so old entries still read.

- [ ] **Step 1: Write the failing engine tests** (`account.spec.ts`)

```ts
describe('the login bonus', () => {
  it('pays 2 gems on every 7th purse claimed, the days needn't be in a row', () => {
    let account = { ...createAccount(), gems: 0 };
    const days = ['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-09', '2026-12-10'];
    for (const day of days) account = claimPurse(account, day)!;
    expect(account).toMatchObject({ loginDays: 6, gems: 0 });
    expect(loginBonusDue(account)).toBe(true);
    account = claimPurse(account, '2026-12-20')!;
    expect(account).toMatchObject({ loginDays: 7, gems: 2 });
    expect(loginBonusDue(account)).toBe(false);
  });

  it('counts a day once', () => {
    const once = claimPurse(createAccount(), '2026-12-01')!;
    expect(claimPurse(once, '2026-12-01')).toBeNull();
    expect(once.loginDays).toBe(1);
  });

  it('an old save starts the count at 0 and ignores its perfect week', () => {
    const old = { ...createAccount(), perfectWeek: { weekKey: '2026-W49', spoiled: false } } as Account;
    expect(claimPurse(old, '2026-12-03')!.loginDays).toBe(1);
  });
});
```

- [ ] **Step 2: Write the failing purse tests** (`useDailyPurse.spec.ts`)

- `shows +2 on the claim that makes the 7th day`: account at `loginDays: 6`, notice a new day → `loginGems` is `2`; `claim()` → account gems up by 2, and the log's first entry is `{ kind: 'gems', amount: 2, reason: 'login' }`.
- `shows no gem line on other days`: `loginDays: 2` → `loginGems` is `0`, no gems log entry after `claim()`.
- `the first-ever open counts a day`: no habits, no `purseDayKey` → after `notice`, `loginDays` is `1` and no popup is due.

In `useDailyRollover.spec.ts`, delete the perfect week tests (around lines 705–785) and the `missSpan` field in the queued-miss expectation (line 139).

- [ ] **Step 3: Run them to see them fail**

Run: `npx vitest run src/game-engine/account.spec.ts src/composables/useDailyPurse.spec.ts`
Expected: FAIL (`loginBonusDue` not defined, `loginGems` undefined).

- [ ] **Step 4: Build the login bonus**

Add `LOGIN_BONUS` with a doc comment ("the one free source that never runs out", moved from the perfect week's). `FREE_GEM_SOURCES`'s comment now names the login bonus as the repeating one. In `account.ts`, replace the `perfectWeek` field with `loginDays` ("Days the purse was claimed, in a row or not; every LOGIN_BONUS.everyDays-th pays LOGIN_BONUS.gems. Missing = 0."), add `loginBonusDue`, extend `claimPurse`. The store's `claimPurse` keeps returning a boolean.

`useDailyPurse`: `loginGems = computed(() => (due.value && loginBonusDue(accountStore.account) ? LOGIN_BONUS.gems : 0))`, read before the claim; `claim()` logs `{ kind: 'gems', amount, reason: 'login' }` when the claim paid it. Update the header comment's last line. `DailyPursePopup.vue`: the `purse-week` well shows `loginGems` with the label `7 days` (aria-label ``${loginGems} gems, 7 days``); rename the class to `purse-login`, here and in `themes/ashen.scss` if it's styled there. `ActivityLog.vue`: `reason === 'login'` prefixes `7 days `, and `'perfect-week'` keeps its old text.

- [ ] **Step 5: Take the perfect week out**

Delete the three files. Remove from `useDailyRollover.ts` the purse-week block (keep `purse.notice(todayKey)`), the `missSpan` function, `SPAN_LOOK_BACK`, and the third argument to `queueMiss`. Remove from `useMissedSkillsGate.ts` the `missSpan` field, the parameter, the `usePerfectWeek` import and the `release` call, and the perfect week lines in its header comment. Remove the barrel exports, `PERFECT_WEEK_GEMS`, and the store action.

- [ ] **Step 6: Run everything**

Run: `npm run test:unit && npm run build && grep -rn "erfectWeek\|PERFECT_WEEK\|MissSpan\|missWeekKey" src`
Expected: tests and build PASS; the grep finds only the `'perfect-week'` log reason and its comment.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "Economy stage 3: the login bonus (2 gems every 7 days the purse is claimed, a missed day pauses) replaces the perfect week"
```

---

### Task 3: No free dungeons

**Files:**
- Modify: `src/game-engine/constants/economy.ts:180-191` (`FREE_DUNGEONS`, `FREE_DUNGEON_BOSS_GEMS`, `dungeonFirstClears` out)
- Modify: `src/game-engine/prestige.ts:37-52` (`PrestigeSpecial` loses `'dungeon'`, `special` optional, ranks 1 and 3 without one)
- Modify: `src/game-engine/prestigeRun.ts:53-64`, `src/game-engine/account.ts:25-27` (`freeDungeons` out)
- Modify: `src/components/talents/prestigeDisplay.ts:14-20` (ranks 1 and 3 out of `PRESTIGE_SPECIAL_LOOK`; it becomes `Partial<Record<number, PrestigeSpecialLook>>`; the `Castle` import goes)
- Modify: `src/components/talents/PrestigeLadder.vue:64-65`, `PrestigePopup.vue:65,89-99`, `src/components/ui/LevelUpPopup.vue:105,154`
- Test: `src/game-engine/prestige.spec.ts`, `prestigeRun.spec.ts`, `economy.spec.ts`, `src/components/talents/prestigeDisplay.spec.ts`, `PrestigePopup.spec.ts`, `src/components/ui/LevelUpPopup.spec.ts`

**Interfaces:**
- Consumes: nothing from Tasks 1–2 beyond the cover test's numbers in `economy.spec.ts`.
- Produces: `PrestigeRankDef.special?: PrestigeSpecial` where `PrestigeSpecial = 'deeper-roots' | 'mythic-skin'`; `PRESTIGE_SPECIAL_LOOK[1]` and `[3]` are `undefined`.

- [ ] **Step 1: Write the failing tests**

- `prestige.spec.ts:52`: `expect(PRESTIGE_RANKS.map((r) => r.special)).toEqual([undefined, 'deeper-roots', undefined, 'deeper-roots', 'mythic-skin'])`.
- `prestigeRun.spec.ts`: replace the free dungeon test with `rank I pays its gems and nothing else`: `prestigeAccount(createAccount())` has `prestige: 1`, gems up by `PRESTIGE_GEMS`, and no `freeDungeons` key.
- `economy.spec.ts`: `FREE_GEM_SOURCES` equals `{ start: 30, levels: 120, trials: 275, prestige: 400 }` (825 in all), and the cover test's spare is `645`.
- `PrestigePopup.spec.ts:37`: drop `'Free dungeon'` from the parts; add `a rank I prestige shows no special row` (rank 0 hero at level 30: the popup renders, `.prestige-special` absent). Keep a rank II case that still shows `Deeper roots`.
- `LevelUpPopup.spec.ts:113`: the prestige card at rank 0 → 30 shows the rank's mark and no `.level-prestige-special`.
- `prestigeDisplay.spec.ts`: wherever it walks every rank's look, ranks 1 and 3 read `undefined`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/game-engine/prestige.spec.ts src/game-engine/prestigeRun.spec.ts src/game-engine/economy.spec.ts src/components/talents src/components/ui/LevelUpPopup.spec.ts`
Expected: FAIL on the specials, the free gem sources, and the special rows.

- [ ] **Step 3: Take the free dungeons out**

Remove the constants, the field, and the `special === 'dungeon'` branch; `prestigeAccount`'s doc comment reads "plus the new rank's special, if any (every Mythic skin at V; Deeper roots needs nothing stored)". In the three components, render the special only `v-if` the rank has a look: the ladder's `ladder-spec` and `ladder-line` spans, the level-up card's `level-prestige-special` line, and the popup's `prestige-special` block. The popup's root `v-if` drops `look`, so it still opens for ranks I and III. Check the ladder rung still lines up in the Pixel-cut look (`themes/ashen.scss`) with its right side empty; if the rung collapses, keep the right column's width.

- [ ] **Step 4: Run everything and look**

Run: `npm run test:unit && npm run build && grep -rn "reeDungeon\|FREE_DUNGEON\|dungeonFirstClears\|'dungeon'" src`
Expected: PASS; the grep finds nothing in `src` (the sim's own `'dungeon'` ledger key is under `scripts/`).

Open the Talents tab's ladder at phone width (`npm run dev`, debug tools to set level 30) and check ranks I and III read cleanly with no special.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "Economy stage 3: no free dungeons; prestige ranks I and III give their bonuses and gems, no special"
```

---

### Task 4: Docs, then ask about the push

**Files:**
- Modify: `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§14, add "Stage 3's game (built 2026-12-03)")
- Modify: `docs/superpowers/specs/2026-12-03-gem-sim-report.md:220` (the `--set DOUBLE_EXP_BONUS=0.5` line)
- Modify: `docs/todo.md` if it lists any of these items

- [ ] **Step 1: Record what was built**

In §14, a "Stage 3's game (built 2026-12-03)" list: the prices as built; the login bonus counts purse claims (`Account.loginDays`), shown as `+2  7 days` on the purse; old +100% boosts run out as Double EXP; ranks I and III have no special; skins, class change mid-run and gem packs are still open. In the report, replace line 220 with "The game took +50% on 2026-12-03; `--set` is no longer needed." Tick or remove the matching `docs/todo.md` items.

- [ ] **Step 2: Final check**

Run: `npm run test:unit && npm run build`
Expected: PASS (rerun the two flaky `HabitList.spec` hint tests alone if they fail).

- [ ] **Step 3: Commit, then ask**

```bash
git add -A
git commit -m "Economy stage 3: record the game's gem changes in the design and the gem sim report"
```

Everything since 2026-12-01 (stages 0–3, over 100 commits) is unpushed. Ask the user whether to push (it deploys to the 3 players) before running `git push`.
