# Economy rework (gold, gems, shop, catalog) — design

2026-12-01. Supersedes the price rules in `2026-11-17-gold-economy-design.md` (prices × boss gold × prestige factor) and the sinks in `2026-11-17-gem-economy-design.md` (talent tree on gems, Vault gem items). Their method notes stay useful; their numbers don't.

## 1. Why

The user, in their own words: gold income and expenses feel random; nothing in the shop is meaningful or a goal to save for; talent tree progress feels awkward; where to put gold feels weird and meaningless.

The cause is in the code: every gold price is "N boss kills of gold at the current boss" (`goldPrice` in `constants/economy.ts`). An epic is always ~4 days of work, a talent rank always half a kill. Income and prices move together, so the player never gets closer to anything, and nothing is time-gated. The articles the user studied say to do the opposite: use prices against rising income to set when players reach milestones, and let gems shorten that time.

## 2. Goals

- Gold prices are fixed ("sticky") so big buys are goals the player saves toward and reaches as boss gold rises.
- Prices are set backward from **time targets** (§9), for free players and payers, using a gold/gem ledger.
- Boss drops stay the random daily surprise; the shop becomes the concrete, chosen part.
- Players collect items across prestiges (catalog) while items still reset on prestige.
- Gems shorten time, give second chances, and buy looks and dungeons. They don't buy items or talent power directly.

## 3. Non-goals

- Real-money packs (starter pack, hero packs, dungeon packs): parked; the user will design them later. Rough idea on record: 2 new heroes sold inside packs; a starter pack with gems, gold, a skin and more.
- Paid analytics unlock, subscription: parked.
- Gem shelf of items: parked as a later idea (see §7).
- New late-game systems (more Overdrive ranks, permanent account upgrades, rewards for completing relic collections in the catalog): parked as ideas (ChatGPT review, 2026-12-01). Within this design, longer and steeper upgrade ladders give late climbs things to save for.
- Chests (gold for random items): parked; drops are already the random part.
- Habit tools (delete a habit added today, rename a habit for gems): separate small task, not in this design.
- Dungeons themselves: their own design (see `project-dungeons-design` notes); this design only sets that they cost gems.

## 4. Anti-goals

- Prices that track income again (any price × current boss gold for shop items, upgrades, talents).
- Gems buying direct power: items, enchants, talent ranks, slots.
- Random-feeling gates on spending: rotations that block a buy the player has saved for.
- Selling anything lost at the next prestige for real money.
- Charging a recurring fee for premium content.

## 5. Gold

**Sources**
- Boss kills: `bossGold(bossIndex)` keeps rising with boss strength (today 40 + 10 per boss). Kept as is; retuned only if the sim shows a climb pacing badly against the targets.
- Daily purse, the gold trials (First steps, early Bosses slain), starting gold.
- **New: selling on a swap.** When a new item replaces one, the old one sells for ~10% of its full price instead of vanishing.

**Sinks (all fixed prices, set from §9)**
- Shop wares and catalog buys (§7).
- Upgrades: slots 5–8, enchant, Overdrive, reroll. Each has a fixed price ladder (the nth buy has its own price). Always open, no rotation (§8).
- Talent ranks (§6).
- **Prestige** (the user's idea, 2026-12-02): taking a rank costs gold, 1,000 for the first, rising to 3,060 for the fifth (about 4½ to 7 days of that climb's gold), so prestige is a deliberate choice and each climb runs a few days longer. A flat price barely bites after climb II, since prestige wipes leftover gold anyway.
- Gold supplies: Health Potion, crit and heal boosts.

**Removed:** the prestige price factor (`GOLD_PRICE_FACTOR`) and every `× bossGold` price. Prestige resets boss gold, so each climb repeats the arc from "can't afford an epic" to "epics are cheap"; a prestiged hero climbs faster and reaches the big buys sooner. `RUN_PRICE_FACTOR` goes too.

**Death** keeps its setback (lose a share of gold, one item, levels). Prestige keeps resetting level, gold, items, slots and run buys.

## 6. Talent tree

- **Points:** 1 talent point per level gained, on every climb. Unspent points carry through prestige, like ranks.
- **Gold:** each rank also costs gold, set by how high its node sits on the shoot (bottom cheap, top nodes like Executioner the big save-ups). The price shows on the node.
- **No gems.** Ranks stay permanent. Deeper roots (prestige II/IV) adds ranks the same way.
- Points can pile up early in a climb and get spent as gold catches up; that's intended.
- **Total:** about 32,000 gold for the whole tree, Deeper roots included (the user's call, 2026-12-01). The user may add nodes later, keeping that total. At a third of all gold, a balanced player has about 27,000 by rank V, so the tree is meant to outlast rank V for most players: eager players finish around rank V, balanced ones in the climb after it, which never ends.

## 7. Items: drops, shop, catalog

**Prices:** one fixed gold price per rarity (the full price; the weekly stock and the catalog each sell at a share of it). Placeholder shape: uncommon 150, rare 600, epic 2,500, relic 8,000; the real numbers come from §9.

**Drops:** unchanged (level-based rarity odds, 1–3 per kill as today).

**Shop (Wares):**
- Turns over **weekly**: 10 items, a "Nd left" ribbon.
- What it stocks depends on the hero's level when the week's stock is drawn, in three steps (the user's steps, 2026-12-02, replacing the two-band sketch of 2026-12-01):
  - Levels 1–9: 1 rare, 3 uncommons, the rest commons.
  - Levels 10–39: 2 epics, 3 rares, the rest uncommons.
  - Level 40+: 1–3 epics, 1–2 uncommons, the rest rares, and a relic in about a third of weeks.
  The stock only ever turns over weekly; nothing changes it mid-week except a gem restock. Every climb starts at level 1, so each climb starts over at the first step. A regular free player reaches level 10 around climb day 8 (3–5 in later climbs) and level 40 around day 39 of 47 in climb II, 31 of 57 in climb III. In the sim (100 seeds) that late relic step pushes the payers' first relic from day 98 to 181 (heavy) and 187 to 242 (light); starting it at level 30 (climb II day ~24) is the proposed fix (open).
- **Relic guarantee:** once relics can stock, after two weekly stocks in a row with no relic the next one has one, so saving for a first relic never waits on luck. Once a relic is found, the catalog always has it.
- Sells at 70% of the full price.
- Stocks only items the account has never owned, none already in the catalog: the shop's job is discovery (the user's pick, 2026-12-02).
- Gold only. The Vault's gem-priced items go away.
- Restock: rerolls the whole week's stock, costs gems, with a low daily cap (builder proposes the cap with the numbers; the user's original idea was 5 a day with maybe the first for gold, which suited a daily shop).

**Catalog:**
- Every item the account has ever owned (drop, shop, dungeon) is unlocked for repurchase. Kept through prestige; account-level.
- Sells at 28% of the full price, 40% of the weekly stock's, so a rebuy after prestige never costs more than the first buy (the user's pick, 2026-12-02; 60% simmed the same). Over time the catalog takes over rebuys and the weekly stock matters less.
- In the sim (50 seeds) every non-relic is found by about day 290, just after rank V; about 8 of the 17 relics by day 1,000.
- Undiscovered items show as dark silhouettes, sorted by rarity, so gaps are visible.
- Relics are in once found. Relics don't drop from bosses; the weekly stock keeps rolling unfound relics as today (`SHOP_STOCK.relicShare`), so "first relic" is reachable before dungeons exist. Each dungeon's themed relic is found only in that dungeon. (My call.)
- Opens from a button on the Hero tab and one in Wares.

**Later idea (not now):** a small gem shelf of items.

## 8. Shop layout

```
Shop tab
 ├ Wares     weekly 10 · "5d left" · [Catalog]      (gold)
 ├ Upgrades  slots · enchant · Overdrive · reroll   (gold, always open)
 ├ Supplies  Health, crit, heal (gold) · EXP, Double EXP,
 │           Freeze, Gold Pouch (gems)
 └ Looks     skins (gems)
```

- "Services" are renamed **Upgrades**, always open, each with its scene art and fixed price ladder. The 3-day rotation (`serviceTurn`) goes, and with it the daily purse's new-turn card.
- The streak freeze becomes a supply on the shelf (it keeps working per skill as today).
- The Gold Pouch moves from the Vault to Supplies. The Vault/Looks tab sells skins only.
- Gem buys are marked with the gem icon; there's no separate gem tab.

## 9. Method: ledger, targets, prices

Prices come from time targets, not the other way round. Two measures, kept apart (the user's pick, 2026-12-01, after stage 0's first numbers):

- **Time to afford** sets the prices: the day a regular player can have something while buying along a normal **shopping list** (below).
- **Superseded 2026-12-02 (second outside review):** prices now come from **days of income** (`scripts/sim/economy/effort.ts`). Each price is meant for a point in a climb and costs a set number of days of the free player's gold there; a ladder names its first and last step and rises by one factor between. Each price reads only its own point, so changing one no longer moves another (the gap pricing below bounced). The shopping list stays as the check (time to afford in list order and on its own), rebuilt around drops and the user's goals. Numbers and results: `2026-12-02-economy-report.md`.
- **The user's goals (2026-12-02):** all slots by the end of climb II; 2 epics and 3–5 rares by the end of climb I, from buying and drops; the tree on track to fill by the end of climb V; a few Health Potions each climb; 1–2 Overdrives and 1–3 rerolls each climb; enchants dear, with all 8 very hard and very late.
- **Drops gear the hero:** the sim now counts wear from every source. Rares are worn from about day 3 and an epic from about day 20, nearly all from drops, so the list buys no uncommon or rare, and the shop's job is epics and relics.
- **Time to purchase** is the check: the day the sim's random-order player actually buys it, shown with how many days late it is and as a ratio of time to afford. There's no pass/fail limit (the user's call, 2026-12-02): the sim's player picks goals at random, so the gap says as much about that rule as about the prices. It's read by comparison: the buys that come in latest show where too much competes for gold, and each experiment is compared with today's.

1. **Ledger:** every gold and gem source and sink, with when it pays or is bought (built in stage 0).
2. **Income curve:** gold earned by day of climb, per climb and player type, from the sim. Income isn't flat: it rises through a climb (each boss pays 10 more) and resets at prestige, and prestiged heroes kill faster (climb V earns about 2.5× climb I's gold by day 10).
3. **Prices from the shopping list:** each run price is set so that a regular (`decent`) player, giving a third of their gold to talents, can afford each item on the list on its day, after the items before it. The list is a pricing yardstick, not how the sim plays; the sim keeps buying in random order.
4. **Time-to-purchase check:** the random-order sim's day for each item, next to its time to afford, with days late and the ratio.
5. **Unspent gold:** gold left at each prestige and late in each climb, to check every climb still has something worth saving for.
6. **Speed-up check:** for each gem shortcut, days saved per gem; check the payer profiles hit their targets.
7. **Also reported** (ChatGPT review, 2026-12-01):
   - the share of a payer's gold that comes from Gold Pouches
   - shop vs catalog share of purchases
   - purchases per week
   - each climb's first 3 days: time to the 5th slot and the first kills
   - kills a day and gold a kill per climb
   - climb length per talent style, as the measure of each style's power

   Why later climbs earn more early: prestige bonuses and kept talents and habit ranks let a later hero tear through a climb's early bosses (24 kills by day 10 in climb V, against 11 in climb I). Over a whole climb the kill rate barely changes (0.77 to 0.91 a day), and gold a kill rises because later climbs go deeper.
8. **Experiments for the re-pricing:**
   - Gold Pouch at 3 vs 2 boss kills for 15 gems
   - sell on swap at 10% vs 20%
   - weekly shop at 60% vs 70% of catalog price
   - balanced talent share at 33% vs 40% vs 45% (the share becomes a price-sheet setting)

**Shopping list, climb I (time to afford; days from the user's notes, the rest my proposal):**

| Day | Buy |
|---|---|
| 2 | first uncommon (shop) |
| 4 | 5th slot |
| 5–6 | first rare (shop) |
| 15 | first epic (shop) |
| 19 | 6th slot |
| 25 | 7th slot |
| climb II | 8th slot, first relic |

The shop should beat drops: a boss drops 1–3 items, so the first rare drop comes around day 7–8 and the first epic drop around day 21 (estimated from the drop tables). Later climbs reach the list sooner as income rises; that's intended (§5), and the unspent-gold check watches that later climbs still have save-ups (relic, upgrade ladders, catalog rebuys, the tree). Upgrades aren't on the list: they're the sinks for gold past it.

**Today's pacing (sim, median, 5 habits):** climbs take ~30 / 40 / 50 / 60 / 70 days; rank V lands ~day 240–265. EXP sets these, not gold, and they stay.

**Player profiles:** free = the sim's `decent` player (also check `good` and `sloppy` stay sane). Light payer = **125 bought gems a month**, heavy payer = **500 a month** (stand-ins for ~$5 and ~$20; the 4:1 ratio is what matters). Pack sizes and dollar prices are deferred until the system works; the user isn't setting them yet. (Gem amounts are my call.)

**Targets (the user approved this draft; the item and slot rows were replaced by the shopping list on 2026-12-01):**

| Milestone | Free player | Payer |
|---|---|---|
| Shop items and slots | the shopping list above (time to afford) | about half the days |
| First top talent node | late climb II | late climb I |
| Tree full | eager: ~rank V (~day 250); balanced: the climb after rank V | ~rank IV |
| First relic (shop or catalog) | climb III (was climb II; moved 2026-12-02, open) | climb II (was late climb I) |
| First hero skin (gems) | ~day 60 | day 1 |
| First gem dungeon | ~day 120 | ~day 30 |

**Second chances:** on top of the table, a free player can afford about **one revive and one week of streak freezes per climb** (~30 gems a climb at today's prices) without giving up the skin or dungeon target. This sets how deep the free gem cut goes. (The user left the number to me.)

"Payer" targets are for the heavy payer unless stated; the light payer should land between the two columns. Note EXP potions speed levels, so they also speed tree points.

## 10. Gems

**Sources:** trials (sets of milestones, as built), level milestones, prestige, starting gems, free-dungeon first clears, the perfect-week drip (kept: it rewards real habits and can't be farmed), gem packs. **The free supply is cut** to match the new sinks; amounts come from §9's tables.

**Sinks:**
- Time: Gold Pouch, EXP Potion, Double EXP, restocks.
- Second chances: revives (one per boss, as today), streak freezes.
- Looks: skins.
- Dungeons: gem unlock only, permanent once bought (price from the target).
- New: change class mid-run.

**The Gold Pouch is the payer's main shortcut** (gems → gold → shop, catalog, upgrades). That's the speed-up the user asked for, not the "direct power" the anti-goals rule out: the player still spends gold at the same fixed prices. It keeps paying a set number of boss kills of gold, so one pouch is always about the same number of days saved. (My call.)

Stage 0 found it too strong: a heavy payer's pouches out-earned all their other gold (7,500 against about 5,800 in climb I, 56% of their gold). Next to try: 2 boss kills for 15 gems. Target: no more than about 35–40% of a heavy payer's gold from pouches. At 2 kills that's still about 46%, so the once-a-day limit may need tightening too.

**Real money at launch:** gem packs only. Pack sizes and gems per dollar are deferred until the system works (the user's call).

## 11. Approaches

- **A. One design, built in stages (picked).** The pieces depend on each other (tree gold competes with items; gem cuts depend on gold numbers), so one design; built as stage 0 sim ledger + numbers, 1 gold, 2 shop, 3 gems.
- B. A design per topic: smaller pieces, but gem numbers need gold and tree numbers, so earlier designs would be reopened.
- C. Numbers first: sim the economy before describing it; tuning something not yet defined.

Choices within the design, all the user's: catalog cheaper than the shop, at 40% of its price (vs shop cheaper, vs 60%; changed 2026-12-02); tree gold by node height (vs by ranks owned); items gold only (gem shelf later); weekly shop (vs daily, every 3 days); Upgrades always open (vs rotation); all three heroes free (vs Ranger locked); dungeons gems only (vs real money, vs either).

## 12. Build stages

0. **Sim ledger and numbers.** Extend `scripts/sim/` to track gold and gems earned and spent per day and per climb, with a free and payer spending rule. Derive every price from §9, print the target table (target day vs simmed day). The user reviews the tables before stage 1.
1. **Gold.** Fixed prices, prestige factor gone, talent points + gold by node height, Upgrades always open (rotation gone), sell on swap.
2. **Shop.** Weekly Wares at 70% (unfound items only), gem restock, catalog at 28% (account-level), Supplies and Looks tabs, Freeze and Gold Pouch moved.
3. **Gems.** New gem prices and the cut free supply, Vault gem items gone, class change mid-run. Dungeon gem prices and gem packs are recorded here and built with dungeons and the store work.

## 13. Current saves (the user's call)

- Every owned talent rank is kept as is. No gem or gold refund.
- No back-dated talent points: points start from the next level gained.
- The catalog starts from the hero's current items only (`ownedItemIds` holds what's held now, not a history). High-score runs are ignored: the user is removing high scores, since runs no longer reset.
- Gems already spent (tree, Vault) stay spent. Three players are affected; the run-conversion backup still applies.

## 14. Left to the builder

- How the weekly stock stays build-relevant once it stocks only unfound items.
- Sell-on-swap rate (~10%) and whether it shows on the swap popup.
- Restock cap and price.
- Class change mid-run: what happens to gear that doesn't fit the new class, and the price.
- The exact node-height price bands.
- Upgrade price ladders.
