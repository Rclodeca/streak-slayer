# Economy rework, stage 1 (Gold) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make every gold price fixed (no boss-gold or prestige factor), give talents points plus a gold price by node height, make the Upgrades always open, sell a swapped-out item, and charge gold to prestige.

**Architecture:** The game's price tables move into `src/game-engine/constants/economy.ts` with the numbers the sim's price sheet already carries, and the sim's `PRICES` reads them from there, so game and sim cannot drift. The price helpers lose their `bossIndex` / `prestige` parameters; the services lose their 3-day rotation; talents gain a per-character `talentPoints` pool filled by level-ups. Gems, the shop's shape (daily stock, Vault) and the Gold Pouch's gem price stay as they are for stages 2 and 3.

**Tech Stack:** Vue 3, Pinia, TypeScript, SCSS, vitest (`npm run test:unit`), vue-tsc (`npm run build`), the run sim (`npm run sim`).

**Spec:** `docs/superpowers/specs/2026-12-01-economy-rework-design.md` (§5 gold, §6 talent tree, §8 Upgrades, §12 stage 1, §13 current saves). The numbers: `scripts/sim/economy/prices.ts` and `docs/superpowers/specs/2026-12-02-economy-report.md`.

## Global Constraints

- Fixed prices only: "Removed: the prestige price factor (`GOLD_PRICE_FACTOR`) and every `× bossGold` price. … `RUN_PRICE_FACTOR` goes too." (§5). Boss gold, the daily purse and trial gold stay as sources.
- Stage 1 numbers (the sim sheet, verbatim): item price common 30 / uncommon 235 / rare 375 / epic 1,235 / relic 2,110; slots 5th–8th 255 / 535 / 780 / 1,040; enchant 1,370 / 2,130 / 3,300 / 5,120 / 7,945 / 12,325 / 19,120 / 29,660; Overdrive 385 / 770 / 1,545; reroll 145 / 310 / 660 (the last step repeats); Health Potion 60; talent rank by node height 1–6 = 25 / 50 / 100 / 175 / 275 / 400, top node 1,500 (whole tree, Deeper roots included, 32,050); prestige rank I–V 1,000 / 1,325 / 1,750 / 2,315 / 3,060.
- Talents: "1 talent point per level gained, on every climb. Unspent points carry through prestige, like ranks." No gems on ranks.
- Current saves (§13): every owned rank kept, no refund, no back-dated points (points start from the next level gained).
- Sell on swap: the sim sheet's `sellShare: 0.3` of the item's price (the 20%-of-old-catalog the user adopted on 2026-12-02). The spec text still says ~10%; flagged to the user at handoff.
- Out of scope (later stages): gem prices and the free gem cut, the Gold Pouch's 25 gems / 2 kills (stays 15 gems / 3 kills), the Wares screen, the weekly stock, the catalog, gem restock, the Vault and Supplies/Looks tabs, class change.
- UI: mobile first, tap targets of ~44px, safe areas respected; no `localStorage` outside `src/store/`.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage every task with `git add -A` (several tasks create spec files).
- Build on `main`, but **do not push until stage 2 is built** (the user's call, 2026-12-02): push deploys, and on its own stage 1 puts stage 2's item prices (rare 375, uncommon 235) on today's daily shop.
- Upgrade ladders count **buys this run**, as the spec ("the nth buy has its own price") and the sim (`eco.upgrades`, reset each climb) do, not the enchants or Overdrives held right now.
- `vue-tsc -b` checks everything under `src/`, spec files included, and nothing under `scripts/`; the sim is checked by running it.
- Code reads like its neighbours: a plain-English header comment per file, one doc comment per export, short names. Two `HabitList.spec` hint tests are known to flake; rerun them before suspecting a change.
- Sim runs are time-capped: `perl -e 'alarm 180; exec @ARGV' npm run sim -- …`.

## Review Focus

- An old save with talent ranks and no `talentPoints`: reads as 0 points, keeps every rank, and the next buy is refused without throwing. (Task 7.)
- One EXP grant that crosses several levels pays one point per level, not one per grant. (Task 7.)
- Prestige with the gold short (999 of 1,000) or the second tap after a successful one: nothing changes, the button is disabled and shows the price. (Task 9.)
- Upgrade prices after a prestige: back to the first step; past the last step they stay there (reroll 660); and an enchanted item swapped out or lost to a death doesn't make the next enchant cheaper. (Task 5.)
- Swapping out an enchanted item or a relic: it sells once at its rarity's price (no enchant bonus), and a declined or failed shop offer sells nothing. (Task 4.)

---

## File structure

| File | Job |
|---|---|
| `src/game-engine/constants/economy.ts` | Fixed price tables and helpers; the old factor machinery goes in Task 10 |
| `src/game-engine/constants/talentTree.ts` | `talentNodeHeight` |
| `src/game-engine/shop.ts` | Wares, restock and potions at fixed prices; `sellItem` |
| `src/game-engine/vault.ts` | `pouchGold` without the factor |
| `src/game-engine/services.ts` | Always-open upgrades on price ladders, no turn |
| `src/game-engine/talents.ts`, `leveling.ts`, `types.ts` | Talent points, per-node gold |
| `src/game-engine/prestige.ts`, `prestigeRun.ts` | Prestige gold gate, points carried |
| `src/composables/useServices.ts`, `useTalentPurchase.ts`, `useItemDropQueue.ts`, `useDailyPurse.ts`, `useShopNews.ts`, `useShop.ts` | Run the above against the stores |
| `src/components/shop/*`, `talents/*`, `ui/ItemDropPopup.vue`, `ui/DailyPursePopup.vue` | The Upgrades screen, talent prices and points, prestige price, sell line |
| `scripts/sim/economy/prices.ts`, `scripts/sim/brain.ts` | Sim reads the engine's tables; the old-sim talent buyer uses the new signatures |

Tests sit next to each file as `*.spec.ts`. Run one with `npx vitest run <path>`; the compiler check is `npx vue-tsc -b` (it covers `src/` specs too, so it lists every caller a signature change breaks there, but not `scripts/`).

---

### Task 1: Fixed price tables in the engine, read by the sim

**Files:**
- Modify: `src/game-engine/constants/economy.ts`, `src/game-engine/constants/talentTree.ts`
- Modify: `scripts/sim/economy/prices.ts`
- Test: `src/game-engine/economy.spec.ts` (new `describe('the fixed gold prices')`), `scripts/sim/economy/prices.spec.ts` (must still pass)

**Interfaces:**
- Produces (all exported from `constants/economy.ts`; old names that collide — `warePrice`, `slotPrice`, `servicePrice`, `tonicPrice`, `restockFee`, `pouchGold` — are left alone here and swapped in Tasks 2, 3 and 5):
  - `ITEM_PRICES: Record<ItemRarity, number>`, `SELL_SHARE: 0.3`, `sellPrice(rarity: ItemRarity): number`
  - `SLOT_PRICES: readonly [255, 535, 780, 1040]`
  - `UPGRADE_PRICES: { enchant: readonly number[]; overdrive: readonly number[]; reroll: readonly number[] }`, `ladderPrice(ladder: readonly number[], bought: number): number`
  - `TONIC_GOLD: 60`, `RESTOCK_GOLD: 100` (a stopgap: stage 2 moves restock to gems)
  - `TALENT_GOLD: { byHeight: readonly number[]; top: number }`, `talentRankGold(id: TalentId): number`
  - `PRESTIGE_GOLD: readonly number[]`, `prestigeGold(rank: number): number` (rank = ranks already taken, 0–4, the last step repeats)
  - `trialGold(goldKills: number, bossIndex: number): number`
- Produces in `constants/talentTree.ts`: `talentNodeHeight(id: TalentId): number` (main nodes 1, 2, 3… from the foot, an offshoot at its parent's, the top node above the last main — moved from the sim's `nodeHeight`).

- [ ] **Step 1: Note the base commit.** Record `git rev-parse HEAD` before any change; Task 10 runs the sim there for comparison.

- [ ] **Step 2: Write the failing tests** in `economy.spec.ts`:
  - `ITEM_PRICES` equals `{ common: 30, uncommon: 235, rare: 375, epic: 1235, relic: 2110 }`; `sellPrice` for common/uncommon/rare/epic/relic is `10 / 70 / 115 / 370 / 635`.
  - `SLOT_PRICES` equals `[255, 535, 780, 1040]`.
  - `[0..8].map((n) => ladderPrice(UPGRADE_PRICES.enchant, n))` equals `[1370, 2130, 3300, 5120, 7945, 12325, 19120, 29660, 29660]`; overdrive for `0..3` is `[385, 770, 1545, 1545]`; reroll is `[145, 310, 660, 660]`.
  - `talentRankGold`: `might` 25, `precision` 50, `keen-edge` 50, `brawn` 100, `arcana` 175, `might-2` 275, `precision-2` 400, `leech` 400, `executioner` 1500, `unbroken` 1500, `blessed` 1500.
  - `prestigeGold(0..5)` equals `[1000, 1325, 1750, 2315, 3060, 3060]`.
  - `trialGold(0.5, 10)` is `roundPrice(0.5 * bossGold(10))` (70) and `trialGold(0, 10)` is 0.
  - The whole tree: the sum over `TALENT_DEFS` of `talentMaxRank({ prestige: 5 }, def) * talentRankGold(def.id)` is `32050` (import `talentMaxRank` from `./talents`).

- [ ] **Step 3: Run** `npx vitest run src/game-engine/economy.spec.ts` — expected FAIL (names not exported).

- [ ] **Step 4: Implement** the signatures above in `constants/economy.ts` and `talentTree.ts`. `sellPrice` is `roundPrice(ITEM_PRICES[rarity] * SELL_SHARE)`; `trialGold` is `roundPrice(goldKills * bossGold(bossIndex))`. Update the file's header comment to say prices are fixed and the sim's sheet reads them.

- [ ] **Step 5: Point the sim at the tables.** In `scripts/sim/economy/prices.ts` build `PRICES.items`, `sellShare`, `slots`, `upgrades`, `talentGold`, `prestige` and `supplies.health` from the engine constants (copy arrays so `--set` can still patch them), and make `nodeHeight` re-export `talentNodeHeight` and `talentGold` use `talentRankGold`'s tables. Keep every exported name the sim files import.

- [ ] **Step 6: Run** `npx vitest run src/game-engine/economy.spec.ts scripts/sim` — expected PASS.

- [ ] **Step 7: Commit** `git add -A && git commit -m "Economy stage 1: fixed price tables in the engine, read by the sim"`.

---

### Task 2: Shop wares, restock and potions at fixed prices

**Files:**
- Modify: `src/game-engine/constants/economy.ts` (`warePrice`, `restockFee`, `tonicPrice`), `src/game-engine/shop.ts`, `src/composables/useShop.ts`
- Test: `src/game-engine/shop.spec.ts`, `src/game-engine/economy.spec.ts`, `src/composables/useShop.spec.ts`

**Interfaces:**
- Consumes: `ITEM_PRICES`, `RESTOCK_GOLD`, `TONIC_GOLD` (Task 1).
- Produces: `warePrice(rarity: ItemRarity): number` (= `ITEM_PRICES[rarity]`), `restockFee(restocksToday: number): number` (= `RESTOCK_GOLD * 2 ** restocksToday`), `tonicPrice(): number` (= `TONIC_GOLD`, used for Health, Crit and Mending potions). In `shop.ts` `stockShop(character, dayKey, rng)`, `restockShop(character, rng)`, `tonicState(character, id, dayKey, gems)` and `buyTonic(character, id, dayKey, gems)` lose their `bossIndex` parameter.

- [ ] **Step 1: Write the failing tests.** In `shop.spec.ts`: every gold ware's price equals `ITEM_PRICES[rarity]` at prestige 0 and prestige 3 and with the boss at index 3 and 30 (replace the two `warePrice(…, 3, 0/2)` tests); `restockShop` fees are 100 then 200 then 400; the Health Potion costs 60 at prestige 0 and 3; `tonicState(c, 'crit', DAY, 0)` reports `{ currency: 'gold', price: 60 }`. In `economy.spec.ts` replace the `warePrice` rarity-and-boss test with "ware prices climb with rarity and ignore the boss".

- [ ] **Step 2: Run** `npx vitest run src/game-engine/shop.spec.ts` — expected FAIL.

- [ ] **Step 3: Implement** the signatures above (delete the old bodies of those three helpers; `goldPrice` stays for now). Run `npx vue-tsc -b` and fix every caller and spec it lists (`useShop.ts` `restockPrice`, the shop specs, `ShopSection.spec.ts`).

- [ ] **Step 4: Run** `npx vitest run src/game-engine src/composables/useShop.spec.ts src/components/shop` — expected PASS.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: shop wares, restock and potions at fixed prices"`.

---

### Task 3: Pouch and trial gold lose the prestige factor

**Files:**
- Modify: `src/game-engine/constants/economy.ts` (`pouchGold`), `src/game-engine/vault.ts`, `src/composables/useCombatActions.ts:206`, `src/components/quests/TrialList.vue:32`
- Test: `src/game-engine/vault.spec.ts`, `src/composables/useVault.spec.ts`, `src/composables/useCombatActions.spec.ts`, `src/components/quests/TrialList.spec.ts`, `src/components/shop/ShopSection.spec.ts`

**Interfaces:**
- Consumes: `trialGold` (Task 1).
- Produces: `pouchGold(bossIndex: number): number` = `roundPrice(GOLD_POUCH.bossKills * bossGold(bossIndex))`; `pouchState` and `buyPouch` keep their parameters.

- [ ] **Step 1: Write the failing tests.** `vault.spec.ts`: `pouchGold(10)` is 420 (3 × 140) and `pouchState(makeCharacter({ prestige: 4 }), GOLD_POUCH.gems, 10, DAY).gold` equals it (the old "pays more after a prestige" test becomes "pays the same at every prestige"). `useCombatActions.spec.ts` (lines ~1386–1390): a claimed first-rung trial pays `trialGold(0.5, 10)` at prestige 2. `TrialList.spec.ts:59` expects `String(trialGold(0.5, 10))`.

- [ ] **Step 2: Run** `npx vitest run src/game-engine/vault.spec.ts` — expected FAIL.

- [ ] **Step 3: Implement.** Swap `pouchGold`'s body; call `trialGold(rung.goldKills, bossStore.boss.index)` in `useCombatActions.ts` and `TrialList.vue` where they called `goldPrice`. Fix callers `npx vue-tsc -b` lists.

- [ ] **Step 4: Run** `npx vitest run src/game-engine/vault.spec.ts src/composables src/components/quests src/components/shop` — expected PASS.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: Gold Pouch and trial gold without the prestige factor"`.

---

### Task 4: Sell the old item on a swap

**Files:**
- Modify: `src/game-engine/shop.ts` (new `sellItem`), `src/store/characterStore.ts` (new action), `src/composables/useItemDropQueue.ts` (`replace`), `src/components/ui/ItemDropPopup.vue`
- Test: `src/game-engine/shop.spec.ts`, `src/composables/useItemDropQueue.spec.ts`, `src/components/ui/ItemDropPopup.spec.ts` (create if absent)

**Interfaces:**
- Consumes: `sellPrice` (Task 1).
- Produces: `sellItem(character: Character, itemId: string): { character: Character; gold: number } | null` in `shop.ts` — removes the item from `ownedItemIds`, `equippedItemIds` and `doubledItemIds` exactly as `discardItem` does, adds `sellPrice(rarity)` gold, leaves `earnedRelicIds` alone, null if the item isn't owned. Store action `sellItem(itemId: string): number` (gold paid, 0 if none).

- [ ] **Step 1: Write the failing tests.**
  - `shop.spec.ts`: selling an owned rare returns `gold: 115`, adds it to `character.gold`, and drops it from owned and equipped; an enchanted epic (in `doubledItemIds`) sells for 370, not double; a relic sells for 635 and `earnedRelicIds` is unchanged; an unowned id returns null.
  - `useItemDropQueue.spec.ts`: `replace(old)` on a dropped item adds `sellPrice(old.rarity)` to the hero's gold once and equips the new one; `replace(old)` on a shop offer whose `pay()` returns false sells nothing and keeps `old`; `dismiss()` of a declined drop adds no gold.
  - `ItemDropPopup.spec.ts`: each Replace row shows `Sells for {price}` with the rarity's sell price.

- [ ] **Step 2: Run** `npx vitest run src/game-engine/shop.spec.ts src/composables/useItemDropQueue.spec.ts` — expected FAIL.

- [ ] **Step 3: Implement** `sellItem`, the store action, and `replace` calling it in place of `discardItem` after the offer is paid; add the `Sells for` line to each Replace row in `ItemDropPopup.vue` (small, in the row's existing text style).

- [ ] **Step 4: Run** `npx vitest run src/game-engine/shop.spec.ts src/composables src/components/ui` — expected PASS.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: a swapped-out item sells"`.

---

### Task 5: Upgrades always open on fixed price ladders, no rotation

Everything that reads the turn changes here, so the task compiles on its own: the engine, `useServices`, the Upgrades side's cards, the shop's "new" dot and the daily purse's new-service card.

**Files:**
- Modify: `src/game-engine/services.ts`, `src/game-engine/constants/economy.ts` (`slotPrice`, `servicePrice`), `src/game-engine/types.ts` (drop `ServiceTurn` and `Character.serviceTurn`; add `Character.upgradesBought?: Partial<Record<'reroll' | 'overdrive' | 'enchant', number>>`), `src/game-engine/index.ts`, `src/composables/useServices.ts`, `src/components/shop/ShopServices.vue`, `src/components/shop/ShopServiceCard.vue`, `src/composables/useShopNews.ts`, `src/components/shop/ShopCounter.vue:44` (the `shopNews.turnStart` watch), `src/store/shopSeenStore.ts` (comments only), `src/composables/useDailyPurse.ts`, `src/components/ui/DailyPursePopup.vue`
- Test: `src/game-engine/services.spec.ts`, `src/game-engine/economy.spec.ts`, `src/composables/useServices.spec.ts`, `src/components/shop/ShopSection.spec.ts`, `src/composables/useDailyPurse.spec.ts`, `src/composables/useShopNews.spec.ts` (new), and every other spec `npx vue-tsc -b` lists for setting `serviceTurn` (today also `useCombatActions.spec.ts:681`, `useModalPriority.spec.ts:37`, `ShopServicePicker.spec.ts:38`)

**Interfaces:**
- Consumes: `SLOT_PRICES`, `UPGRADE_PRICES`, `ladderPrice` (Task 1).
- Produces: `slotPrice(upgrades: number): number | null`; `servicePrice(id: 'reroll' | 'overdrive' | 'enchant', bought: number): number`; `upgradesBoughtOf(character, id): number` (0 when unset); `serviceState(character, habits, id): { price; status; bought }`; `buyReroll(character, habits, habitId, rng)`, `buyOverdrive(character, habits, habitId)`, `buyEnchant(character, itemId)`, `buySlot(character)` — no `bossIndex`, no turn check. `bought` is `slotUpgrades` for the slot and `upgradesBoughtOf` for the other three: buys this run, never lowered by a swap, a death or a deleted habit. A fresh character from `createCharacter` has none, so a prestige resets them; a death keeps them. An old save starts at 0 buys for this run even if it holds enchants (a small gift, accepted). `SERVICE_DEFS` stays (id, name, effect). Removed: `serviceTurn`, `syncServiceTurn`, `nextService`, `turnDaysLeft`, `SERVICE_TURN_DAYS`, `heldOf`'s holding counts.
- Produces for the UI: `useServices()` without `turn`, `daysLeft`, `next`, `ensureTurn`; `ShopServiceCard` props `{ id; name; text; price; buyable; short?; label?; change? }` (no `daysLeft`, `next`); `useDailyPurse()` without `newService` and `claimAndVisitServices`; `useShopNews()` without `turnStart`. The Services side's dot lights once for a new player (`seen.servicesStart === ''`) and clears when the side is opened (`seeServices` stores today's key, so existing saves stay clear; no storage change).

- [ ] **Step 1: Write the failing tests** in `services.spec.ts` (replacing the rotation and turn tests):
  - With no `serviceTurn` on the character, all four of `buySlot`, `buyOverdrive`, `buyReroll`, `buyEnchant` succeed given gold and a target.
  - `buyReroll` four times costs `145 / 310 / 660 / 660` and `upgradesBought.reroll` ends at 4; `serviceState(..., 'reroll').bought` follows it.
  - `buyEnchant` once costs 1,370 and the next costs 2,130; removing the enchanted item from `equippedItemIds` and `doubledItemIds` (a swap) leaves the next at 2,130. Overdrive costs 385 then 770, and still 770 after the Overdrive habit is deleted.
  - `slotPrice(0..3)` is `[255, 535, 780, 1040]` and `slotPrice(4)` is null; the slot service reads `maxed` at 8 slots.
  - After `prestigeRun` the new character's reroll, Overdrive and enchant prices are back to 145, 385 and 1,370.
  - The service prices ignore `prestige` (same price at 0 and 4).
  - `ShopSection.spec.ts` (replacing the turn tests at 182–210): the side renders four cards (Item slots, Overdrive, Reroll, Enchant), each with its own buy button and price (255, 385, 145, 1,370 for a fresh hero), and no "left" ribbon or "Next" peek.
  - `useDailyPurse.spec.ts`: the purse offers no new-service card (delete the three turn tests).
  - `useShopNews.spec.ts`: Services is new for a fresh player with the gate open, and not new after `see('services')`.

- [ ] **Step 2: Run** `npx vitest run src/game-engine/services.spec.ts src/components/shop src/composables/useDailyPurse.spec.ts` — expected FAIL.

- [ ] **Step 3: Implement** the signatures above; `pay` bumps `upgradesBought[id]` for a reroll, Overdrive or enchant. `ShopServices.vue` maps `SERVICE_DEFS` to four `ShopServiceCard`s, each with its scene (the slot card keeps its `change` line; a reroll, Overdrive or enchant opens the same `ShopServicePicker`); the card drops its ribbon and peek, and their styles leave `themes/ashen.scss` (`.service-turn`, `.service-next*` and the services ribbon). `ShopCounter`'s watch keeps only the side and the day. Remove the new-service card from `DailyPursePopup.vue`. Run `npx vue-tsc -b` and fix every spec fixture it lists.

- [ ] **Step 4: Run** `npx vitest run src` and `npx vue-tsc -b` — expected PASS and clean.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: upgrades always open on fixed price ladders, no rotation"`.

---

### Task 6: Call them Upgrades

**Files:**
- Modify: `src/components/shop/ShopCounter.vue` (the side label `'Services'` at line 24 and the switch's aria-label at line 54), `src/components/shop/ShopServices.vue:115` (section title), `src/components/ui/LevelUpPopup.vue:93` (the gate's name), and whatever the Step 3 grep finds
- Test: `src/components/shop/ShopSection.spec.ts`, `src/components/ui/LevelUpPopup.spec.ts` (if it asserts the gate name)

**Interfaces:**
- Consumes: Task 5's Upgrades side. Internal ids stay (`'services'` side, `servicesUnlocked`, `useServices`) for stage 2.

- [ ] **Step 1: Write the failing tests.** `ShopSection.spec.ts`: the side switch reads Items · Upgrades · Looks and the side's section title reads "Upgrades"; no text "Services" is rendered on the Shop tab.

- [ ] **Step 2: Run** `npx vitest run src/components/shop` — expected FAIL.

- [ ] **Step 3: Implement.** Rename visible copy "Services" → "Upgrades" in the files above, then grep `src` for `Services`, `3-day`, `rotat` and `turn` in user-facing text (the How to play popup included) and fix what describes the old rotation.

- [ ] **Step 4: Run** `npx vitest run src/components` and `npx vue-tsc -b` — expected PASS and clean.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: Services are now Upgrades"`.

---

### Task 7: Talent points and gold by node height (engine)

**Files:**
- Modify: `src/game-engine/types.ts` (`Character.talentPoints?: number`), `src/game-engine/leveling.ts` (`addExpAndResolveLevelUps`), `src/game-engine/talents.ts`, `src/game-engine/prestigeRun.ts`, `src/game-engine/index.ts`, `src/composables/useTalentPurchase.ts`, `scripts/sim/brain.ts`
- Test: `src/game-engine/talents.spec.ts`, `src/game-engine/leveling.spec.ts`, `src/game-engine/prestigeRun.spec.ts`, `src/composables/useTalentPurchase.spec.ts`

**Interfaces:**
- Consumes: `talentRankGold` (Task 1).
- Produces: `talentPointsOf(character: Pick<Character, 'talentPoints'>): number` (0 when unset); `canBuyTalent(character: Character, id: TalentId): boolean`; `buyTalent(character: Character, id: TalentId): Character | null` (one point and `talentRankGold(id)` gold, no gems); `useTalentPurchase()` returns `{ goldFor(id: TalentId): number; points: ComputedRef<number>; canBuy(id): boolean; buy(id): boolean }`. Removed: `nextTalentCost`, `talentRanksBought` (only the old price used it) and its `index.ts` export, the `gems` and `bossIndex` parameters.

- [ ] **Step 1: Write the failing tests.**
  - `talents.spec.ts` (replacing the cost tests): `buyTalent({ ...makeCharacter(), gold: 1000, talentPoints: 1 }, 'might')` returns a character with `talents.might` 1, `gold` 975 and `talentPoints` 0; with `talentPoints` 0 it returns null; with 1 point and 24 gold it returns null; `executioner` (all mains full) costs 1,500 and 1 point; `talentPointsOf(makeCharacter())` is 0 and `buyTalent` on it returns null without throwing, with existing ranks intact.
  - `leveling.spec.ts`: an EXP grant that crosses three levels returns a character whose `talentPoints` rose by 3; one that crosses none leaves it unchanged; a character with 2 points gaining 1 level has 3.
  - `prestigeRun.spec.ts`: a prestiged character keeps its `talentPoints` and `talents`.
  - `useTalentPurchase.spec.ts`: `buy` spends the point and the gold, spends no gems, and clamps health.

- [ ] **Step 2: Run** `npx vitest run src/game-engine/talents.spec.ts src/game-engine/leveling.spec.ts` — expected FAIL.

- [ ] **Step 3: Implement** the signatures above. `addExpAndResolveLevelUps` adds `levelsGained` to `talentPoints`. `prestigeRun` carries `talentPoints` beside `talents`. Death needs no change (its setback spreads the character); a level lost to a death pays its point again when regained, which is accepted. Rewrite `scripts/sim/brain.ts` `buyTalents` to pick the node first, then stop when `spent + talentRankGold(id)` passes the budget, using the new `canBuyTalent` / `buyTalent`. Fix callers `npx vue-tsc -b` lists.

- [ ] **Step 4: Run** `npx vitest run src/game-engine src/composables scripts/sim` — expected PASS.

- [ ] **Step 5: Run the plain sim**, which is the only check on `brain.ts`: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --prestige --seeds 20` — expected: it finishes without an error and prints its climb-length table. Its talent buying now follows the new prices and points, so the climb lengths may move; Task 10 compares them.

- [ ] **Step 6: Commit** `git add -A && git commit -m "Economy stage 1: talent points and gold by node height"`.

---

### Task 8: Talent prices and points on screen

**Files:**
- Modify: `src/components/talents/TalentNodeModal.vue`, `src/components/talents/TalentCell.vue`, `src/components/talents/TalentSection.vue`, `src/components/talents/TalentUnlockPopup.vue` and `HowToPlayModal.vue` (only if their copy mentions gem costs), `src/assets/scss/themes/ashen.scss`
- Test: `src/components/talents/TalentSection.spec.ts`, `src/components/talents/talentDisplay.spec.ts`

**Interfaces:**
- Consumes: `useTalentPurchase()` (Task 7), `talentRankGold`.
- Produces: the node popup's Learn button shows the node's gold and "1 point" (no gems); each node cell shows its gold under the name; the Talents header shows "N points" next to the gold and gems chips.

- [ ] **Step 1: Write the failing tests.** `TalentSection.spec.ts`: with 3 points the header reads "3 points"; the Might node shows 25 and the Executioner node 1,500; the Learn button on Might shows gold 25 and no gem chip; Learn is disabled and its price marked short with 0 points even when gold is plentiful.

- [ ] **Step 2: Run** `npx vitest run src/components/talents` — expected FAIL.

- [ ] **Step 3: Implement.** Keep the buy key's existing look (`shop-buy`); the cell price is small text under the name and must not shrink the ~44px tap target. Grep `src` for talent copy mentioning gems and fix it.

- [ ] **Step 4: Run** `npx vitest run src/components` and `npx vue-tsc -b` — expected PASS and clean.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: talent prices and points on the Talents tab"`.

---

### Task 9: Prestige costs gold

**Files:**
- Modify: `src/game-engine/prestige.ts`, `src/game-engine/index.ts`, `src/composables/useCombatActions.ts` (`prestige()`), `src/components/talents/PrestigePopup.vue`, `src/components/talents/PrestigeLadder.vue`
- Test: `src/game-engine/prestige.spec.ts`, `src/game-engine/prestigeRun.spec.ts`, `src/composables/useCombatActions.spec.ts`, `src/components/talents/PrestigePopup.spec.ts`

**Interfaces:**
- Consumes: `prestigeGold` (Task 1).
- Produces: `canAffordPrestige(character: Character, rank: number): boolean` (gold ≥ `prestigeGold(rank)`). `canPrestige` stays level-and-alive only (it means "open"), and `prestigeRun` keeps checking only `canPrestige`: the sim gates prestige on its own patchable sheet price (`scripts/sim/runner.ts:352`), so a second gate on the engine's table would leave a sim hero stuck whenever an experiment sets a lower price. The gold gate lives in `useCombatActions.prestige()` and the UI. The gold is not deducted (the new character starts at `STARTING_GOLD` and the old gold is wiped, §5); the price is a gate.

- [ ] **Step 1: Write the failing tests.** `prestige.spec.ts`: at level 30, `canAffordPrestige` is false with 999 gold and true with 1,000 at rank 0, false with 3,059 and true with 3,060 at rank 4 (taking V); `canPrestige` is true at the bar regardless of gold. `prestigeRun.spec.ts`: `prestigeRun` still returns the new run with 0 gold (the sim's contract). `useCombatActions.spec.ts`: `prestige()` with 999 gold returns false and leaves the character, boss, habits and account rank unchanged; with 1,000 it returns true. `PrestigePopup.spec.ts`: the popup shows "1,000" gold; Prestige is disabled with 999 gold and a second tap after success does nothing.

- [ ] **Step 2: Run** `npx vitest run src/game-engine/prestige.spec.ts src/composables/useCombatActions.spec.ts` — expected FAIL.

- [ ] **Step 3: Implement.** `prestige()` returns false before anything else unless `canAffordPrestige`. In `PrestigeLadder.vue` the "ready" state needs the gold too: when open but short, show the price and how much more is needed, not the Prestige button's ready look.

- [ ] **Step 4: Run** `npx vitest run src/game-engine src/composables src/components/talents` — expected PASS.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: prestige costs gold"`.

---

### Task 10: Remove the old price machinery and verify

**Files:**
- Modify: `src/game-engine/constants/economy.ts`, `src/game-engine/index.ts`, `src/game-engine/economy.spec.ts`

- [ ] **Step 1: Confirm nothing uses the old names.** `grep -rn "goldPrice\|goldPriceFactor\|GOLD_PRICE_FACTOR\|RUN_PRICE_FACTOR\|SHOP_PRICE_FACTOR\|SERVICE_PRICES\|SLOT_PRICE_FACTORS\|TALENT_RANK_BOSS_KILLS\|TALENT_COST" src scripts` lists only `constants/economy.ts`, `index.ts` and `economy.spec.ts`.

- [ ] **Step 2: Delete** those names from `constants/economy.ts` and `index.ts`, and the "gold budget" `describe` and the ware-and-factor tests from `economy.spec.ts`. Rewrite the talent gem tests there: remove the tree-gem bands and the 689 total, and change the one-time-gems test to compare the one-time sources (925) with a hero skin and two revives only. Update the file header comment.

- [ ] **Step 3: Full checks.** `npm run test:unit` (rerun the two flaky `HabitList.spec` hint tests alone before suspecting anything), `npm run build`, `npm run lint` — all clean.

- [ ] **Step 4: Compare the sim with the base commit** (Task 1 Step 1). In the session's scratchpad directory (`$S` below): `git worktree add $S/base <base-commit>` and `ln -s "$PWD/node_modules" $S/base/node_modules`. Run each sim in both trees, writing the output to `$S/<tree>-economy.txt` and `$S/<tree>-plain.txt`, each run capped: `perl -e 'alarm 180; exec @ARGV' npm run sim -- --economy --seeds 20` and `perl -e 'alarm 180; exec @ARGV' npm run sim -- --prestige --seeds 20`. Compare with the time lines dropped: `diff <(grep -v '^(' $S/base-economy.txt) <(grep -v '^(' $S/main-economy.txt)`.
  - Economy sim: expected no difference (its shopper models its own buying, and the sheet's numbers didn't change). Any difference is a bug in Task 1, 7 or 9.
  - Plain sim: differences are expected (its talents now cost points and node gold). Note the climb lengths and the rank V day before and after for the handoff; flag it if a climb moves by more than a few days.
  - Then `git worktree remove $S/base`.

- [ ] **Step 5: Commit** `git add -A && git commit -m "Economy stage 1: remove the boss-gold and prestige price factors"`. Do not push (Global Constraints).

---

## Self-review

- **Spec coverage (§12 stage 1):** fixed prices (Tasks 1–3, 5, 10), prestige factor gone (Tasks 3, 10), talent points + gold by node height (Tasks 7–8), Upgrades always open and rotation gone (Task 5), renamed Upgrades (Task 6), sell on swap (Task 4), prestige gold (Task 9, §5), §13 saves (Task 7 tests). Gems on ranks removed (Task 7), which leaves the free gem supply uncut until stage 3 (known).
- **Decisions the spec leaves open, made here:** restock is a placeholder 100 doubling gold fee until stage 2 makes it gems; Crit and Mending potions share the Health Potion's 60; the Pouch keeps 15 gems / 3 kills; a death's lost level pays its point again when regained; the sell share is 0.3 of the stock price; a swapped-out enchanted item sells at its rarity's price only; an old save starts this run's upgrade buys at 0.
- **Review fixes (2026-12-02):** the prestige gold gate moved out of `prestigeRun` (it would stall sim experiments); upgrade ladders count buys, not holdings; Task 5 now changes every reader of the turn (shop news, purse card, the side's cards) so it compiles alone, and Task 6 is the rename only, with `ShopCounter.vue` and `LevelUpPopup.vue` named; `git add -A` everywhere; a plain-sim run in Task 7; the sim comparison runs against the base commit in a worktree; the push held until stage 2.
- **Names:** `talentRankGold`, `prestigeGold`, `sellPrice`, `ladderPrice`, `trialGold`, `talentNodeHeight` (Task 1), `upgradesBoughtOf` (Task 5), `talentPointsOf` (Task 7) and `canAffordPrestige` (Task 9) are used unchanged after.
