# Economy rework: shopping-list pricing and experiments — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Re-price the proposed economy from the shopping list (time to afford), check it with the random-order sim (time to purchase), add the §9 reports and the §7 stock rules to the sim, and run the four §9 experiments, so the user can review the new numbers before stage 1.

**Architecture:** Still all in `scripts/sim/economy/`. A new `shoppingList.ts` holds the list, reads an income curve from the sim's ledger and derives the list prices and the afford days. The shopper gets the level-5 stock band, the relic guarantee, the talent share and a pouch interval on the price sheet, and logs buy and kill counts in the ledger. The report swaps the old "prices that would land on target" table for the shopping-list tables and adds unspent gold, pouch share, a per-climb table and climb length per talent style.

**Tech Stack:** TypeScript, vite-node (`npm run sim`), vitest (`npm run test:unit`).

**Spec:** `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§7 shop rules, §9 method, list and targets, §10 Gold Pouch). Stage 0's results and sheet: `docs/superpowers/specs/2026-12-01-economy-numbers.md`. Stage 0's plan (for the sim's shape): `docs/superpowers/plans/2026-12-01-economy-stage0-sim-ledger.md`.

## Global Constraints

- Nothing under `src/` changes. Game rules change in stage 1.
- Time to afford sets the prices; time to purchase is the check. The sim keeps buying in random order (§9).
- Shopping list, climb I (verbatim): uncommon (shop) day 2, 5th slot day 4, rare (shop) day 5–6, epic (shop) day 15, 6th slot day 19, 7th slot day 25; climb II: 8th slot, first relic. The yardstick player gives `PRICES.talentShare.balanced` (a third) of their gold to talents.
- My picks, flagged for the user in the numbers doc: the rare is priced to day 6 (the late end of 5–6); in climb II the yardstick player re-buys climb I's six on the same climb days (prestige wipes them), then the 8th slot on climb II day 25 and the relic on climb II day 40.
- Time to purchase gets no pass/fail limit (the user's call, 2026-12-02, replacing §9 step 4's "about 1.5×"): the report shows the purchase day, days late and the ratio, read by comparing buys and experiments. A buy counts as "first uncommon" etc. when it is that rarity or better.
- Payer targets for list buys: the heavy payer's time to afford (pouch gold counted) is about half the free player's (±20%, the existing `ofFree` check); the light payer lands between.
- Gold Pouch target: no more than 40% of a heavy payer's gold in a climb from pouches (§10).
- Weekly stock (verbatim §7): 10 items; below level 5 at least 3 rares and no epics or relics; from level 5 at least 3 rares and 2 epics, and a relic in about a third of weeks. After two weekly stocks in a row with no relic (once relics can stock), the next one has one.
- Unchanged from stage 0: gem gates set by price (numbers doc §4), `freeGemScale` all 1; talent gold bands (tree ≈ 32,000); upgrade ladders (they're the sinks past the list); Health Potion; common item price.
- Every sim run is time-capped: `perl -e 'alarm 180; exec @ARGV' npm run sim -- …`.
- Code reads like `scripts/sim/`: a plain-English header comment per file, one doc comment per export, short names.

## Review Focus

- A list buy the random player skips (a rare bought before any uncommon): it counts as the first uncommon too, and a list buy nobody reached shows "—" and "missed", never NaN. (Task 3 and Task 5 tests.)
- Climbs that end at different lengths: the income curve only uses runs still in the climb that day, and stops when under half are; an afford day or list price past the curve's end shows "—". (Task 4 test.)
- Income too flat between two list days: the derived price comes out at or under 0. It shows as "≤0" and is left out of the `--set` line, never written as roundPrice's floor of 5. (Task 4 test.)
- The relic guarantee when every relic is already found: the forced draw finds none, nothing crashes, the stock is still 10 items. (Task 1 test.)
- A heavy payer buying a climb II list buy in climb I: days late reads "climb sooner" and the ratio "—", not a gap against the wrong climb. (Task 5 test.)

---

## File structure

| File | Job |
|---|---|
| `scripts/sim/economy/prices.ts` | Stock band from level 5, `relicAfterDry`, `talentShare`, `gems.pouch.everyDays`; Task 7 writes the list prices in |
| `scripts/sim/economy/shopper.ts` | Relic guarantee, talent share and pouch interval from the sheet, list-buy milestones, buy counts |
| `scripts/sim/economy/ledger.ts` | A `count` currency (kills, buys) and `firstDay` |
| `scripts/sim/economy/milestones.ts` | `LABELS` for every milestone; `TARGETS` cut to the five non-list rows |
| `scripts/sim/economy/shoppingList.ts` (new) | The list, the income curve, list prices, afford days, the `--set` line |
| `scripts/sim/economy/report.ts` | List tables replace `fitPrices`; unspent gold, pouch share, climbs, style lengths |
| `scripts/sim/runner.ts` | One kill-count log line |
| `docs/superpowers/specs/2026-12-01-economy-numbers.md` | Rewritten with the new sheet, afford and purchase days, and experiments |

Tests sit next to each file as `*.spec.ts`. Run one file with `npx vitest run scripts/sim/economy/<file>.spec.ts`.

---

### Task 1: Weekly stock from level 5, and the relic guarantee

**Files:**
- Modify: `scripts/sim/economy/prices.ts` (`PRICES.stock`)
- Modify: `scripts/sim/economy/shopper.ts` (`drawStock`, `Econ`, `createEcon`, `spendGold`'s weekly draw)
- Test: `scripts/sim/economy/shopper.spec.ts` (`describe('drawStock')`, new `describe('relic guarantee')`)

**Interfaces:**
- Produces: `PRICES.stock.bands[1].fromLevel = 5`; `PRICES.stock.relicAfterDry = 2`; `stockBand(level: number, stock?: PriceSheet['stock']): StockBand`; `drawStock(character, bossIndex, key, rng, stock = PRICES.stock, forceRelic = false): string[]`; `Econ.dryStocks: number` (0 at start).

- [ ] **Step 1: Update the band tests and write the guarantee tests**

In `describe('drawStock')`: rename and move the band tests to levels 4 and 5 (`'… nothing above rare below level 5'` with `stocks(4, 20)`; `'… 2 epics from level 5'` and `'… a relic in about a third of stocks from level 5'` with `stocks(5, …)`), same assertions. Add:

```ts
it('always has a relic when forced, while one is unfound', () => {
  for (let seed = 0; seed < 10; seed++) {
    expect(count(drawStock(hero(0, { level: 20 }), 3, WEEK, createRng(seed), PRICES.stock, true), 'relic')).toBeGreaterThanOrEqual(1);
  }
});

it('still stocks 10 items when forced and every relic is found', () => {
  const relics = ITEM_CATALOG.filter((item) => item.rarity === 'relic').map((item) => item.id);
  const ids = drawStock(hero(0, { level: 20, ownedItemIds: relics }), 3, WEEK, createRng(1), PRICES.stock, true);
  expect(ids).toHaveLength(10);
  expect(count(ids, 'relic')).toBe(0);
});
```

New `describe('relic guarantee')`. Stocks must be dry unless forced, so each test sets `SHOP_STOCK.relicShare = 0` (restored after, as in `drawStock`'s block) and `PRICES.stock = structuredClone(PRICES.stock)` before `PRICES.stock.bands[1].relicChance = 0` (the `beforeEach` sheet shares `tuned.stock`, so editing it in place would leak):

```ts
it('puts a relic in the third stock after two dry ones', () => {
  const econ = createEcon('free', {});
  const h = hero(0, { level: 20 });
  for (const week of ['2026-W02', '2026-W03']) spendGold(h, habits, econ, 3, 1, week, createRng(4));
  expect(econ.dryStocks).toBe(2);
  spendGold(h, habits, econ, 3, 1, '2026-W04', createRng(4));
  expect(count(econ.stock!.itemIds, 'relic')).toBe(1);
  expect(econ.dryStocks).toBe(0);
});

it('starts the count again in a band without relics', () => {
  const econ = createEcon('free', {});
  econ.dryStocks = 2;
  spendGold(hero(0, { level: 2 }), habits, econ, 3, 1, WEEK, createRng(4));
  expect(econ.dryStocks).toBe(0);
});
```

(`count` moves up out of `describe('drawStock')` so both blocks share it.)

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run scripts/sim/economy/shopper.spec.ts`
Expected: FAIL — level-5 stocks have no epics, `dryStocks` undefined, forced draws without a relic.

- [ ] **Step 3: Implement**

- `prices.ts`: second band `fromLevel: 5`; add `relicAfterDry: 2` to `stock` with a doc comment (the guarantee, §7). Update the `stock` comment's date to the 2026-12-02 band.
- `shopper.ts`: pull the band lookup out of `drawStock` into exported `stockBand`. `drawStock`'s last line puts a relic when `forceRelic || rng() < band.relicChance` (still only when none is there). Add `dryStocks: 0` to `Econ`/`createEcon`. In `spendGold`, the weekly draw passes `forceRelic = band.relicChance > 0 && econ.dryStocks >= PRICES.stock.relicAfterDry`, then sets `dryStocks` to 0 when the band has no relics or the stock has one, else adds 1. Restocks pass `false` and leave the count alone.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run scripts/sim/economy/`
Expected: PASS (all economy specs).

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/economy/prices.ts scripts/sim/economy/shopper.ts scripts/sim/economy/shopper.spec.ts
git commit -m "Sim the weekly stock with epics from level 5 and a relic after two dry weeks"
```

---

### Task 2: Talent share and pouch interval on the price sheet

**Files:**
- Modify: `scripts/sim/economy/prices.ts`, `scripts/sim/economy/shopper.ts` (`TALENT_SHARE` goes, `talentPot`, the pouch line in `spendGold`, file header)
- Test: `scripts/sim/economy/shopper.spec.ts`

**Interfaces:**
- Produces: `PRICES.talentShare: { balanced: number; light: number }` = `{ balanced: 1 / 3, light: 0.1 }` (eager stays uncapped); `PRICES.gems.pouch.everyDays = 1`. Both patchable with `--set PRICES.talentShare.balanced=0.4` / `--set PRICES.gems.pouch.everyDays=2`.

- [ ] **Step 1: Write the failing tests**

```ts
it('reads the balanced share from the sheet', () => {
  // The set-up of 'get a third of the climb's gold' (900 earned, 20 points, reroll goal), as a helper `talentSpend()`.
  const third = talentSpend();
  PRICES.talentShare.balanced = 0.5;
  const half = talentSpend();
  expect(half).toBeGreaterThan(third);
  expect(half).toBeLessThanOrEqual(450);
});

it('opens a Gold Pouch at most every `everyDays` days, day 1 included', () => {
  PRICES.gems.pouch.everyDays = 2;
  const econ = createEcon('heavy', {});
  econ.shortcutPot = 100;
  econ.goal = { kind: 'slot' };
  econ.stock = { weekKey: WEEK, itemIds: [] };
  const pouches = [1, 2, 3].map((day) => {
    spendGold(hero(0), habits, econ, 1, day, WEEK, createRng(3));
    return sum(econ.ledger, { currency: 'gems', key: 'pouch', toDay: day });
  });
  expect(pouches).toEqual([15, 15, 30]);
});
```

The existing third-of-the-gold test then calls `talentSpend()` too. The `beforeEach` sheet copies `talentShare` and `gems.pouch` from `tuned`, so each test starts from 1/3 and once a day.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run scripts/sim/economy/shopper.spec.ts`
Expected: FAIL — `PRICES.talentShare` undefined; a pouch on day 2.

- [ ] **Step 3: Implement**

- `prices.ts`: add `talentShare` (doc comment: a balanced or light player's talents get this share of the climb's gold; balanced is the yardstick's share too) and `everyDays: 1` in `gems.pouch`.
- `shopper.ts`: `talentPot` reads `PRICES.talentShare[style]` for balanced and light; delete `TALENT_SHARE`. The pouch opens when `!econ.lastPouchDay || day - econ.lastPouchDay >= PRICES.gems.pouch.everyDays`. Fix the header comment ("a third of the gold" → "the sheet's share").

- [ ] **Step 4: Run the tests and one patched sim**

Run: `npx vitest run scripts/sim/economy/`
Expected: PASS.
Run: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 3 --players decent --talents balanced --set PRICES.talentShare.balanced=0.45 --only`
Expected: prints `######## PRICES.talentShare.balanced=0.45` and the report, no error.

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/economy/prices.ts scripts/sim/economy/shopper.ts scripts/sim/economy/shopper.spec.ts
git commit -m "Put the balanced talent share and the pouch interval on the sim's price sheet"
```

---

### Task 3: List-buy milestones, and kill and buy counts

**Files:**
- Modify: `scripts/sim/economy/milestones.ts`, `scripts/sim/economy/ledger.ts`, `scripts/sim/economy/shopper.ts` (`buyGoal`), `scripts/sim/runner.ts:254`, `scripts/sim/economy/report.ts` (labels; `fitPrices` and `GOLD_TARGETS` go; `ledgerTable` skips counts)
- Test: `milestones.spec.ts`, `ledger.spec.ts`, `shopper.spec.ts`, `runner.spec.ts`, `report.spec.ts`

**Interfaces:**
- Produces:
  - `MilestoneId` adds `'first-uncommon' | 'slot-5' | 'slot-7'`.
  - `LABELS: Record<MilestoneId, string>`, in this order: First uncommon, 5th slot, First rare, First epic, 6th slot, 7th slot, 8th slot, First relic, First top talent node, Tree full, First hero skin, First gem dungeon.
  - `TARGETS: Partial<Record<MilestoneId, { free: Target; payer: Target; text: [string, string] }>>` with only `first-top-node`, `tree-full`, `first-relic`, `first-skin`, `first-dungeon` (values as today, `label` moved to `LABELS`).
  - `Currency = 'gold' | 'gems' | 'count'`: count rows hold how many, logged with amount 1 — `count|earn|kills` per kill; `count|spend|shop|catalog|slots|upgrades` per buy.
  - `firstDay(ledger: Ledger, f: LedgerFilter): number | undefined` — the earliest day with a matching row.
  - In `report.ts`: `MILESTONES = Object.keys(LABELS)`; `targetTable` iterates `Object.keys(TARGETS)`.

- [ ] **Step 1: Write the failing tests**

```ts
// milestones.spec.ts (replaces the 9-row assertions)
expect(Object.keys(LABELS)).toHaveLength(12);
expect(Object.keys(TARGETS)).toEqual(['first-top-node', 'tree-full', 'first-relic', 'first-skin', 'first-dungeon']);

// ledger.spec.ts
it('finds the first day a row matches', () => {
  const l = createLedger();
  log(l, 7, 2, 'count', 'spend', 'slots', 1);
  log(l, 4, 2, 'count', 'spend', 'slots', 1);
  expect(firstDay(l, { currency: 'count', key: 'slots', climb: 2 })).toBe(4);
  expect(firstDay(l, { currency: 'count', key: 'slots', climb: 1 })).toBeUndefined();
});

// shopper.spec.ts, in 'buys a wearable rare from the stock at the shop price'
expect(econ.hits['first-uncommon']).toEqual({ day: 2, climb: 1, climbDay: 2 });
expect(econ.hits['first-epic']).toBeUndefined();
expect(sum(econ.ledger, { currency: 'count', key: 'shop' })).toBe(1);

// shopper.spec.ts
it('notes the 7th slot', () => {
  // goal slot, slotUpgrades 2, gold for PRICES.slots[2] → hits['slot-7'] on that day, count slots 1
});

// runner.spec.ts
it('counts every kill', () => {
  const r = runOnce(base);
  expect(sum(fromJSON(r.economy!.ledger), { currency: 'count', key: 'kills' })).toBe(r.killDays.length);
});
```

In `report.spec.ts`: delete the `fitPrices` block; `targetTable`'s test uses `first-skin` (`'d60 (I·60)'`, `'hit'`) in place of `first-epic`; `speedUp`'s test finds the row by `'First epic'`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run scripts/sim/`
Expected: FAIL on each new assertion.

- [ ] **Step 3: Implement**

- `milestones.ts`: as in Interfaces. Header comment: the list buys are checked by time to afford (`shoppingList.ts`), the rest against `TARGETS`.
- `ledger.ts`: `Currency` and `firstDay` as in Interfaces; header comment mentions count rows.
- `shopper.ts` `buyGoal`: slot hits from `['slot-5', 'slot-6', 'slot-7', 'slot-8'][slots - 1]`; item hits note `first-uncommon`, `first-rare`, `first-epic` for that rarity or better and `first-relic` for a relic; log a count row next to each gold spend row.
- `runner.ts`: after the `kills` gold log, `log(eco.ledger, day + 1, eco.climb, 'count', 'earn', 'kills', 1)`.
- `report.ts`: labels from `LABELS`; drop `GOLD_TARGETS`, `FIT_HEAD`, `fitPrices` and their print line; `ledgerTable` keeps only gold and gem rows.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run scripts/sim/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/
git commit -m "Track every shopping-list buy as a milestone, and count kills and buys in the sim ledger"
```

---

### Task 4: The shopping-list yardstick

**Files:**
- Create: `scripts/sim/economy/shoppingList.ts`
- Test: `scripts/sim/economy/shoppingList.spec.ts`

**Interfaces:**
- Consumes: `RunResult.economy.{ledger, climbStarts}`, `sum`/`fromJSON` (ledger), `shopPrice`/`roundPrice`, `PriceSheet` (with `talentShare` from Task 2), `MilestoneId`.
- Produces:
  ```ts
  export type ListBuy = { kind: 'item'; rarity: 'uncommon' | 'rare' | 'epic' | 'relic' } | { kind: 'slot'; slot: 5 | 6 | 7 | 8 };
  export interface ListEntry { id: MilestoneId; climb: number; day: number; buy: ListBuy; replay?: boolean }
  export const SHOPPING_LIST: ListEntry[];       // climb I six; climb II the six again (replay: true), slot-8 day 25, first-relic day 40
  export type Curve = (number | undefined)[];    // index = climb day (1-based)
  export function incomeCurve(results: RunResult[], climb: number): Curve;
  export function listPrice(buy: ListBuy, sheet?: PriceSheet): number;   // shopPrice(rarity) or sheet.slots[slot - 5]
  export interface ListPrice { entry: ListEntry; spendable?: number; raw?: number; price?: number }
  export function priceFromList(curves: Curve[], sheet?: PriceSheet): ListPrice[];         // curves[climb - 1]; non-replay entries
  export function affordDays(curves: Curve[], sheet?: PriceSheet): Partial<Record<MilestoneId, number>>;  // climb day
  export function listSets(prices: ListPrice[], sheet?: PriceSheet): string[];
  ```

The rules, which the tests pin:
- `incomeCurve(results, c)[d]`: the median, over runs still in climb `c` on its day `d`, of gold earned in the climb through that day less gold lost to deaths (pouch gold counts). Undefined from the first day fewer than half of the runs that began the climb are still in it.
- Spendable on a day = `(1 − sheet.talentShare.balanced) × curve[day]`.
- `priceFromList` walks the list in order, keeping each climb's running total. A non-replay entry's `raw` = spendable on its day − the total before it; `price = roundPrice(raw)` when `raw > 0`, else undefined; the total grows by `price ?? 0`. A replay entry adds its climb I entry's price. An entry past the curve's end has undefined `spendable`, `raw` and `price`.
- `affordDays`: per non-replay entry, the first climb day spendable covers the running total through it at the sheet's prices (`listPrice`; replays included).
- `listSets`: `PRICES.items.<rarity>=<roundPrice(price / sheet.shopShare)>` per priced item, then `PRICES.slots=[…]` with each priced slot's price and the sheet's for the rest; entries without a price are left out.

- [ ] **Step 1: Write the failing tests**

Build runs as in `report.spec.ts` (`run(hits, fill)`), with a test sheet `SHEET = { ...PRICES, shopShare: 0.5, talentShare: { balanced: 1 / 3, light: 0.1 } }` so spendable = ⅔ of the curve and shop = half of catalog exactly.

```ts
const line = (perDay: number, days: number): Curve => [undefined, ...Array.from({ length: days }, (_, i) => perDay * (i + 1))];

it('prices each buy from the gold spendable on its day, after the buys before it', () => {
  const prices = priceFromList([line(150, 30), line(300, 44)], SHEET);
  expect(prices.map((p) => [p.entry.id, p.price])).toEqual([
    ['first-uncommon', 200], ['slot-5', 200], ['first-rare', 200], ['first-epic', 900], ['slot-6', 400], ['slot-7', 600],
    ['slot-8', 2500], ['first-relic', 3000],
  ]);
});

it('lands every afford day on the list day when the sheet holds the list prices', () => {
  const sheet = { ...SHEET, items: { ...SHEET.items, uncommon: 400, rare: 400, epic: 1800, relic: 6000 }, slots: [200, 400, 600, 2500] };
  expect(affordDays([line(150, 30), line(300, 44)], sheet)).toEqual({
    'first-uncommon': 2, 'slot-5': 4, 'first-rare': 6, 'first-epic': 15, 'slot-6': 19, 'slot-7': 25, 'slot-8': 25, 'first-relic': 40,
  });
});

it('leaves out a price at or under 0, and one past the curve', () => {
  const flat = line(150, 30).map((g, d) => (d >= 15 && d <= 19 ? 2250 : g));   // no income days 16–19
  const prices = priceFromList([flat, line(300, 30)], SHEET);
  const slot6 = prices.find((p) => p.entry.id === 'slot-6')!;
  expect(slot6.raw).toBeLessThanOrEqual(0);
  expect(slot6.price).toBeUndefined();
  expect(prices.find((p) => p.entry.id === 'first-relic')!.spendable).toBeUndefined();
  const sets = listSets(prices, SHEET);
  expect(sets).toContain('PRICES.items.rare=400');
  // The 6th slot's ≤0 adds nothing to the total, so the 7th is 2500 − 1500.
  expect(sets.find((s) => s.startsWith('PRICES.slots='))).toBe(`PRICES.slots=[200,${SHEET.slots[1]},1000,2500]`);
  expect(sets.some((s) => s.startsWith('PRICES.items.relic'))).toBe(false);
});

it('reads the income curve from runs still in the climb, while half are', () => {
  // run A: climbStarts [1, 31]; run B: [1, 21]; both 100 kill gold a day in climb I.
  // incomeCurve(…, 1)[10] === 1000; [25] === 2500 (A alone is half); [31] === undefined.
});

it('takes gold lost to deaths off the curve', () => {
  // one run, 100 a day, a 50 'death' loss on day 5: [4] === 400, [5] === 450.
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run scripts/sim/economy/shoppingList.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `shoppingList.ts`**

Header comment: the §9 shopping list as a pricing yardstick (not how the sim plays), the two picks from Global Constraints, and that replays are there because prestige wipes slots and items.

- [ ] **Step 4: Run the tests**

Run: `npx vitest run scripts/sim/economy/`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/economy/shoppingList.ts scripts/sim/economy/shoppingList.spec.ts
git commit -m "Add the shopping-list yardstick: income curve, list prices and afford days"
```

---

### Task 5: Shopping-list tables in the report

**Files:**
- Modify: `scripts/sim/economy/report.ts`
- Test: `scripts/sim/economy/report.spec.ts`

**Interfaces:**
- Consumes: Task 4's `SHOPPING_LIST`, `incomeCurve`, `priceFromList`, `affordDays`, `listPrice`, `listSets`; `checkTarget`, `checkBetween`; `LABELS`.
- Produces:
  ```ts
  export const LIST_HEAD = ['Buy', 'List', 'Price', 'Afford', 'Purchase', 'Days late', '×', 'Light', '', 'Heavy', ''];
  export function purchaseGap(entry: ListEntry, afford: number | undefined, hit: Hit | undefined): { late: string; ratio: string };
  export function listTable(byPayer: Record<PayerKind, RunResult[]>): string[][];
  export const LIST_PRICE_HEAD = ['Buy', 'List', 'Spendable', 'From list', 'Sheet'];
  export function listPriceTable(free: RunResult[]): { rows: string[][]; sets: string[] };
  ```

Rules:
- `purchaseGap`: no hit or no afford day → `{ late: '—', ratio: '—' }`. Hit in an earlier climb than the entry's → `{ late: 'climb sooner', ratio: '—' }`; a later climb → `{ late: 'climb later', ratio: '—' }`. Same climb: `late` = `hit.climbDay − afford` (negative when bought before the afford day), ratio = `hit.climbDay / afford` (one decimal). No verdict.
- `listTable` row per non-replay entry: label, list day (`I·6`), sheet price, free afford (`I·6` or `—`), free purchase (`cell(hit)`), days late, ratio, light afford, `checkBetween(light, free, heavy)` on afford days, heavy afford, `checkTarget({ ofFree: 0.5 }, { day: heavy, climb, climbDay: heavy }, 30, freeAfford)`.
- `listPriceTable` row per non-replay entry: label, list day, spendable (rounded, or `—`), derived price (`≤0` when `raw <= 0`, `—` past the curve), sheet price; `sets` from `listSets`.
- `printEconomy` prints, after the income table: `== Shopping list (time to afford vs time to purchase)`, then `== Prices from the shopping list (free)` and a line `To apply: --set <set> --set <set> …`.

- [ ] **Step 1: Write the failing tests**

Patch `PRICES` to Task 4's round-trip sheet (shop 50%, talent share 1/3, items uncommon/rare/epic/relic 400/400/1800/6000, slots `[200, 400, 600, 2500]`) in `beforeEach` and restore it after (the `structuredClone` pattern from `shopper.spec.ts`). `run()` takes `climbStarts` (default `[1, 31]`). `fill150`/`fill300` log that much kill gold every day 1–74, climb 1 through day 30 and climb 2 after, with `climbStarts: [1, 31, 75]`.

```ts
it('sets time to purchase beside time to afford', () => {
  const free = [run({ 'first-rare': at(9), 'first-epic': { day: 40, climb: 2, climbDay: 10 } }, fill150)];
  const heavy = [run({ 'slot-8': at(20) }, fill300)];
  const rows = listTable({ free, light: free, heavy });
  const rare = rows.find((r) => r[0] === 'First rare')!;
  expect(rare.slice(1, 7)).toEqual(['I·6', '200', 'I·6', 'd9 (I·9)', '3', '1.5']);
  expect(rare[9]).toBe('I·3');
  expect(rare[10]).toBe('hit');
  expect(rows.find((r) => r[0] === 'First epic')!.slice(5, 7)).toEqual(['climb later', '—']);
  expect(rows.find((r) => r[0] === '7th slot')!.slice(4, 7)).toEqual(['—', '—', '—']);
});

it('reads a climb II buy made in climb I as a climb sooner', () => {
  expect(purchaseGap(SHOPPING_LIST.find((e) => e.id === 'slot-8' && !e.replay)!, 25, at(20))).toEqual({ late: 'climb sooner', ratio: '—' });
});

it('shows a buy made before its afford day as negative days late', () => {
  expect(purchaseGap(SHOPPING_LIST.find((e) => e.id === 'first-epic')!, 15, at(12))).toEqual({ late: '-3', ratio: '0.8' });
});

it('prints the prices from the list and the --set line', () => {
  const { rows, sets } = listPriceTable([run({}, fill150)]);
  expect(rows.find((r) => r[0] === 'First epic')!.slice(1, 4)).toEqual(['I·15', '1500', '900']);
  expect(sets).toContain('PRICES.items.epic=1800');
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run scripts/sim/economy/report.spec.ts`
Expected: FAIL — `listTable` not exported.

- [ ] **Step 3: Implement as in Interfaces and Rules**

- [ ] **Step 4: Run the tests and a short sim**

Run: `npx vitest run scripts/sim/`
Expected: PASS.
Run: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 3 --players decent --talents balanced`
Expected: both shopping-list tables print, no NaN, a `To apply:` line.

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/economy/report.ts scripts/sim/economy/report.spec.ts
git commit -m "Print the shopping list's time to afford against time to purchase, and the prices it gives"
```

---

### Task 6: Income curve, unspent gold, pouch share, the climbs table and climb length per style

**Files:**
- Modify: `scripts/sim/economy/report.ts`
- Test: `scripts/sim/economy/report.spec.ts`

**Interfaces:**
- Consumes: Task 3's `count` rows and `firstDay`; Task 4's `incomeCurve`.
- Produces:
  ```ts
  export const CURVE_DAYS = [3, 7, 10, 14, 21, 28];
  export function curveTable(results: RunResult[]): string[][];   // per climb I–V: incomeCurve at each CURVE_DAYS day, '—' past its end
  export const UNSPENT_HEAD = ['Climb', 'Held at ⅔', 'Lost at prestige', 'Share of gold'];
  export function unspentTable(results: RunResult[]): string[][];
  export const POUCH_CAP = 0.4;
  export const POUCH_HEAD = ['Climb', 'Light', 'Heavy', 'Check'];
  export function pouchTable(light: RunResult[], heavy: RunResult[]): string[][];
  export const CLIMB_HEAD = ['Climb', 'Days', 'Kills a day', 'Gold a kill', 'Kills d1–3', '5th slot', 'Buys a week', 'Shop share'];
  export function climbTable(results: RunResult[]): string[][];
  export function styleLengths(byStyle: Record<TalentStyle, RunResult[]>): string[][];   // [style, I, II, III, IV, V, rank V day]
  ```

Per finished climb I–V (as `incomeTable` reads them), medians per run:
- Unspent: gold held on the climb day at ⅔ of its length (earned − spent − lost through that day), gold lost at prestige, and that loss as a % of the climb's gold earned.
- Pouch: pouch gold / all gold earned in the climb, as a %, light and heavy; check `'over'` when heavy is above `POUCH_CAP`, else `'ok'`.
- Climbs: kills a day (count kills / length), gold a kill (kill gold / kills), kills on climb days 1–3, the climb day of the climb's first slot buy (`firstDay` on `count|slots`; `—` when under half the runs bought one), buys a week (shop + catalog + slots + upgrades counts / (length / 7), one decimal), shop share of item buys by count (`—` with none).
- Style lengths: each style's median climb lengths and `climbStarts[5]` (the day rank V lands), `—` when under half got there.

`printEconomy` prints the income curve (free) after the income table; after the target table: unspent (free), pouch share, then after the days-saved tables: climbs (free, then heavy), and the style lengths next to the free talent-style table. The "Not simmed" line adds "class change mid-run".

- [ ] **Step 1: Write the failing tests**

One test per table on a synthetic run. Curve: 100 a day in climb I (`climbStarts: [1, 31]`) → climb I row `['I', '300', '700', '1000', '1400', '2100', '2800']`. Climbs table: climb I of 30 days, 2 kills of 100 gold a day on days 1–3 and one a day on days 4–30 (33 kills), the first slot on day 4, 6 buys (4 shop, 1 catalog, 1 slot) → row `['I', '30', '1.1', '100', '6', '4', '1.4', '80%']`. Unspent: 100 earned a day, 50 spent a day, 1,500 lost at prestige on day 30 → `['I', '1000', '1500', '50%']`. Pouch: heavy 600 of 1,200 from pouches → `['I', …, '50%', 'over']`. Style lengths: eager climbs `[1, 21, 51, 91, 141, 201]` → `['eager', '20', '30', '40', '50', '60', 'd201']`.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run scripts/sim/economy/report.spec.ts`
Expected: FAIL — functions not exported.

- [ ] **Step 3: Implement as in Interfaces**

- [ ] **Step 4: Run the tests and the full economy sim**

Run: `npx vitest run scripts/sim/`
Expected: PASS.
Run: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 20`
Expected: every table prints within the cap; save the output to the scratchpad as `baseline.txt` for Task 7.

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/economy/report.ts scripts/sim/economy/report.spec.ts
git commit -m "Report the income curve, unspent gold, pouch share, per-climb buys and kills, and climb length per talent style"
```

---

### Task 7: Re-price from the shopping list

**Files:**
- Modify: `scripts/sim/economy/prices.ts` (`items` uncommon–relic, `slots`)
- Modify (only if a fixed sheet test moves): `scripts/sim/economy/prices.spec.ts`

- [ ] **Step 1: Apply the list prices**

From `baseline.txt`, take the `To apply:` line and run:
`perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 20 --only <the --set flags>`
Expected: in the shopping-list table, every free afford day is within a day of its list day.

- [ ] **Step 2: Iterate once**

The new prices move what the random player buys and so its income a little. Take this run's `To apply:` line and run once more. Stop when every derived price is within 5% of the one before, or after this second pass; note which prices still moved.

- [ ] **Step 3: Write the prices into `PRICES`**

Edit `items` (uncommon, rare, epic, relic) and `slots`; refresh the header comment's date. Talent bands, ladders, Health Potion and common stay.

- [ ] **Step 4: Run the tests and the full sim**

Run: `npx vitest run scripts/sim/`
Expected: PASS (`shopper.spec.ts` uses its own fixed sheet; update `prices.spec.ts`'s literal prices if they read the real sheet).
Run: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 20`, save as `repriced.txt`.
Expected: afford days on the list days; read off which list buys come in most days late and whether skin, dungeon, top node and tree full moved.

- [ ] **Step 5: Commit**

```bash
git add scripts/sim/economy/prices.ts scripts/sim/economy/prices.spec.ts
git commit -m "Re-price shop items and slots from the shopping list"
```

---

### Task 8: The experiments, and the numbers write-up

**Files:**
- Modify: `docs/superpowers/specs/2026-12-01-economy-numbers.md` (rewrite)

- [ ] **Step 1: Run the four experiments**

Each against today's sheet (the `--set` variant prints after the baseline), `--seeds 20 --players decent --talents balanced`, capped at 180s, output saved to the scratchpad:

| Experiment | Flags |
|---|---|
| Gold Pouch 3 vs 2 boss kills | `--set PRICES.gems.pouch.bossKills=2` |
| Sell on swap 10% vs 20% | `--set PRICES.sellShare=0.2` |
| Weekly shop 60% vs 70% | `--set PRICES.shopShare=0.7` |
| Balanced talent share 33% vs 40% vs 45% | `--set PRICES.talentShare.balanced=0.4`, then `--set PRICES.talentShare.balanced=0.45 --only` |

If the heavy payer's pouch share is still `over` at 2 kills, also run `--set PRICES.gems.pouch.bossKills=2 --set PRICES.gems.pouch.everyDays=2 --only` (§10's "the once-a-day limit may need tightening").

Expected: each run finishes inside the cap. Per experiment, note what moved: list prices (`Prices from the shopping list`), purchase days and days late against today's, the five targets, pouch share and unspent gold.

- [ ] **Step 2: Rewrite the numbers doc**

Keep its voice (plain, short, tables). Sections:
1. The price sheet (from the list), with stage 0's prices beside it.
2. The shopping list: list day, price, time to afford for free, light and heavy, and the free player's time to purchase, days late and ratio. Call out the buys that come in most days late, by comparison, not against a limit. Flag my two picks (rare to day 6; climb II: 8th slot day 25, relic day 40) for the user.
3. The other targets (top node, tree full, relic, skin, dungeon).
4. Unspent gold per climb: does every climb still have something to save for.
5. Gems: pouch share against 40%, days saved per 100 gems, second chances.
6. Climbs: kills a day, gold a kill, first 3 days, buys a week, shop vs catalog, climb length per talent style.
7. Experiments: one small table each (today vs changed), and my recommendation per experiment.
8. Still open for the user: any buy that comes in far later than the rest, any target missed, and the free-gem cut (still gated by price, stage 0 §4).
9. Not simmed: the shop's lean toward unfound items, class change mid-run, EXP Potions, dungeons themselves, what enchants, Overdrive and rerolls do.

Drop stage 0's answered sections (§3.1's buying-order question, §5.1's level-11 stock).

- [ ] **Step 3: Commit**

```bash
git add docs/superpowers/specs/2026-12-01-economy-numbers.md
git commit -m "Economy numbers: prices from the shopping list, purchase days and the four experiments"
```
