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
- Gem shelf of items: parked as a later idea (see §6).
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
- **New: selling on a swap.** When a new item replaces one, the old one sells for ~10% of its catalog price instead of vanishing.

**Sinks (all fixed prices, set from §9)**
- Shop wares and catalog buys (§7).
- Upgrades: slots 5–8, enchant, Overdrive, reroll. Each has a fixed price ladder (the nth buy has its own price). Always open, no rotation (§8).
- Talent ranks (§6).
- Gold supplies: Health Potion, crit and heal boosts.

**Removed:** the prestige price factor (`GOLD_PRICE_FACTOR`) and every `× bossGold` price. Prestige resets boss gold, so each climb repeats the arc from "can't afford an epic" to "epics are cheap"; a prestiged hero climbs faster and reaches the big buys sooner. `RUN_PRICE_FACTOR` goes too.

**Death** keeps its setback (lose a share of gold, one item, levels). Prestige keeps resetting level, gold, items, slots and run buys.

## 6. Talent tree

- **Points:** 1 talent point per level gained, on every climb. Unspent points carry through prestige, like ranks.
- **Gold:** each rank also costs gold, set by how high its node sits on the shoot (bottom cheap, top nodes like Executioner the big save-ups). The price shows on the node.
- **No gems.** Ranks stay permanent. Deeper roots (prestige II/IV) adds ranks the same way.
- Points can pile up early in a climb and get spent as gold catches up; that's intended.

## 7. Items: drops, shop, catalog

**Prices:** one fixed gold price per rarity (catalog price). Placeholder shape: uncommon 150, rare 600, epic 2,500, relic 8,000; the real numbers come from §9.

**Drops:** unchanged (level-based rarity odds, 1–3 per kill as today).

**Shop (Wares):**
- Turns over **weekly**: 7 items, a "Nd left" ribbon.
- Sells at ~60% of catalog price.
- Leans toward items the player hasn't found yet (the shop's job is discovery and deals).
- Gold only. The Vault's gem-priced items go away.
- Restock: rerolls the whole week's stock, costs gems, with a low daily cap (builder proposes the cap with the numbers; the user's original idea was 5 a day with maybe the first for gold, which suited a daily shop).

**Catalog:**
- Every item the account has ever owned (drop, shop, dungeon) is unlocked for repurchase. Kept through prestige; account-level.
- Full catalog price. Undiscovered items show as dark silhouettes, sorted by rarity, so gaps are visible.
- Relics are in once found. Relics don't drop from bosses; the weekly stock keeps rolling unfound relics as today (`SHOP_STOCK.relicShare`), so "first relic" is reachable before dungeons exist. Each dungeon's themed relic is found only in that dungeon. (My call.)
- Opens from a button on the Hero tab and one in Wares.

**Later idea (not now):** a small gem shelf of items.

## 8. Shop layout

```
Shop tab
 ├ Wares     weekly 7 · "5d left" · [Catalog]       (gold)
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

Prices come from time targets, not the other way round.

1. **Ledger:** every gold and gem source and sink, with when it pays or is bought.
2. **Income curves:** the sim (`npm run sim`) prints gold and gems earned per day for each player type, per climb. Today's sim has no gem or shop tracking; extending it is the first build step.
3. **Prices from targets:** a price = what the target player has earned (minus what they'd spend elsewhere) by the target day.
4. **Speed-up check:** for each gem shortcut, days saved per gem; check the payer profiles hit their targets.

**Today's pacing (sim, median, 5 habits):** climbs take ~30 / 40 / 50 / 60 / 70 days; rank V lands ~day 240–265. EXP sets these, not gold, and they stay.

**Player profiles:** free = the sim's `decent` player (also check `good` and `sloppy` stay sane). Light payer = **125 bought gems a month**, heavy payer = **500 a month** (stand-ins for ~$5 and ~$20; the 4:1 ratio is what matters). Pack sizes and dollar prices are deferred until the system works; the user isn't setting them yet. (Gem amounts are my call.)

**Targets (the user approved this draft):**

| Milestone | Free player | Payer |
|---|---|---|
| First rare from the shop | climb I, day 2–3 | day 1 |
| First epic from the shop | climb I, ~day 10 | ~day 5 |
| 6th slot / 8th slot | climb I, day 7 / ~day 25 | half the time |
| First top talent node | late climb II | late climb I |
| Tree full | ~rank V (~day 250) | ~rank IV |
| First relic (shop or catalog) | climb II | late climb I |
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

**Real money at launch:** gem packs only. The builder proposes pack sizes and gems per dollar in stage 0 from standard store price tiers; the user reviews them with the tables. (My call.)

## 11. Approaches

- **A. One design, built in stages (picked).** The pieces depend on each other (tree gold competes with items; gem cuts depend on gold numbers), so one design; built as stage 0 sim ledger + numbers, 1 gold, 2 shop, 3 gems.
- B. A design per topic: smaller pieces, but gem numbers need gold and tree numbers, so earlier designs would be reopened.
- C. Numbers first: sim the economy before describing it; tuning something not yet defined.

Choices within the design, all the user's: shop cheaper than catalog (vs same price, vs catalog cheaper); tree gold by node height (vs by ranks owned); items gold only (gem shelf later); weekly shop (vs daily, every 3 days); Upgrades always open (vs rotation); all three heroes free (vs Ranger locked); dungeons gems only (vs real money, vs either).

## 12. Build stages

0. **Sim ledger and numbers.** Extend `scripts/sim/` to track gold and gems earned and spent per day and per climb, with a free and payer spending rule. Derive every price from §9, print the target table (target day vs simmed day). The user reviews the tables before stage 1.
1. **Gold.** Fixed prices, prestige factor gone, talent points + gold by node height, Upgrades always open (rotation gone), sell on swap.
2. **Shop.** Weekly Wares at ~60%, discovery lean, gem restock, catalog (account-level), Supplies and Looks tabs, Freeze and Gold Pouch moved.
3. **Gems.** New gem prices and the cut free supply, Vault gem items gone, class change mid-run. Dungeon gem prices and gem packs are recorded here and built with dungeons and the store work.

## 13. Current saves (the user's call)

- Every owned talent rank is kept as is. No gem or gold refund.
- No back-dated talent points: points start from the next level gained.
- The catalog starts from the items the save already records: the hero's current items (`ownedItemIds` holds only what's held now, not a history) plus the items in saved high-score run snapshots. (Which records to read is my call.)
- Gems already spent (tree, Vault) stay spent. Three players are affected; the run-conversion backup still applies.

## 14. Left to the builder

- Catalog discovery lean: how strongly the weekly stock favors unfound items, and how it stays build-relevant.
- Sell-on-swap rate (~10%) and whether it shows on the swap popup.
- Restock cap and price.
- Class change mid-run: what happens to gear that doesn't fit the new class, and the price.
- The exact node-height price bands.
- Upgrade price ladders.
