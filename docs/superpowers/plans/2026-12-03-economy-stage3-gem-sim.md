# Economy rework, stage 3 (Gems): the sim — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the economy sim play the stage 3 gem design (login bonus, new starting prices, two pouch sizes, the EXP Potion, the speed spender, the new look order and targets) and print what the user needs to set each gem price: one gem ledger by climb, payer gold against the free player's, the speed spender's warnings, and deaths and revives.

**Architecture:** Sim only (`scripts/sim/`); the game keeps its prices until the user has read the results and set them (a later plan). The price sheet (`prices.ts`) holds every starting gem price and the login bonus; the shopper (`shopper.ts`) spends gems by profile (a look list, then time savers from a pot); the runner pays the login bonus and counts deaths and revives; the report adds the new tables. A fourth profile, `speed`, is a free player with no looks.

**Tech Stack:** TypeScript, vitest (`npx vitest run scripts/sim`), the run sim (`npm run sim -- --economy`).

**Spec:** `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§9 targets and the speed spender, §10 gems, §12 stage 3, §14 stage 3's calls). Review background: `docs/superpowers/specs/2026-12-03-gem-design-report.md`.

## Global Constraints

- Starting gem prices (§10, verbatim): Gold Pouch small 25 gems for 1 boss kill, large 45 for 2 kills, each once a day; EXP Potion 15 (+25% EXP, 3 days); Double EXP 40 on the sheet, run at 35 and 60 too ("test 35–40 against 60"); restock 15, once a day; revive 30, flat; freeze 2 a day; dungeon 150; hero skin 280.
- Free sources (§10): start 30, levels and trials as the engine pays them, prestige 80; **login bonus 2 gems per 7 days logged in** (a missed day pauses the count; the sim's player opens the app every day). The perfect week is gone. Dungeon first-clear gems were never simmed; nothing to remove in the sim.
- Profiles (§9): free = 0 bought gems; light 125 a month; heavy 500 a month (day 1 and every 30 days); **speed** = 0 bought, no looks or dungeons, every gem on time savers.
- Spend order (§14): a revive + a week of freezes each climb → first dungeon → hero skin → second dungeon → time savers. Revive: a free or speed player once a climb, a buyer every fall.
- Targets (§9): first dungeon free ~day 35–50, heavy day 1; first bought skin free ~climb IV (~day 140), heavy day 1; second dungeon free late climb V, heavy ~day 30.
- Heavy payer gold (§10): about **1.5×** the free player's gold over a whole climb; **warning at 1.67×**.
- Speed spender (§9): climb I gold at most ~15% over the free player's; climbs at most ~10% shorter. Both are warnings, not failures.
- No game (`src/`) changes, and no price is set from the results in this plan: the results go to the user first.
- Code reads like its neighbours: a plain-English header comment per file, one doc comment per export, short names. Sim runs are capped: `perl -e 'alarm 240; exec @ARGV' npm run sim -- …`, output saved to the scratchpad.
- Build on `main`; every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Don't push (stages 1–3 go out together; ask first).

## Review Focus

- A run cut off mid-climb (the 300-day end): the gold-ratio, speed and death tables read finished climbs only, so a half climb never reads as a short one. (Task 3.)
- A speed or free player with an empty pot: nothing bought, gems never below zero, the revive still affordable. (Task 2, and the runner's "never spends" test in Task 1.)
- Both EXP savers on the list while a boost runs: no second boost, nothing spent. (Task 2.)
- A pouch when the goal is already in reach: none bought; when short, the large first, the small only if still short. (Task 2.)
- The gem ledger's carry: a climb's carried-out equals the next climb's carried-in, so the free supply by rank V can be read off the table. (Task 3.)

---

## File structure

| File | Change |
|---|---|
| `scripts/sim/economy/prices.ts` | the new gem block, the login bonus, `PayerKind` gains `'speed'` |
| `scripts/sim/economy/ledger.ts` | gem keys `login` (for `perfect-week`) and `exp`; count keys `deaths`, `revives`, `revive-gold` |
| `scripts/sim/runner.ts` | login bonus in, perfect week out; deaths and revives counted |
| `scripts/sim/economy/shopper.ts` | shortcut list, two pouches, EXP Potion, look list, pot sweep, revive rule |
| `scripts/sim/economy/milestones.ts` | `second-dungeon`; new targets |
| `scripts/sim/economy/report.ts` | gold ratio, speed spender, deaths, carried gems, lengths by profile |
| `scripts/sim/run.ts` | `--shortcut` takes a list; `speed` in the default payers |
| `docs/superpowers/specs/2026-12-03-gem-sim-report.md` | new: the results for the user |

---

### Task 1: Sheet, ledger keys and the login bonus

**Files:**
- Modify: `scripts/sim/economy/prices.ts` (the `gems`, `freeGemScale` and `boughtGems` blocks, `PayerKind`)
- Modify: `scripts/sim/economy/ledger.ts` (`GemEarnKey`, `GemSpendKey`, `CountKey`)
- Modify: `scripts/sim/runner.ts` (the perfect-week block at the day turnover, `rise()`)
- Modify: `scripts/sim/economy/report.ts` (`KEY_ORDER.gems`)
- Test: `scripts/sim/economy/runner.spec.ts`

**Interfaces:**
- Produces:
  - `PayerKind = 'free' | 'speed' | 'light' | 'heavy'`; `PRICES.boughtGems.speed = 0`.
  - `PRICES.gems = { pouches: { small: { gems: 25, bossKills: 1 }, large: { gems: 45, bossKills: 2 }, everyDays: 1 }, expPotion: 15, doubleExp: 40, restock: 15, restockCap: 1, revive: 30, freezePerDay: 2, heroSkin: 280, dungeon: 150, login: { gems: 2, everyDays: 7 } }` (the old `pouch` key goes).
  - `PRICES.freeGemScale = { start, levels, trials, prestige, login }` (`perfectWeek` goes).
  - `GemEarnKey` = `'start' | 'levels' | 'trials' | 'prestige' | 'login' | 'bought'`; `GemSpendKey` adds `'exp'`; `CountKey` adds `'deaths' | 'revives' | 'revive-gold'`.
  - Ledger rows: gems earn `login` on every `everyDays`-th day (days 7, 14, …); count `deaths` 1 per death; count `revives` 1 per revive; count `revive-gold` = the gold the death would have taken (`DEATH_SETBACK.goldPct`% of the gold held, rounded).

- [ ] **Step 1: Write the failing tests** in `runner.spec.ts`:

```ts
it('pays the login bonus every 7 days logged in, and no perfect week', () => {
  const ledger = fromJSON(runOnce(base).economy!.ledger); // 40 days
  expect(sum(ledger, { currency: 'gems', key: 'login' })).toBe(5 * PRICES.gems.login.gems);
  expect(sum(ledger, { currency: 'gems', key: 'perfect-week' })).toBe(0);
});

it('counts deaths and revives, and the gold a revive kept', () => {
  const r = runOnce({ ...base, player: 'sloppy', days: 120, seed: 5003 });
  const ledger = fromJSON(r.economy!.ledger);
  expect(sum(ledger, { currency: 'count', key: 'deaths' })).toBe(r.deathDays.length);
  const revives = sum(ledger, { currency: 'count', key: 'revives' });
  expect(revives).toBe(sum(ledger, { currency: 'gems', key: 'revive' }) / PRICES.gems.revive);
  if (revives) expect(sum(ledger, { currency: 'count', key: 'revive-gold' })).toBeGreaterThanOrEqual(0);
});
```

Extend the existing `never spends gold or gems it doesn't have` test to loop over `['free', 'speed', 'heavy']` payers. If seed 5003 gives no death or revive in 120 days, pick a seed that does and note it in the test.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run scripts/sim/economy/runner.spec.ts`
Expected: FAIL (no `login` rows, no `deaths` count, `'speed'` unknown).

- [ ] **Step 3: Implement.** The sheet and keys as in Interfaces; `prices.ts`'s doc comment says these are stage 3's starting prices (§10) and the sim sets the final ones. In the runner, replace the perfect-week block (and `weekSpoiled`, and the `PERFECT_WEEK_GEMS` import) with the login bonus, paid at the day's start when `(day + 1) % everyDays === 0`, scaled by `scale.login`. In `rise()`, log `revives` and `revive-gold` on a revive and `deaths` on a death. Update `KEY_ORDER.gems` (`login` for `perfect-week`, `exp` after `pouch`). Until Task 2 lands, the shopper's `PRICES.gems.pouch` reads become `PRICES.gems.pouches.large` (the same 2-kill pouch at its new price), so the sim still runs.

- [ ] **Step 4: Run the sim tests**

Run: `npx vitest run scripts/sim`
Expected: the new tests PASS. Tests that pinned the old sheet (`shopper.spec.ts` gems and Gold Pouch, `report.spec.ts` gem rows) may fail on a price or key; fix their fixtures to the new keys only, not their meaning.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "Sim: stage 3 starting gem prices, the login bonus for the perfect week, deaths and revives counted

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 2: The shopper's gem spending by profile

**Files:**
- Modify: `scripts/sim/economy/shopper.ts` (`Shortcut`, `Econ`, `createEcon`, `spendGold`'s restock and pouch lines, `spendPot`, `wantsRevive`, `spendGems`)
- Modify: `scripts/sim/economy/milestones.ts` (`MilestoneId`, `LABELS`)
- Modify: `scripts/sim/runner.ts` (`RunOptions.economy`)
- Test: `scripts/sim/economy/shopper.spec.ts` (`describe('gems')`, `describe('Gold Pouch')`)

**Interfaces:**
- Consumes: Task 1's `PRICES.gems`, `PayerKind`, gem keys.
- Produces:
  - `Shortcut = 'pouch' | 'exp' | 'double-exp' | 'restock'`.
  - `createEcon(payer, { shortcuts?: Shortcut[]; shortcutShare?; talentStyle?; goalWeights? })`: `shortcuts` defaults to `SPEED_SHORTCUTS` for `'speed'`, else `['pouch']`.
  - `export const SPEED_SHORTCUTS: Shortcut[] = ['double-exp', 'exp', 'pouch', 'restock']` (list order is priority).
  - `export type Look = 'dungeon' | 'skin'`; `Econ.looks: Look[]`, the looks still to buy: `['dungeon', 'skin', 'dungeon']`, or `[]` for `'speed'`.
  - `Econ.lastPouchDay: Record<PouchSize, number>` (`PouchSize` from the engine's `constants/economy`).
  - `MilestoneId` adds `'second-dungeon'` (label `'Second gem dungeon'`); `'first-skin'`'s label becomes `'First bought skin'`.
  - `RunOptions.economy.shortcuts?: Shortcut[]` (for `shortcut`).

Rules (§14 spend order; my calls where marked):
- **Looks:** each day, buy `looks[0]` while account gems ≥ its price + one revive, noting `first-dungeon`, `first-skin`, `second-dungeon` in buy order, and drop it from the list.
- **Sweep (my call):** a player who buys no gems (`boughtGems[payer] === 0`) moves account gems above one revive + a week of freezes into the pot once `looks` is empty, every day. A payer keeps the `shortcutShare` split as today.
- **Revive:** every fall for a player who buys gems, else once a climb, while the gems cover it.
- **EXP:** when no boost runs, the first of `'double-exp'` / `'exp'` in `shortcuts` that the pot covers (`TUNING.DOUBLE_EXP_*` or `TUNING.EXP_BOOST_*`), logged as `double-exp` / `exp`.
- **Pouches:** when the goal is short (as today), the large (if `'pouch'` is on the list and the pot covers it and its day is due), then the small if still short; each once every `pouches.everyDays`, gold `bossKills × bossGold(bossIndex)`.

- [ ] **Step 1: Write the failing tests** in `shopper.spec.ts` (the `beforeEach` sheet keeps its fixed item prices; set `gems` to `{ ...tuned.gems }` so these read the Task 1 numbers):

```ts
it('buys the first dungeon, then the hero skin, then the second dungeon, a revive kept back', () => {
  const econ = createEcon('free', {});
  const g = PRICES.gems;
  econ.account = { ...econ.account, gems: g.dungeon + g.revive - 1 };
  spendGems(hero(0), econ, 1, DAY);
  expect(econ.hits['first-dungeon']).toBeUndefined();
  econ.account = { ...econ.account, gems: g.dungeon + g.heroSkin + g.dungeon + g.revive };
  spendGems(hero(0), econ, 2, DAY);
  expect([econ.hits['first-dungeon']?.day, econ.hits['first-skin']?.day, econ.hits['second-dungeon']?.day]).toEqual([2, 2, 2]);
  expect(econ.account.gems).toBe(g.revive);
});

it('gives a speed spender no looks and puts its gems into savers', () => {
  const econ = createEcon('speed', {});
  econ.account = { ...econ.account, gems: 200 };
  const after = spendGems(hero(0), econ, 1, DAY);
  expect(econ.hits['first-dungeon']).toBeUndefined();
  expect(sum(econ.ledger, { currency: 'gems', key: 'double-exp' })).toBe(PRICES.gems.doubleExp);
  expect(activeExpBoost(after, DAY)?.bonus).toBe(TUNING.DOUBLE_EXP_BONUS);
  expect(econ.account.gems).toBe(PRICES.gems.revive + 7 * PRICES.gems.freezePerDay);
});

it('drinks the EXP Potion when Double EXP is off the list, and nothing while a boost runs', () => {
  const econ = createEcon('free', { shortcuts: ['exp'] });
  econ.looks = [];
  econ.shortcutPot = 100;
  const boosted = spendGems(hero(0), econ, 1, DAY);
  expect(sum(econ.ledger, { currency: 'gems', key: 'exp' })).toBe(PRICES.gems.expPotion);
  spendGems(boosted, econ, 2, '2026-01-06');
  expect(sum(econ.ledger, { currency: 'gems', key: 'exp' })).toBe(PRICES.gems.expPotion);
});

it('revives every fall for a gem buyer, once a climb otherwise', () => { /* the existing test, with 'speed' beside 'free' and a 29-gem account reading false */ });
```

Rewrite `describe('Gold Pouch')`:

```ts
it('opens the large pouch when the goal is short, then the small if still short, each once a day', () => {
  const econ = createEcon('heavy', {});
  econ.shortcutPot = 200;
  econ.goal = { kind: 'slot' };
  econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
  const p = PRICES.gems.pouches;
  spendGold(hero(0), habits, econ, 1, 1, WEEK, createRng(3));
  expect(sum(econ.ledger, { currency: 'gems', key: 'pouch' })).toBe(p.large.gems + p.small.gems);
  spendGold(hero(0), habits, econ, 1, 1, WEEK, createRng(3));
  expect(sum(econ.ledger, { currency: 'gems', key: 'pouch' })).toBe(p.large.gems + p.small.gems);
});

it('opens no pouch when the gold covers the goal', () => {
  const econ = createEcon('heavy', {});
  econ.shortcutPot = 200;
  econ.goal = { kind: 'slot' };
  econ.stock = { weekKey: WEEK, itemIds: [], deals: [] };
  spendGold(hero(PRICES.slots[0]), habits, econ, 1, 1, WEEK, createRng(3));
  expect(sum(econ.ledger, { currency: 'gems', key: 'pouch' })).toBe(0);
});
```

Replace the old `pays a heavy payer's gems on day 1, half to shortcuts, and buys the skin` test with the same check against the new order: 500 bought, 250 to the pot, the first dungeon on day 1, and the account at `30 + 250 - PRICES.gems.dungeon` (the skin waits: 130 is short of it).

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run scripts/sim/economy/shopper.spec.ts`
Expected: FAIL (`second-dungeon`, `looks`, `'speed'`, `exp` unknown; one pouch a day).

- [ ] **Step 3: Implement** the rules above in `shopper.ts`, and pass `shortcuts` through the runner's `createEcon` call. Update the file's header comment (gems: second chances, the look list, then savers from the pot).

- [ ] **Step 4: Run the sim tests**

Run: `npx vitest run scripts/sim`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "Sim: gems by profile (dungeon, skin, dungeon; the speed spender), two pouch sizes, the EXP Potion

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 3: The report

**Files:**
- Modify: `scripts/sim/economy/milestones.ts` (`TARGETS`)
- Modify: `scripts/sim/economy/report.ts`
- Modify: `scripts/sim/run.ts` (`--shortcut`, default `payers`, header comment, the `Economy sim:` line)
- Test: `scripts/sim/economy/report.spec.ts`, `scripts/sim/economy/milestones.spec.ts`

**Interfaces:**
- Consumes: Task 1's keys, Task 2's `second-dungeon`, `PayerKind` with `'speed'`.
- Produces (all in `report.ts`):
  - `export const PAYER_GOLD = { target: 1.5, warn: 1.67 }` (replaces `POUCH_CAP`).
  - `goldRatioTable(free, light, heavy): string[][]` (replaces `pouchTable`), head `GOLD_HEAD = ['Climb', 'Free gold', 'Light play', 'pouch', '×', 'Heavy play', 'pouch', '×', 'Check']`. Per finished climb: medians of each profile's climb gold, split into play (every earn key but `pouch`) and `pouch`; `×` = the payer's median climb gold ÷ the free player's, to 2 places; Check = `'warn'` over `warn`, `'on'` from `0.9 × target`, else `'under'`.
  - `export const SPEED_WARN = { climbIGold: 1.15, shorter: 0.9 }`; `speedTable(free, speed): string[][]`, head `SPEED_SPENDER_HEAD = ['Climb', 'Free gold', 'Speed gold', '×', 'Free days', 'Speed days', 'Check']`. Check: `'warn'` when climb I's `×` is over `climbIGold` or any climb's speed days are under `shorter × ` free days; else `'ok'`.
  - `deathTable(results): string[][]`, head `DEATH_HEAD = ['Climb', 'Deaths', 'Revives', 'Levels kept', 'Gold kept']`, means per run over runs that began the climb; levels kept = revives × `DEATH_SETBACK.levels`; gold kept = the `revive-gold` count.
  - `byClimbTable(results, 'gems')` adds two rows after `net`: `carried in` (gems held at the climb's start: every gem earned less spent before it) and `carried out` (carried in + net).
  - `styleLengths` takes `Record<string, RunResult[]>`, so it prints lengths and the rank V day by profile too.
  - `TARGETS`: `'first-dungeon'` free `{ days: [35, 50] }`, payer `{ days: [1, 1] }`, text `['~day 35–50', 'day 1']`; `'first-skin'` free `{ days: [112, 168] }`, payer `{ days: [1, 1] }`, text `['~climb IV (~day 140)', 'day 1']`; `'second-dungeon'` free `{ climb: 5, late: true }`, payer `{ days: [24, 36] }`, text `['late climb V', '~day 30']`.

- [ ] **Step 1: Write the failing tests** in `report.spec.ts` (with the file's `run()` and `daily()` helpers):

```ts
it('reads payer gold against the free player\'s, play and pouches apart', () => {
  const free = [run({}, (l) => daily(l, 'kills', 100))];
  const light = [run({}, (l) => { daily(l, 'kills', 100); daily(l, 'pouch', 20); })];
  const heavy = [run({}, (l) => { daily(l, 'kills', 100); daily(l, 'pouch', 80); })];
  expect(goldRatioTable(free, light, heavy)[0]).toEqual(['I', '3000', '3000', '600', '1.20', '3000', '2400', '1.80', 'warn']);
});

it('reads the speed spender\'s climb gold and length against the free player\'s', () => {
  const free = [run({}, (l) => daily(l, 'kills', 100), [1, 31])];
  const speed = [run({}, (l) => daily(l, 'kills', 120, 26), [1, 27])];
  expect(speedTable(free, speed)[0]).toEqual(['I', '3000', '3120', '1.04', '30', '26', 'warn']);
});

it('reads only finished climbs in the ratio and speed tables', () => {
  const half = [run({}, (l) => daily(l, 'kills', 100, 10), [1])];
  expect(goldRatioTable(half, half, half)).toEqual([]);
  expect(speedTable(half, half)).toEqual([]);
});

it('reads deaths, revives and what the revives kept', () => {
  const runs = [run({}, (l) => {
    log(l, 5, 1, 'count', 'earn', 'deaths', 2);
    log(l, 9, 1, 'count', 'earn', 'revives', 1);
    log(l, 9, 1, 'count', 'earn', 'revive-gold', 40);
  })];
  expect(deathTable(runs)[0]).toEqual(['I', '2.0', '1.0', '1.0', '40']);
});

it('carries each climb\'s gems into the next', () => {
  const runs = [run({}, (l) => {
    log(l, 1, 1, 'gems', 'earn', 'start', 30);
    log(l, 20, 1, 'gems', 'spend', 'revive', 30);
    log(l, 30, 1, 'gems', 'earn', 'trials', 50);
    log(l, 31, 2, 'gems', 'earn', 'prestige', 80);
  })];
  const rows = byClimbTable(runs, 'gems').rows;
  expect(rows.find((r) => r[1] === 'carried in')).toEqual(['', 'carried in', '0', '50']);
  expect(rows.find((r) => r[1] === 'carried out')).toEqual(['', 'carried out', '50', '130']);
});
```

Log the counts with whichever flow Task 1 used, and match it here. Delete the `flags a heavy payer over the pouch cap` test. In `milestones.spec.ts`, check `TARGETS['second-dungeon']` and `TARGETS['first-dungeon']` hold the values above.

- [ ] **Step 2: Run them to make sure they fail**

Run: `npx vitest run scripts/sim/economy/report.spec.ts scripts/sim/economy/milestones.spec.ts`
Expected: FAIL (`goldRatioTable`, `speedTable`, `deathTable` not exported; no carry rows).

- [ ] **Step 3: Implement** the functions in Interfaces. In `printEconomy`: add `speed` to `byPayer`; print `== Payer gold vs free (target ${PAYER_GOLD.target}×, warning ${PAYER_GOLD.warn}×)` in the pouch table's place; then `== Speed spender vs free (warnings: climb I gold over ${SPEED_WARN.climbIGold}×, a climb under ${SPEED_WARN.shorter}× as long)`; `== Deaths and revives` for free and heavy; `== Climb lengths and rank V by profile` (free, speed, light, heavy, balanced talents); gems by climb for free, speed and heavy. Add to the Not simmed line: a missed login day (the sim's player opens the app daily), a dungeon's free arena skin. In `run.ts`: `--shortcut` reads a comma list into `opts.shortcuts` (default `['pouch']`, passed as `shortcuts` into each run's `economy`; leave it out for `speed` so its own list applies), default payers `free,speed,light,heavy`, and the header comment and `Economy sim:` line say so.

- [ ] **Step 4: Run the tests and a short sim**

Run: `npx vitest run scripts/sim`, then `perl -e 'alarm 240; exec @ARGV' npm run sim -- --economy --seeds 3 --talents balanced`
Expected: tests PASS; the sim prints every new table with numbers in it (no `NaN`, no empty speed or heavy column).

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "Sim report: payer gold vs free, the speed spender's warnings, deaths and revives, the gem ledger's carry

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

### Task 4: The runs, and the results for the user

**Files:**
- Create: `docs/superpowers/specs/2026-12-03-gem-sim-report.md`

- [ ] **Step 1: Run the baseline and the Double EXP experiment** (each capped, output to the scratchpad):

```bash
perl -e 'alarm 240; exec @ARGV' npm run sim -- --economy --seeds 20 > <scratchpad>/gems-base.txt
perl -e 'alarm 240; exec @ARGV' npm run sim -- --economy --seeds 20 --only --set PRICES.gems.doubleExp=35 > <scratchpad>/gems-dx35.txt
perl -e 'alarm 240; exec @ARGV' npm run sim -- --economy --seeds 20 --only --set PRICES.gems.doubleExp=60 > <scratchpad>/gems-dx60.txt
```

Expected: each ends with the run time and no error. If a run passes 240s, drop `--players` to `decent` for that run and say so in the report.

- [ ] **Step 2: Write the report** for the user, plain words, tables copied from the runs: the free gem ledger by climb (supply by rank V, against §9's 550–600 for 1 skin + 2 dungeons); the target table (dungeon, skin, second dungeon for free, light, heavy); payer gold vs free per climb (against 1.5× and the 1.67× warning); the speed spender's warnings at Double EXP 35, 40 and 60; deaths and revives (is 30 too cheap for a payer?); and a proposed price for each gem item with its reason. Expected, from the design report: the speed spender likely warns in climb I (trials front-load gems), and at a 0.5 shortcut share the heavy payer can't buy the skin on day 1 (130 gems left after the dungeon); say what share or price would fix each and leave the choice to the user.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "Stage 3 gem sim: first results for review

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 4: Bring the report to the user.** No price changes until they've picked; the game changes (§12 stage 3, "Then the game") are the next plan.
