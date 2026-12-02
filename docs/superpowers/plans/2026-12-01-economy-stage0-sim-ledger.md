# Economy rework, stage 0: sim ledger and numbers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend `npm run sim` to play the proposed economy (fixed prices, weekly shop, catalog, talent points + gold by node height, gem sinks) for a free player and two payers, keep a gold/gem ledger, and print the target table, so prices can be set from time targets before any game rule changes.

**Architecture:** A new `scripts/sim/economy/` folder holds the proposed price sheet, a ledger, the milestone targets, the spending rules and the report. `runner.ts` gets an `economy` option: when set, the spending rules replace today's sim shortcuts (extra drop as shop, slots at fixed bosses, talent share of gold). Without it, the sim prints exactly what it prints today. The engine in `src/` is only imported, never changed.

**Tech Stack:** TypeScript, vite-node (sim), vitest (`npm run test:unit`).

**Spec:** `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§9 method and targets, §12 stage 0). Stages 1–3 get their own plans once the user has reviewed this stage's tables.

## Global Constraints

- Stage 0 changes nothing under `src/`. Game rules change in stage 1.
- The sim plays the real engine (`../../src/game-engine/*`). Proposed rules that don't exist in the engine yet live only in `scripts/sim/economy/`.
- Placeholder item prices: uncommon 150, rare 600, epic 2,500, relic 8,000. Shop ~60% of catalog price. Sell on swap ~10% of catalog price.
- Free player = sim `decent` (check `good` and `sloppy` stay sane). Light payer = 125 bought gems a month, heavy payer = 500 a month. "Payer" targets are the heavy payer's; the light payer should land between.
- Targets, verbatim from §9: first rare from the shop climb I day 2–3 / payer day 1; first epic ~day 10 / ~day 5; 6th slot day 7 / half the time; 8th slot ~day 25 / half the time; first top talent node late climb II / late climb I; tree full ~rank V (~day 250) / ~rank IV; first relic climb II / late climb I; first hero skin ~day 60 / day 1; first gem dungeon ~day 120 / ~day 30.
- Second chances: a free player affords about one revive and one week of streak freezes per climb (~30 gems a climb).
- No gem pack sizes or dollar prices: the user deferred them.
- Every sim run is time-capped: `perl -e 'alarm 180; exec @ARGV' npm run sim -- …` (macOS has no `timeout`).
- Code reads like `scripts/sim/`: a plain-English header comment per file, one doc comment per export, short names.

## Review Focus

- A death while saving: the engine takes 10% of carried gold. The ledger must log it as lost, and neither wallet may go negative. (Task 5 test.)
- Prestige wipes gold, items, slots and the week's stock, but the catalog, the gems, unspent talent points and owned ranks carry over. (Task 5 test.)
- A milestone never reached in a run (most likely tree full, or a dungeon for a sloppy player): the report shows "—" and "missed", never NaN or a crash. Median only when half the runs got there, as `medianDay` does today. (Task 3 and Task 6 tests.)
- Relics: the weekly stock must offer unfound relics (the engine's `stockShop` already does), or "first relic" never lands for anyone. (Task 4 test.)
- Running without `--economy` prints exactly what it does today. (Task 5 check.)

---

## File structure

| File | Job |
|---|---|
| `scripts/sim/economy/prices.ts` | The proposed price sheet `PRICES` (patchable with `--set PRICES.x=…`), node heights, price helpers |
| `scripts/sim/economy/ledger.ts` | Gold and gem entries by day, climb, kind and key; totals and running sums |
| `scripts/sim/economy/milestones.ts` | Milestone ids, the §9 targets, and the hit/early/late check |
| `scripts/sim/economy/shopper.ts` | The spending rules: gold (slots, items, talents, upgrades, supplies) and gems (second chances, skin, dungeon, shortcuts) |
| `scripts/sim/economy/report.ts` | Ledger table, target table, fitting prices, days saved per gem |
| `scripts/sim/runner.ts` | `economy` option wired into the day loop |
| `scripts/sim/worker.ts` | `PRICES` added as a `--set` root |
| `scripts/sim/run.ts` | `--economy`, `--payers`, `--shortcut` options and the economy report |
| `docs/superpowers/specs/2026-12-01-economy-numbers.md` | The tuned tables for the user to review |

Tests sit next to each file as `*.spec.ts` (vitest picks up `scripts/`).

---

### Task 1: Price sheet and node heights

**Files:**
- Create: `scripts/sim/economy/prices.ts`
- Test: `scripts/sim/economy/prices.spec.ts`

**Interfaces:**
- Produces:
  - `type PayerKind = 'free' | 'light' | 'heavy'`
  - `PRICES` (a plain mutable object, so `worker.ts` can patch it) with:
    `items: Record<'common'|'uncommon'|'rare'|'epic'|'relic', number>` (common 50, the rest as in Global Constraints), `shopShare: 0.6`, `sellShare: 0.1`,
    `slots: number[]` (5th–8th: 300, 800, 2000, 4500), `upgrades: { enchant: number[]; overdrive: number[]; reroll: number[] }` (enchant 400/800/1600/3200, overdrive 1000/2000/4000, reroll 200/400/800; the last step repeats),
    `talentGold: { byHeight: number[]; top: number }` (byHeight 50, 100, 200, 350, 550, 800; top 3000), `supplies: { health: number }` (60),
    `gems: { pouch: { gems: 15, bossKills: 3 }, doubleExp: 25, restock: 10, restockCap: 1, revive: 15, freezePerDay: 2, heroSkin: 120, dungeon: 300 }`,
    `freeGemScale: { start: 1, levels: 1, trials: 1, prestige: 1, perfectWeek: 1 }`,
    `boughtGems: Record<PayerKind, number>` (free 0, light 125, heavy 500, every 30 days from day 1).
    All draft numbers; Task 7 tunes them.
  - `nodeHeight(id: TalentId): number`: main nodes count 1, 2, 3… in shoot order (`TALENT_DEFS`), an offshoot takes its parent's height, the top node is its shoot's main count + 1.
  - `talentGold(id: TalentId, sheet = PRICES): number`: `top` for a top node, else `byHeight[height − 1]`, the last band for anything higher.
  - `shopPrice(rarity, sheet = PRICES)`, `catalogPrice(rarity, sheet = PRICES)`, `sellPrice(rarity, sheet = PRICES)`: rounded with the engine's `roundPrice`.
  - `ladderPrice(ladder: number[], bought: number): number`: the `bought`-th step, the last step once past the end.

- [ ] **Step 1: Write the failing tests**

```ts
describe('prices', () => {
  it('counts main nodes from the foot, offshoots at their parent, the top above', () => {
    expect(nodeHeight('might')).toBe(1);
    expect(nodeHeight('precision-2')).toBe(6);
    expect(nodeHeight('armor-break-2')).toBe(6);
    expect(nodeHeight('executioner')).toBe(7);
    expect(nodeHeight('unbroken')).toBe(6); // tank has 5 main nodes
  });
  it('prices talents by height, the top at its own price', () => {
    expect(talentGold('might')).toBe(50);
    expect(talentGold('precision-2')).toBe(800);
    expect(talentGold('executioner')).toBe(3000);
  });
  it('sells in the shop at 60% and buys back on a swap at 10%', () => {
    expect(catalogPrice('epic')).toBe(2500);
    expect(shopPrice('epic')).toBe(1500);
    expect(sellPrice('rare')).toBe(60);
  });
  it('repeats the last ladder step', () => {
    expect(ladderPrice([400, 800], 0)).toBe(400);
    expect(ladderPrice([400, 800], 5)).toBe(800);
  });
});
```

- [ ] **Step 2: Run to see it fail.** `npx vitest run scripts/sim/economy/prices.spec.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Write `prices.ts`** to the interface above.
- [ ] **Step 4: Run to see it pass.** Same command. Expected: 4 passed.
- [ ] **Step 5: Commit.** `git add scripts/sim/economy/prices.* && git commit -m "Add the sim's proposed price sheet"`

---

### Task 2: Ledger

**Files:**
- Create: `scripts/sim/economy/ledger.ts`
- Test: `scripts/sim/economy/ledger.spec.ts`

**Interfaces:**
- Produces:
  - `type Currency = 'gold' | 'gems'`, `type Flow = 'earn' | 'spend' | 'lose'`
  - Keys (string unions): gold earn `kills | purse | trials | start | sell | pouch`; gold spend `shop | catalog | slots | talents | upgrades | supplies`; gold lose `death | prestige`; gems earn `start | levels | trials | prestige | perfect-week | bought`; gems spend `revive | freeze | skin | dungeon | pouch | double-exp | restock`.
  - `interface Ledger { rows: Map<string, number> }`, a row keyed `${day}|${climb}|${currency}|${flow}|${key}`, so a 300-day run stays small and goes through JSON as `[string, number][]`.
  - `createLedger(): Ledger`, `log(ledger, day, climb, currency, flow, key, amount): void` (ignores amount ≤ 0)
  - `sum(ledger, f: { currency: Currency; flow?: Flow; key?: string; climb?: number; toDay?: number; notKeys?: string[] }): number`
  - `toJSON(ledger): [string, number][]` and `fromJSON(rows): Ledger`

- [ ] **Step 1: Write the failing tests.** `log` twice on the same row adds up; `sum` filters by currency, flow, key, climb and `toDay` (inclusive); `notKeys` leaves keys out; amount 0 or less adds no row; `fromJSON(toJSON(l))` sums the same.
- [ ] **Step 2: Run to see it fail.** `npx vitest run scripts/sim/economy/ledger.spec.ts`
- [ ] **Step 3: Write `ledger.ts`.**
- [ ] **Step 4: Run to see it pass.**
- [ ] **Step 5: Commit.** `git commit -m "Add the sim's gold and gem ledger"`

---

### Task 3: Milestones and targets

**Files:**
- Create: `scripts/sim/economy/milestones.ts`
- Test: `scripts/sim/economy/milestones.spec.ts`

**Interfaces:**
- Produces:
  - `type MilestoneId = 'first-rare' | 'first-epic' | 'slot-6' | 'slot-8' | 'first-top-node' | 'tree-full' | 'first-relic' | 'first-skin' | 'first-dungeon'`
  - `interface Hit { day: number; climb: number; climbDay: number }` (1-based; climb 1 = before the first prestige)
  - `type Target = { days: [number, number] } | { climb: number; late?: boolean } | { ofFree: number }`
  - `TARGETS: Record<MilestoneId, { label: string; free: Target; payer: Target; text: [string, string] }>`, with these values (§9, the "~" read as ±20%):

    | id | free | payer (heavy) |
    |---|---|---|
    | first-rare | days [2, 3] | days [1, 1] |
    | first-epic | days [8, 12] | days [4, 6] |
    | slot-6 | days [6, 8] | ofFree 0.5 |
    | slot-8 | days [20, 30] | ofFree 0.5 |
    | first-top-node | climb 2, late | climb 1, late |
    | tree-full | days [200, 300] | climb 4 |
    | first-relic | climb 2 | climb 1, late |
    | first-skin | days [48, 72] | days [1, 1] |
    | first-dungeon | days [96, 144] | days [24, 36] |

  - `checkTarget(target: Target, hit: Hit | undefined, climbLength: number, freeDay?: number): 'hit' | 'early' | 'late' | 'missed'`. `late` in a climb target means `climbDay ≥ ⅔ × climbLength`. `ofFree` hits within ±20% of `ofFree × freeDay`, and reads `missed` with no `freeDay`. An undefined hit reads `missed`.
  - `checkBetween(light: number | undefined, free: number | undefined, heavy: number | undefined): 'between' | 'outside' | 'missed'` for the light payer.

- [ ] **Step 1: Write the failing tests.** One per target kind: `days` hit, early and late; `climb` early (climb 1 for a climb-2 target), hit, and a `late` target at `climbDay` 10 of 30 reading early; `ofFree` 0.5 with `freeDay` 10 hits on day 5 and on day 6 (inside ±20% of 5) and is late on day 7; undefined hit is `missed`; `checkBetween(6, 8, 4)` is `between`, `checkBetween(9, 8, 4)` is `outside`.
- [ ] **Step 2: Run to see it fail.**
- [ ] **Step 3: Write `milestones.ts`.**
- [ ] **Step 4: Run to see it pass.**
- [ ] **Step 5: Commit.** `git commit -m "Add the economy milestones and their time targets"`

---

### Task 4: Spending rules

**Files:**
- Create: `scripts/sim/economy/shopper.ts`
- Test: `scripts/sim/economy/shopper.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–3. Engine: `stockShop` (shop.ts), `chooseGear` (brain.ts), `isTalentUnlocked`, `talentRank`, `talentMaxRank`, `TALENT_DEFS` (talents.ts), `maxEquipSlots` (items.ts), `characterGold` (gold.ts), `addGems`/`spendGems` (account.ts), `bossGold` (economy.ts), `applyExpBoost`/`activeExpBoost` (leveling.ts), `deeperRootsCount` (prestige.ts), `clampHealthToMax`.
- Produces:
  - `interface Econ { payer: PayerKind; shortcut: 'pouch' | 'double-exp' | 'restock'; shortcutShare: number; talentStyle: TalentStyle; account: Account; shortcutPot: number; points: number; catalog: Set<string>; stock: { weekKey: string; itemIds: string[] } | null; climb: number; climbStart: number; talentBudget: number; revivedThisClimb: boolean; frozeThisClimb: boolean; restocksToday: number; lastPouchDay: number; goal: Goal | null; ledger: Ledger; hits: Partial<Record<MilestoneId, Hit>> }`
  - `type Goal = { kind: 'slot' | 'enchant' | 'overdrive' | 'reroll' | 'talent' } | { kind: 'item'; itemId: string; from: 'stock' | 'catalog' }`
  - `type TalentStyle = 'eager' | 'balanced' | 'light'`
  - `createEcon(payer, opts: { shortcut?; shortcutShare?: number /* 0.5 */; talentStyle?: TalentStyle /* 'balanced' */; goalWeights?: { slot: number; item: number; upgrade: number; talent: number } /* 1, 1, 1, 1 */ }): Econ`
  - `pickGoal(character, habits, econ, rng): Goal | null`: one of the open goals at random by `goalWeights` (`upgrade` split evenly over enchant, Overdrive and reroll; `talent` only for `balanced`, and only with a point to spend and an open node). An item goal is the highest-rarity stock or catalog item that `chooseGear` would wear, from the cheaper place.
  - `noteHit(econ, id: MilestoneId, day: number): void`: records the first time only.
  - `spendGold(character: Character, habits: Habit[], econ: Econ, bossIndex: number, day: number, weekKey: string, rng: Rng): Character`
  - `spendGems(character: Character, econ: Econ, bossIndex: number, day: number, dayKey: string): Character`
  - `wantsRevive(econ: Econ): boolean`

**Rules (my calls, to be reviewed with the tables):**
- **Stock:** a new 7-item stock each `weekKey`, or after a restock: `stockShop(character, bossIndex, weekKey, rng).shop`, taking `featured` and every `wares` id and ignoring the engine's prices and gem flags. Bought items leave the stock. Priced with `shopPrice`.
- **Catalog:** every item that enters `ownedItemIds` (drop or buy) joins `econ.catalog`, which outlives prestige. Catalog buys cost `catalogPrice`, for items not owned now.
- **Gold, each day:** there's no fixed buying order. The player saves for one goal at a time (`pickGoal`): the next slot, a wearable item, or the next enchant, Overdrive or reroll. They buy it once the item wallet covers it, then pick the next goal. Across seeds, that mixes the orders. An item goal is picked again if its item leaves the stock or would no longer be worn. A talent rank takes 1 point plus `talentGold`, choosing a shoot with the brain's 70/15/15 weights and then the lowest open node. How talents get gold depends on the talent style:
  - `eager` buys a rank whenever it has a point and the gold, before saving for the goal (each level, as long as gold allows).
  - `light` gives talents 10% of the gold earned: `talentBudget` grows by 10% of each climb's gold, and the goal saves from the rest.
  - `balanced` makes a talent rank one more goal in the random pick, competing for the same gold as everything else. Upgrade effects aren't simmed; they're priced only.
- **Sell on swap:** a worn item that `chooseGear` drops sells for `sellPrice` (ledger `gold earn sell`). A drop that's never worn sells for nothing.
- **Hits:** `first-rare`/`first-epic`/`first-relic` when one is bought from the stock or catalog; `slot-6`/`slot-8` when that slot is bought; `first-top-node` on any top node's first rank; `tree-full` when every node is at `talentMaxRank` and `deeperRootsCount(prestige) === 2`.
- **Gems:** bought gems land on day 1 and every 30 days after. `shortcutShare` of each buy goes to `shortcutPot`; the rest joins the free gems.
  - **Free gems, in order:** a revive on a fall, once per climb for `free`, every fall for payers, while gems cover it (`wantsRevive`); one week of freezes per climb (7 × `freezePerDay`) on climb day 14, if a revive's worth stays after; the hero skin, then the dungeon, each once the gems cover it with a revive's worth left over.
  - **Shortcut pot:** `pouch` buys one Gold Pouch a day (`bossKills × bossGold(bossIndex)` gold, ledger `gold earn pouch`) when the goal is out of reach; `double-exp` keeps Double EXP running (`applyExpBoost` with `TUNING.DOUBLE_EXP_BONUS`/`DOUBLE_EXP_DAYS`, as `expRush` does); `restock` rerolls the stock, up to `restockCap` a day, when nothing in it would be worn.

- [ ] **Step 1: Write the failing tests** (a level-10 warrior from `createCharacter(createRng(1), 'warrior')`, with gold set by hand):
  - With the goal set to `slot`, 4 slots and 300 gold, `spendGold` buys the 5th slot. `slotUpgrades` becomes 1, gold drops to 0, and the ledger shows `slots` 300.
  - With an item goal on a wearable rare in the stock, buying it costs 360 (`shopPrice`) and records `first-rare`.
  - With an `enchant` goal and 4 slots, 400 gold buys the first enchant (upgrades don't wait for slots).
  - `pickGoal` with weights `{ slot: 1, item: 0, upgrade: 0, talent: 0 }` returns `slot`; with all 8 slots bought it never returns `slot`; for `balanced` with 0 points it never returns `talent`.
  - `eager` with 2 points and 200 gold buys two foot ranks (100) before its goal. `light` with 1,000 gold earned this climb spends at most 100 on talents. Neither ever goes below 0 points.
  - A talent rank needs a point. With 0 points and a big budget, nothing is bought. With 1 point, one rank of the shoot's foot node is bought at 50 gold.
  - Replacing a worn rare logs `sell` 60.
  - A stock drawn for a character owning no relic, with `SHOP_STOCK.relicShare` set to 1 and a seed that rolls an epic, holds a relic (pins the Review Focus relic line).
  - `wantsRevive` is true once per climb for `free` with ≥ 15 gems. It's false after `revivedThisClimb`, and stays true for `heavy`.
  - `heavy` on day 1 gets 500 bought gems: 250 to the pot, and the 120-gem skin is bought the same day (`first-skin` day 1).
- [ ] **Step 2: Run to see it fail.**
- [ ] **Step 3: Write `shopper.ts`.**
- [ ] **Step 4: Run to see it pass.**
- [ ] **Step 5: Commit.** `git commit -m "Add the sim's spending rules for the proposed economy"`

---

### Task 5: Wire the economy into the runner

**Files:**
- Modify: `scripts/sim/runner.ts` (RunOptions, RunResult, `strike`, `rise`, `maybePrestige`, the day loop)
- Modify: `scripts/sim/worker.ts` (a `PRICES` root)
- Test: `scripts/sim/economy/runner.spec.ts`

**Interfaces:**
- Consumes: Task 4's `createEcon`, `spendGold`, `spendGems`, `wantsRevive`, `noteHit`. Engine: `createAccount`, `payStartingGems`, `recordLevel`, `addGems`, `spendGems` (account.ts), `seedTrials`, `applyTrialEvent`, `claimableTrials`, `markTrialClaimed` (trials.ts), `reviveForGems` (combat.ts), `PRESTIGE_GEMS`, `PERFECT_WEEK_GEMS`, `STARTING_GOLD`.
- Produces:
  - `RunOptions.economy?: { payer: PayerKind; shortcut?: 'pouch' | 'double-exp' | 'restock'; shortcutShare?: number; talentStyle?: TalentStyle }`
  - `RunResult.economy?: { hits: Partial<Record<MilestoneId, Hit>>; ledger: [string, number][]; climbStarts: number[]; catalogSizes: number[] }` (`climbStarts[0] = 1`, then each prestige day; `catalogSizes` = the catalog's size at each climb's end)

**Wiring with `economy` on (the old paths untouched when it's off):**
- At start: `payStartingGems` (scaled by `freeGemScale.start`), ledger `gold earn start` `STARTING_GOLD`, `seedTrials(character, startKey, { bossesBeaten: 0, habits })`, and First steps marked by feeding `habit-added`/`quest-added` events on day 0.
- **Gold in:** kill gold `kills` (already in `character.gold`, logged from `defeat.goldReward`). The daily purse is added to `character.gold`, logged `purse`. Trial rungs are claimed each day: gems to the account, `goldKills × bossGold(boss.index)` gold (no prestige factor), both logged `trials`.
- **Gems in:** `recordLevel` after each level-up (`levels`, scaled). `PRESTIGE_GEMS` at each prestige (`prestige`, scaled). `PERFECT_WEEK_GEMS` for each calendar week in which every good habit was done every day (`perfect-week`, scaled).
- **Trial events:** feed `boss-defeated`, `items-found`, `state-changed` (after each strike), `bad-resisted` (each held bad habit at turnover), `quest-completed` and `day-end`. Crits, enchants, ranks and feats aren't fed; the report lists them as not simmed, with their gem totals from `TRIAL_SETS`. Check that `prestigeRun` keeps `trials`; if it doesn't, seed again after each prestige.
- **Points:** +1 `econ.points` per level gained.
- **In `strike` on a kill:** skip the extra-drop shop, `slotBosses` and `buyTalents`. Add the drops to `econ.catalog`, then `chooseGear` with sell on swap.
- **Each day after the actions:** `spendGems`, then `spendGold`.
- **Potions:** each drink costs `supplies.health` from gold (`supplies`). With too little gold, there's no drink.
- **`rise`:** before `resolvePlayerDeathIfDead`, if `wantsRevive(econ)`, call `reviveForGems` and log `revive`. Otherwise the death goes ahead, and the gold it took is logged `gold lose death`.
- **`maybePrestige`:** log the carried gold as `gold lose prestige`, bump `econ.climb` and `climbStart`, reset `talentBudget`, `revivedThisClimb`, `frozeThisClimb` and the stock. Points, catalog, account and pot carry over. Economy mode always prestiges.

- [ ] **Step 1: Write the failing tests** (`runOnce` with `player: 'decent'`, 5 habits, 2 bad, 3 tasks, warrior, seed 5000, `prestige: true`, `economy: { payer: 'free' }`):
  - 40 days: the ledger has `kills` > 0, `purse` > 0, gems `start` = 30; `hits['first-rare']` is set.
  - The same options twice give the same `RunResult` (deterministic).
  - 120 days: replaying the ledger day by day, the gold balance (earn − spend − lose within each climb, starting from 0) and the gem balance never go below 0 (Review Focus: death while saving).
  - 120 days: `climbStarts.length ≥ 2`, and the catalog size at the end is at least its size before the first prestige.
- [ ] **Step 2: Run to see it fail.** `npx vitest run scripts/sim/economy/runner.spec.ts`
- [ ] **Step 3: Before changing `runner.ts`, save today's output:** `perl -e 'alarm 120; exec @ARGV' npm run sim -- --seeds 5 --days 60 > /private/tmp/claude-501/-Users-ryan-clode-sn-person-streak-slayer/08efb722-05fd-4ba8-8bc2-826698d8fd59/scratchpad/sim-before.txt`
- [ ] **Step 4: Wire it as above,** and add `PRICES: PRICES as unknown as Root` to the worker's `roots` (import `./economy/prices` before the runner loads).
- [ ] **Step 5: Run the tests to see them pass.**
- [ ] **Step 6: Check nothing else moved.** Run the step 3 command again into `sim-after.txt` and `diff` the two, ignoring the final timing line. Expected: no difference.
- [ ] **Step 7: Run the whole suite.** `npm run test:unit`. Expected: all pass. If one fails, rerun the two known flaky HabitList hint tests before digging in.
- [ ] **Step 8: Commit.** `git commit -m "Play the proposed economy in the run sim"`

---

### Task 6: The economy report

**Files:**
- Create: `scripts/sim/economy/report.ts`
- Test: `scripts/sim/economy/report.spec.ts`
- Modify: `scripts/sim/run.ts` (options and the `--economy` branch, beside `--prestige` and `--calibrate`)

**Interfaces:**
- Consumes: `RunResult.economy` (Task 5), `TARGETS`/`checkTarget`/`checkBetween` (Task 3), `fromJSON`/`sum` (Task 2).
- Produces:
  - `run.ts` options: `--economy` (turns on `prestige`, days default 300, players default `decent,good,sloppy`, habits default 5), `--payers free,light,heavy`, `--shortcut pouch|double-exp|restock`, `--shortcut-share 0.5`, `--talents eager,balanced,light` (default all three; each is its own set of runs). `--set PRICES.items.rare=700` works through the worker root.
  - `medianHit(hits: (Hit | undefined)[]): Hit | undefined`: the median by `day` when at least half the runs got there (the `medianDay` rule).
  - `ledgerTable(results: RunResult[], climb: number): string[][]`: rows of source/sink, the median per climb for gold and gems, with lost gold (death, prestige) on its own rows.
  - `targetTable(byPayer: Record<PayerKind, RunResult[]>): string[][]`: per milestone: label, target texts, free/light/heavy median as `d42 (II·12)`, and each one's check (`hit`/`early`/`late`/`missed`; `between`/`outside` for light).
  - `fitPrices(free: RunResult[]): string[][]`: per gold milestone with a day target, the median of gold earned up to the target's middle day, minus gold spent on other sinks by then (`sum` with `notKeys`). That's the price that would land on target, shown next to today's sheet price.
  - `speedUp(free: RunResult[], payer: RunResult[]): string[][]`: per milestone, (free median day − payer median day) and days saved per 100 gems spent by the payer's median day.
  - `talentTable(byStyle: Record<TalentStyle, RunResult[]>): string[][]`: per milestone, the median day for each talent style, so it's visible which targets move with how a player treats talents.
  - `printEconomy(byPayer, opts)` prints, for the `decent` player with `balanced` talents, the target table, fitting prices, speed-up (light and heavy) and the ledger for climbs I and II, plus one line each for `good` and `sloppy` with their misses, then the talent-style table for the free and heavy players. It ends with the not-simmed list: crits, enchants, ranks, feats trials (with gems), upgrade effects, dungeons themselves, the shop's lean toward unfound items.

- [ ] **Step 1: Write the failing tests** with hand-made `RunResult`s (only `economy` filled):
  - `medianHit` of 3 runs where 1 got there is undefined; of [d5, d7, undefined] it is d7.
  - `targetTable` shows `—` and `missed` for a milestone no run reached, and `hit` for a first epic on day 10.
  - `fitPrices`: one run earning 100 gold a day and spending 200 on slots by day 10 gives first-epic (middle day 10) → 800.
  - `speedUp`: free day 10, payer day 5 with 50 gems spent → 5 days saved, 10 per 100 gems.
- [ ] **Step 2: Run to see it fail.**
- [ ] **Step 3: Write `report.ts` and the `run.ts` branch.** Use `run.ts`'s padded-table printing; move its `line`/`widths` helper into a shared function if both need it.
- [ ] **Step 4: Run the tests to see them pass.**
- [ ] **Step 5: Smoke run.** `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 10`. Expected: it prints the four tables in well under 3 minutes. If it takes longer than about 60s, drop to `--seeds 10 --players decent` while tuning.
- [ ] **Step 6: Commit.** `git commit -m "Print the economy ledger and target table from the sim"`

---

### Task 7: Tune the sheet and write up the numbers

**Files:**
- Modify: `scripts/sim/economy/prices.ts` (the tuned values)
- Create: `docs/superpowers/specs/2026-12-01-economy-numbers.md`

- [ ] **Step 1: Baseline.** Run `--economy --seeds 20` with the draft sheet and save the output to the scratchpad.
- [ ] **Step 2: Tune gold prices from the fitting-price table.** Set each item, slot and top-node price to its fitting price (rounded to a clean number), using `--set PRICES.…`. At most 6 runs, each under the 180s cap. Then tune `talentGold` bands so tree full lands in its window for `balanced`, with `eager` earlier and `light` later. Flag any target that only one style can hit.
- [ ] **Step 3: Tune gems.** Set `freeGemScale` so a free player clears about 30 gems a climb on second chances and still lands the skin (~day 60) and dungeon (~day 120). Set `dungeon` and the pouch rate so the heavy payer lands day ~30 and the payer gold targets. Check the light payer reads `between`.
- [ ] **Step 4: Speed-up check.** One run each with `--shortcut double-exp` and `--shortcut restock` for the heavy payer, to get days saved per 100 gems for every shortcut.
- [ ] **Step 5: Write the tuned values into `prices.ts`,** and run `npx vitest run scripts/sim/economy` (update only the price assertions in `prices.spec.ts` that hold tuned numbers).
- [ ] **Step 6: Write `2026-12-01-economy-numbers.md`.** It holds the final price sheet, the target table (target vs simmed, free/light/heavy), the ledger for climbs I–II, days saved per 100 gems per shortcut, the proposed free gem cut by source, what isn't simmed, and any target that couldn't be hit with the reason. Plain words, short, for the user.
- [ ] **Step 7: Commit.** `git commit -m "Tune the proposed economy and write up the numbers"`
- [ ] **Step 8: Hand the numbers doc to the user for review.** Stage 1 (gold) gets its own plan after they approve the numbers.
