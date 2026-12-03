# Economy rework, stage 2 (Shop) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the daily shop with one Wares screen (4 weekly unfound items, deals when they run short, over a permanent shop at 60%), restock for gems, and split the Shop into Wares · Upgrades · Supplies · Looks with the potions, Streak Freeze and Gold Pouch on Supplies.

**Architecture:** The weekly stock and the found-items list live on the **account** (`Account.weeklyStock`, `Account.foundItemIds`), so a death or a prestige keeps them, as the sim does. The sim's `drawStock` / `stockBand` move into `src/game-engine/shop.ts` unchanged (same rng calls) and the sim imports them, with the stock bands, shares and restock numbers in `constants/economy.ts`, so game and sim can't drift. Potions move to a new `supplies.ts` with their 3-day window on `Character.potions`. The old daily stock (headline, gem wares, gold restock) goes.

**Tech Stack:** Vue 3, Pinia, TypeScript, SCSS, vitest (`npm run test:unit`), vue-tsc (`npm run build`), the run sim (`npm run sim`).

**Spec:** `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§7 items, §8 shop layout, §12 stage 2, §13 current saves, §14 left to the builder). The numbers: `scripts/sim/economy/prices.ts`.

## Global Constraints

- Prices (the sim sheet, verbatim): weekly price = `ITEM_PRICES` (common 30 / uncommon 235 / rare 375 / epic 1,235 / relic 2,110); permanent shop `CATALOG_SHARE = 0.6`; deal `DEAL_SHARE = 0.3`; both through `roundPrice`. So catalog 20 / 140 / 225 / 740 / 1,265 and deal 10 / 70 / 115 / 370 / 635.
- Weekly stock (§7, the sim's `PRICES.stock`): 4 items; levels 1–4 all rares; 5–29 2 epics + rares; 30+ 1–3 epics + rares, a relic at 1/3; at most one relic; after 2 relic-less stocks in a band that can stock relics, the next has one; only items the account never found, then deals (found items) in slots nothing unfound can fill. The band is the hero's level when the stock is drawn. Turns over on the Monday week (`weekStartOf`), and only then or on a gem restock.
- Permanent shop (§7): every common and uncommon (`CATALOG_ALL`), found or not, plus every item the account ever found; kept through prestige. Unfound rares and up show as dark silhouettes, sorted by rarity.
- Restock (§7 + sim sheet): `RESTOCK_GEMS = 10`, `RESTOCK_CAP = 1` a day; redraws the whole week's four; doesn't touch the relic count or the potions.
- Current saves (§13): the found list starts from the hero's current `ownedItemIds`; nothing back-dated, no refund.
- Out of scope (stage 3): gem prices and the free gem cut, the Gold Pouch's numbers (stays 15 gems / 3 kills), class change, skins at new prices.
- UI: mobile first, tap targets ~44px, safe areas respected, nothing behind hover; Pixel-cut look; no `localStorage` outside `src/store/`. Terse in-world text (no "login bonus" style wording).
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage with `git add -A`.
- Build on `main`. Stages 1 and 2 go out together: **ask the user before pushing** (push deploys to the 3 players).
- `vue-tsc -b` checks `src/` (specs too), not `scripts/`; the sim is checked by running it. Sim runs are capped: `perl -e 'alarm 180; exec @ARGV' npm run sim -- …`.
- Code reads like its neighbours: a plain-English header comment per file, one doc comment per export, short names. Two `HabitList.spec` hint tests are known to flake; rerun them alone first.

## Review Focus

- A weekly item the hero finds by a drop mid-week, then swaps away: it's now found, so it sells at the deal price, not full price (cheaper than the permanent shop's 60%). (Task 5.)
- Death or prestige mid-week: the same four stay, bought ones still read Out of stock; a prestiged hero at level 1 keeps the old week's epics until Monday. (Task 5.)
- Restock twice in a day, or with 9 gems, or on a fallen hero: refused, nothing spent, the key shows why. (Task 5, Task 7.)
- An old save: `foundItemIds` missing reads as empty and is seeded from the held items on load; an old `character.shop` is ignored. (Task 3.)
- The permanent shop lists an item the hero is wearing: it reads Owned, not buyable; a held relic bought again is impossible. (Task 6.)

---

## File structure

| File | Job |
|---|---|
| `docs/mockups/shop-wares.html` | The mock the user picks the Wares / Supplies layout from |
| `src/game-engine/constants/economy.ts` | Catalog/deal shares, `WEEKLY_STOCK`, restock gems; the old daily-stock numbers go |
| `src/game-engine/shop.ts` | Weekly stock (drawn, restocked, bought), permanent shop, `sellItem`, `standing` |
| `src/game-engine/supplies.ts` (new) | Potions, moved from `shop.ts`, their window on `Character.potions` |
| `src/game-engine/account.ts`, `types.ts` | `foundItemIds`, `recordFound`, `WeeklyStock` |
| `src/store/accountStore.ts`, `plugins/accountTracking.ts`, `shopSeenStore.ts`, `tabStore.ts`, `activityLogStore.ts` | Store the above; found tracking; the Wares dot by week; the 4th side; restock in gems |
| `src/composables/useShop.ts`, `useShopNews.ts` | Run the shop against the stores |
| `src/components/shop/ShopWares.vue` (new, replaces `ShopItems.vue`), `ShopSupplies.vue` (new), `ShopCounter.vue`, `ShopServices.vue`, `ShopScene.vue` | The four sides |
| `src/components/character/HeroDetails.vue` | The Hero tab's button to the permanent shop |
| `scripts/sim/economy/prices.ts`, `shopper.ts` | The sim reads the engine's numbers and stock draw |

Tests sit next to each file as `*.spec.ts`. Run one with `npx vitest run <path>`.

---

### Task 1: Mock the Wares and Supplies sides

**Files:**
- Create: `docs/mockups/shop-wares.html`

- [ ] **Step 1: Build the mock.** Quick, in the Pixel-cut look with real item icons (`public/sprites/items/`) and the real shop scene, phone width. Three options for the Wares side, each showing: the four-way switch (Wares · Upgrades · Supplies · Looks, icons Sword / HandCoins / FlaskConical / Shirt); "This week" with a "5d left" ribbon, 2 epics + 2 rares, one shown as a deal (30% tag) and one Out of stock; the Restock key (10 gems, "1 a day"); the permanent shop grouped by rarity, best first, with found rows priced and unfound rares+ as dark silhouettes, and a held item reading Owned. Options to vary: (A) rows throughout, (B) the four on a 2×2 velvet grid over rows, (C) permanent shop as an icon grid that opens the item on tap. Plus one Supplies view: Potions rows, then a "For gems" block with Streak Freeze and Gold Pouch.

- [ ] **Step 2: Show the user and wait for a pick.** Open it in the browser; record the pick (and any changes) in this plan under Task 7 before Task 7 starts. Engine Tasks 2–6 don't wait on it.

- [ ] **Step 3: Commit** `git add -A && git commit -m "Mock the weekly Wares side"`.

---

### Task 2: Weekly stock numbers and draw in the engine, read by the sim

**Files:**
- Modify: `src/game-engine/constants/economy.ts`, `src/game-engine/shop.ts`, `src/game-engine/index.ts`
- Modify: `scripts/sim/economy/prices.ts`, `scripts/sim/economy/shopper.ts`
- Test: `src/game-engine/economy.spec.ts`, `src/game-engine/shop.spec.ts` (new `describe('drawStock')`), `scripts/sim/economy/shopper.spec.ts` and `prices.spec.ts` (must still pass)

**Interfaces:**
- Produces in `constants/economy.ts`: `CATALOG_SHARE = 0.6`, `DEAL_SHARE = 0.3`, `CATALOG_ALL: readonly ItemRarity[] = ['common', 'uncommon']`, `catalogPrice(rarity): number`, `dealPrice(rarity): number`, `RESTOCK_GEMS = 10`, `RESTOCK_CAP = 1`, types `StockCount`, `StockBand`, `StockRules` (`{ size; bands: StockBand[]; relicAfterDry; unfoundOnly }`, moved from the sim's `prices.ts`), and `WEEKLY_STOCK: StockRules` with the sim's values.
- Produces in `shop.ts`: `stockBand(level: number, stock?: StockRules): StockBand` and `drawStock(character, rng, stock?, forceRelic?, found?): { itemIds: string[]; deals: string[] }`, moved from `shopper.ts` **verbatim** (same rng calls in the same order).

- [ ] **Step 1: Note the base commit.** Record `git rev-parse HEAD`; Task 10 compares the sim there.
- [ ] **Step 2: Write the failing tests.** In `economy.spec.ts`: `catalogPrice` for common…relic is `20 / 140 / 225 / 740 / 1265`; `dealPrice` is `10 / 70 / 115 / 370 / 635`; `WEEKLY_STOCK` equals the band table in Global Constraints. In `shop.spec.ts`, move the sim's `describe('drawStock')` cases from `shopper.spec.ts` (imports pointed at the engine).
- [ ] **Step 3: Run** `npx vitest run src/game-engine/economy.spec.ts src/game-engine/shop.spec.ts` — FAIL (names not exported).
- [ ] **Step 4: Move the code.** First rename `shop.ts`'s private daily `drawStock` to `drawDailyStock` (Task 7 deletes it). Types and `WEEKLY_STOCK` into `economy.ts`; `stockBand`, `drawStock` into `shop.ts` (exported from `index.ts`). In the sim: `PRICES.stock` becomes `{ ...WEEKLY_STOCK, bands: [...WEEKLY_STOCK.bands] }` (still patchable), `catalogShare`, `dealShare`, `catalogAll`, `gems.restock`, `gems.restockCap` read the engine constants, `StockBand` re-exported from the engine; `shopper.ts` imports `drawStock`/`stockBand` from the engine and re-exports them so its spec keeps working.
- [ ] **Step 5: Run** the two engine specs and `npx vitest run scripts/sim/economy` — PASS. Run `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 5` — completes.
- [ ] **Step 6: Commit** `git add -A && git commit -m "Economy stage 2: the weekly stock's numbers and draw live in the engine"`.

---

### Task 3: The account remembers every item found

**Files:**
- Modify: `src/game-engine/account.ts`, `src/store/accountStore.ts`, `src/store/plugins/accountTracking.ts`
- Test: `src/game-engine/account.spec.ts`, `src/store/accountStore.spec.ts`

**Interfaces:**
- Produces: `Account.foundItemIds?: string[]` (missing = none; every item that ever entered a hero's `ownedItemIds`, drops still in the popup included, as the sim counts); `recordFound(account: Account, itemIds: readonly string[]): Account` (the same account when nothing is new); `foundOf(account): readonly string[]`; store action `accountStore.recordFound(itemIds)`.

- [ ] **Step 1: Write the failing tests.** `recordFound` appends only new ids in order and returns the same object when none are new; `foundOf({})` is `[]`. Store spec: after `initializeStores` on a save whose character holds `['a','b']` and whose account has no `foundItemIds`, the account's list is `['a','b']`; a later `characterStore.setCharacter` adding `'c'` makes it `['a','b','c']`; removing `'a'` from the hero keeps it found.
- [ ] **Step 2: Run** the two specs — FAIL.
- [ ] **Step 3: Implement.** `accountTracking`'s subscribe also calls `accountStore.recordFound(state.character.ownedItemIds)`, and `setupAccountTracking` calls it once at wiring (it runs after hydration), which seeds old saves.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: the account remembers every item found"`.

---

### Task 4: Potions move to Supplies with their own window

**Files:**
- Create: `src/game-engine/supplies.ts`, `src/game-engine/supplies.spec.ts`
- Modify: `src/game-engine/shop.ts`, `src/game-engine/types.ts`, `src/game-engine/index.ts`, `src/game-engine/shop.spec.ts`

**Interfaces:**
- Produces: `TonicId`, `TONIC_DEFS`, `tonicEffect`, `potionWindowKey`, `tonicState`, `buyTonic` in `supplies.ts`, same signatures as today. `Character.potions?: { key: string; sold: TonicId[] }` replaces `ShopStock.potionsKey` / `potionsSold`; a fresh character has none, so a death still brings them back. `buyTonic` no longer needs a shop stock.

- [ ] **Step 1: Move the potion tests** from `shop.spec.ts` to `supplies.spec.ts`, dropping the "needs a shop stock" and "restock puts them back" cases, and add: a character with no `shop` buys a Health Potion (60 gold) and the row then reads `out` until the 3-day window turns.
- [ ] **Step 2: Run** `npx vitest run src/game-engine/supplies.spec.ts` — FAIL.
- [ ] **Step 3: Move the code** to `supplies.ts`, reading and writing `character.potions`; the old `restockShop` stops refilling potions; drop `potionsKey`/`potionsSold` from `ShopStock`.
- [ ] **Step 4: Run** `npx vitest run src/game-engine` and `npx vue-tsc -b` — PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: potions keep their own 3-day window"`.

---

### Task 5: The week's stock on the account: draw, buy, restock

**Files:**
- Modify: `src/game-engine/shop.ts`, `src/game-engine/types.ts`, `src/game-engine/account.ts` (the field), `src/game-engine/index.ts`
- Test: `src/game-engine/shop.spec.ts`

**Interfaces:**
- Consumes: `drawStock`, `stockBand`, `WEEKLY_STOCK`, `dealPrice`, `RESTOCK_GEMS`, `RESTOCK_CAP` (Task 2), `foundOf` (Task 3).
- Produces (types in `types.ts`, field on `Account`):
  - `interface WeeklyWare { itemId: string; deal?: true; sold?: true }`
  - `interface WeeklyStock { weekKey: string; wares: WeeklyWare[]; dryStocks: number; restockDayKey?: string; restocks?: number }`; `Account.weeklyStock?: WeeklyStock`
  - `stockWeek(account: Account, character: Character, dayKey: string, rng: Rng): Account`
  - `weekDaysLeft(dayKey: string): number` (7 on a Monday, 1 on a Sunday)
  - `weeklyPrice(account: Account, ware: WeeklyWare): number` — `dealPrice` when `deal` or the item is now found, else `ITEM_PRICES`.
  - `weeklyState(account, character, ware): 'buy' | 'short' | 'sold' | 'owned'`
  - `buyWeekly(account, character, itemId): { account: Account; character: Character; item: ItemDef; price: number } | null`
  - `restockState(account: Account, dayKey: string): { gems: number; status: 'buy' | 'short' | 'used' }`
  - `restockWeek(account, character, dayKey, rng): Account | null` (gems already taken off the returned account)

- [ ] **Step 1: Write the failing tests** in `shop.spec.ts` (`describe('the weekly stock')`), with a seeded rng:
  - `stockWeek` on an account with no stock draws 4 wares with `weekKey = weekStartOf(dayKey)`; called again any day that week returns the same account object.
  - At level 3 all four are rares; at level 12, 2 epics and 2 rares; none is in `foundItemIds` or held by the hero.
  - Relic guarantee: at level 30 with `dryStocks: 2` the next stock holds exactly one relic and `dryStocks` becomes 0; a relic-less stock at level 30 adds 1; any stock at level 12 sets it to 0.
  - With every rare and epic found, the four come back as `deal: true` wares of found items.
  - `weekDaysLeft('2026-11-30')` (a Monday) is 7, `weekDaysLeft('2026-12-06')` is 1.
  - `buyWeekly` takes `ITEM_PRICES.epic` (1,235) gold for an epic ware, adds it to `ownedItemIds`, marks it `sold`, records a relic earned for a relic; 1,234 gold → null, nothing changed; a fallen hero → null; a second buy → null (`sold`).
  - A full-price ware whose item is in `foundItemIds` but not held prices at `dealPrice` (rare 115).
  - `restockState` reads `buy` with 10 gems, `short` with 9, `used` after one restock the same day, `buy` again the next day.
  - `restockWeek` takes 10 gems, redraws (keeps `weekKey` and `dryStocks`), sets `restockDayKey`/`restocks`; null when `used`, `short`, without this week's stock, or for a fallen hero.
- [ ] **Step 2: Run** `npx vitest run src/game-engine/shop.spec.ts` — FAIL.
- [ ] **Step 3: Implement** in `shop.ts`. `stockWeek`: band = `stockBand(character.level)`; `forceRelic` when the band's `relicChance > 0` and `dryStocks >= WEEKLY_STOCK.relicAfterDry`; `found` = `new Set(foundOf(account))`; new `dryStocks` = 0 when the band can't stock relics or a relic was drawn, else previous + 1 (as `shopper.ts` `spendGold` does). Leave the old daily-stock functions in place for Task 7 to remove.
- [ ] **Step 4: Run** — PASS. The new names sit beside the old daily ones (`wareState`, `buyWare`) until Task 7 removes those.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: a weekly stock on the account, restocked for gems"`.

---

### Task 6: The permanent shop (engine)

**Files:**
- Modify: `src/game-engine/shop.ts`, `src/game-engine/index.ts`
- Test: `src/game-engine/shop.spec.ts`

**Interfaces:**
- Consumes: `catalogPrice`, `CATALOG_ALL` (Task 2), `foundOf` (Task 3), `standing`.
- Produces:
  - `catalogEntries(account: Account): { item: ItemDef; found: boolean }[]` — every item in `ITEM_CATALOG`, relic first down to common, catalog order within; `found` true for `CATALOG_ALL` rarities and found ids.
  - `catalogState(account, character, itemId): 'buy' | 'short' | 'owned' | 'unfound'`
  - `buyCatalog(account, character, itemId): { character: Character; item: ItemDef; price: number } | null` (the account doesn't change)

- [ ] **Step 1: Write the failing tests** (`describe('the permanent shop')`): an empty account lists all 94 items, every common and uncommon found, every rare/epic/relic not; order is relic → common; after `recordFound` of one epic it reads found. `catalogState` is `unfound` for an unfound rare, `owned` for a held item, `short` below `catalogPrice`, else `buy`. `buyCatalog` of a found epic takes 740 gold, adds it to `ownedItemIds`, records a relic earned for a relic; null for `unfound`, `owned`, `short`, or a fallen hero.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: the permanent shop"`.

---

### Task 7: The Wares side, and the daily stock goes

**Mock pick (the user, 2026-12-02):** B's velvet 2×2 for this week's four, C's icon grid (tap an icon to see its row and buy) for the permanent shop. `docs/mockups/shop-wares.html`.

**Files:**
- Create: `src/components/shop/ShopWares.vue`, `src/components/shop/ShopWares.spec.ts`
- Delete: `src/components/shop/ShopItems.vue`, and `ShopFeatured.vue` unless the pick uses it
- Modify: `src/composables/useShop.ts`, `useShop.spec.ts`, `src/store/accountStore.ts`, `src/store/activityLogStore.ts`, `src/components/ui/ActivityLog.vue`, `src/components/shop/ShopCounter.vue`
- Modify (removal): `src/game-engine/shop.ts`, `constants/economy.ts`, `constants/tuning.ts`, `types.ts`, `index.ts`, their specs

**Interfaces:**
- Consumes: Tasks 5 and 6.
- Produces in `useShop()`: `week` (computed `WeeklyStock | null`), `daysLeft`, `ensureStock()`, `buy(itemId)` (weekly, through `offerItem` as today), `buyFromCatalog(itemId)` (through `offerItem`), `restock()`, `restockRow` (computed `restockState`), plus the potion functions unchanged. Store actions: `accountStore.setWeeklyStock(stock)` or a `stockWeek`/`restockWeek` pair, the implementer's pick, all account writes through the store.
- Log entry: `{ kind: 'shop-restocked'; gold?: number; gems?: number }` — new entries carry `gems`; the log shows the gem icon for those, the old gold line for old ones.

- [ ] **Step 1: Write the failing tests.** `useShop.spec.ts`: `ensureStock` draws this week's four onto the account and a second call changes nothing; `buy` of a weekly ware offers it at its price and paying takes the gold and marks it sold; `buyFromCatalog` of a found epic offers it at 740; `restock` with 10 gems spends them, logs `{ kind: 'shop-restocked', gems: 10 }`, and a second restock that day returns false. `ShopWares.spec.ts`: mounted with a stocked account it shows four weekly rows, the "Nd left" ribbon, a deal tag on a deal, Out of stock on a sold ware; the permanent shop shows a found epic with its price, an unfound rare as a silhouette with no buy button, and the hero's worn item as Owned; the restock key is disabled with the label for `used`.
- [ ] **Step 2: Run** both specs — FAIL.
- [ ] **Step 3: Implement** `useShop` and `ShopWares.vue` to the picked layout; the permanent shop's heading carries `id="catalog"` (Task 9 scrolls to it). `ShopCounter` shows `ShopWares` for the `items` side.
- [ ] **Step 4: Remove the daily stock.** Delete `drawDailyStock` / `drawOne` / `pickSome` / `stockShop` / `restockShop` / `wareState` / `buyWare`, `warePrice` (economy.ts), `shopRarityShares`, `headlineFloor`, `ShopStock`, `ShopWare`, `Character.shop`, `SHOP_STOCK`, `GEM_WARE_PRICES`, `RESTOCK_GOLD`, `restockFee`, `TUNING.SHOP_EARLY_RARITY_SHARES`, and their tests. An old save's `character.shop` key is left in the JSON, unread. Then `grep -rn "stockShop\|restockShop\|restockFee\|SHOP_STOCK\|GEM_WARE_PRICES\|warePrice\|headlineFloor\|shopRarityShares\|SHOP_EARLY_RARITY_SHARES\|ShopStock\|ShopWare\b" src scripts` finds nothing.
- [ ] **Step 5: Run** `npm run test:unit` and `npm run build` — PASS.
- [ ] **Step 6: Commit** `git add -A && git commit -m "Economy stage 2: one Wares side, weekly over the permanent shop"`.

---

### Task 8: Supplies side and the four-way switch

**Files:**
- Create: `src/components/shop/ShopSupplies.vue`
- Modify: `src/store/tabStore.ts`, `src/components/shop/ShopCounter.vue`, `ShopServices.vue`, `ShopScene.vue`, `src/composables/useShopNews.ts`, `src/store/shopSeenStore.ts`
- Test: `src/components/shop/ShopSection.spec.ts`, `ShopScene.spec.ts`, `src/composables/useShopNews.spec.ts`, `src/store/shopSeenStore.spec.ts`

**Interfaces:**
- `ShopSide = 'items' | 'services' | 'supplies' | 'vault'` (ids kept from before; labels Wares · Upgrades · Supplies · Looks; the `tabStore.ts` header says so). Supplies opens with the Shop itself (level 7), so the freeze and pouch now open at 7, not 10.
- `shopSeenStore`: `itemsDay` becomes `itemsWeek` (the week's Monday key); `seeItems(weekKey)`. An old saved `itemsDay` is ignored, so the Wares dot shows once.

- [ ] **Step 1: Write the failing tests.** `ShopSection.spec`: the switch has four sides in that order; Supplies is open at level 7 with Upgrades still sealed; Supplies shows the five potions, Streak Freeze and Gold Pouch; Upgrades no longer shows Freeze or Pouch. `ShopScene.spec`: Supplies has its own line. `useShopNews.spec`: the Wares dot shows when the week has turned since it was seen, not when only the day has; Supplies has no dot.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.** `ShopSupplies.vue` takes the potion rows (from the old `ShopItems.vue`) and the "For gems" block with Freeze and Pouch (from `ShopServices.vue`, which keeps only the four upgrade cards). Switch grid `repeat(4, 1fr)`; Supplies icon `FlaskConical`. Scene line for Supplies: `'Something for the road?'`.
- [ ] **Step 4: Run** `npm run test:unit` and `npm run build` — PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: Supplies side with potions, freeze and pouch"`.

---

### Task 9: The Hero tab opens the permanent shop

**Files:**
- Modify: `src/components/character/HeroDetails.vue`
- Test: `src/components/character/HeroDetails.spec.ts`

- [ ] **Step 1: Write the failing test.** On the Hero page (`page` prop) the gear header has a "Catalog" button (≥44px); tapping it sets `tabStore.tab = 'shop'` and `shopSide = 'items'`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** as `WardrobeSection`'s `shopLooks` does, then on `nextTick` scroll `#catalog` into view (smooth) if it's there.
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: the Hero tab opens the permanent shop"`.

---

### Task 10: Verify, record, and ask to push

**Files:**
- Modify: `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§14)

- [ ] **Step 1: Full checks.** `npm run test:unit`, `npm run build`, `npm run lint` — all clean.
- [ ] **Step 2: Compare the sim with the base commit** (Task 2 Step 1), as stage 1 Task 10 Step 4 did: a worktree in the scratchpad with `node_modules` linked, `--economy --seeds 20` in both, `diff` with the `(` time lines dropped. Expected: no difference (the draw moved verbatim, the numbers didn't change). Any difference is a bug in Task 2.
- [ ] **Step 3: Check it in the browser** (the `run` skill): open the Shop on a phone-width window; the four sides; buy a weekly ware and a catalog item; restock once, then see the key refuse; prestige or die and see the same week stay; a fresh save seeds the found list from the starter gear.
- [ ] **Step 4: Record the builder's calls in §14:** restock 10 gems, 1 a day, rerolls all four, never the potions or the relic count; a weekly item found mid-week sells at the deal price; Supplies opens with the Shop (freeze and pouch at level 7); potions keep their 3-day window, a death refills them; declined drops count as found (as the sim counts).
- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 2: record the builder's calls"`.
- [ ] **Step 6: Ask the user to push** stages 1 and 2 together. Push only on a clear yes.

---

## Self-review

- **Spec coverage (§12 stage 2):** one Wares screen (Task 7), 4 weekly unfound rares+ by level band, one relic max, guarantee (Tasks 2, 5), deals at 30% (Tasks 2, 5), permanent shop at 60% with every common/uncommon and every found item, silhouettes (Tasks 3, 6, 7), account-level through prestige (Tasks 3, 5), gem restock (Task 5), Supplies and Looks tabs with Freeze and Pouch moved (Task 8), the Hero tab button (Task 9), the Vault's gem wares gone (Task 7), §13 saves (Task 3). Stage 3 items left alone.
- **Decisions the spec leaves open, made here:** see Task 10 Step 4; also the stock lives on the account and draws lazily when Wares is shown, so the band is the level at that first look.
- **Names:** `drawStock`, `stockBand`, `WEEKLY_STOCK`, `catalogPrice`, `dealPrice` (Task 2), `recordFound`, `foundOf` (Task 3), `WeeklyStock`, `WeeklyWare`, `stockWeek`, `weeklyPrice`, `weeklyState`, `buyWeekly`, `restockState`, `restockWeek`, `weekDaysLeft` (Task 5), `catalogEntries`, `catalogState`, `buyCatalog` (Task 6) are used unchanged after.
