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
- **New: selling on a swap.** When a new item replaces one, the old one sells for ~10% of its price instead of vanishing.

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

**Prices:** one fixed gold price per rarity, the weekly stock's; the catalog, a deal and a swap's sale are shares of it. Placeholder shape: uncommon 150, rare 600, epic 2,500, relic 8,000; the real numbers come from §9.

**Drops:** unchanged (level-based rarity odds, 1–3 per kill as today). One drop per boss was simmed and dropped (the user, 2026-12-02).

**One shop screen (Wares), two parts** (the user's pick, 2026-12-02, after a ChatGPT review): the weekly featured items on top, the permanent shop (the catalog) below. No separate catalog button.

**Weekly featured items:**
- Turns over **weekly**: 4 items, a "Nd left" ribbon. Rares, epics and relics only.
- What it stocks depends on the hero's level when the week's stock is drawn:
  - Levels 1–4: 4 rares.
  - Levels 5–29: 2 epics, 2 rares.
  - Level 30+: 1–3 epics, the rest rares, and a relic in about a third of weeks (level 30, about climb II day 24: the user's pick, 2026-12-02, after 40).
  The stock only ever turns over weekly; nothing changes it mid-week except a gem restock. Every climb starts at level 1, so each climb starts over at the first step.
- **At most one relic** a week.
- **Relic guarantee:** once relics can stock, after two weekly stocks in a row with no relic the next one has one, so saving for a first relic never waits on luck.
- Sells at the price.
- Stocks only items the account has never owned (discovery). A slot whose rarity has run out takes another rarity the level allows (a relic last, still at most one).
- **Deals:** only when not enough unfound items are left to fill the 4 slots, the empty slots show items already found at 30% of the price, half the permanent shop's. Late in the game, when almost everything is found, the weekly section turns into mostly deals.
- Gold only. The Vault's gem-priced items go away.
- In the sim (50 seeds, 2026-12-02), against the old 10-item stock and 40% catalog: the weekly part (deals in) is 14% of a free player's worn gear at the end of climb V (was 8%) and 33% of a heavy payer's (was 12%); 2+ epics worn by the end of climb I in 38% of runs (was 22%); every non-relic found around day 304 (was 280). The dearer catalog takes gold from slots in climb II: all 4 bought by its end in 36% of runs (was 62%).
- Restock: rerolls the whole week's stock, costs gems, with a low daily cap (builder proposes the cap with the numbers; the user's original idea was 5 a day with maybe the first for gold, which suited a daily shop).

**Permanent shop (catalog):**
- Every common and uncommon, found or not.
- Every rare, epic and relic the account has ever owned (drop, shop, deal, dungeon). Kept through prestige; account-level.
- Sells at 60% of the price, so a rebuy after prestige never costs more than the first buy (the user's pick, 2026-12-02, after 40%; the two simmed the same).
- Rares and up not found yet show as dark silhouettes, sorted by rarity, so gaps are visible.
- Relics are in once found. Relics don't drop from bosses; the weekly stock keeps rolling unfound relics, so "first relic" is reachable before dungeons exist. Each dungeon's themed relic is found only in that dungeon. (My call.)
- Also opens from a button on the Hero tab.

**Later idea (not now):** a small gem shelf of items.

## 8. Shop layout

```
Shop tab
 ├ Wares     weekly 4 · "5d left" / permanent shop  (gold)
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
| Shop items and slots | the shopping list above (time to afford) | about two thirds of the days (1.5× the free player's gold, §10; was "about half") |
| First top talent node | late climb II | late climb I |
| Tree full | eager: ~rank V (~day 250); balanced: the climb after rank V | ~rank IV |
| First relic (shop or catalog) | climb III (was climb II; moved 2026-12-02, open) | climb II (was late climb I) |
| First gem dungeon | early climb II (~day 35, after the first prestige's gems) | day 1 |
| First bought skin | — (a free player's gems buy dungeons) | day 1 |
| Second gem dungeon | climb IV (2 by rank V) | ~day 30 |

**A free player's gems buy dungeons** (the user, 2026-12-03, after the gem sim; was 1 bought skin and 2 dungeons): about **2 by rank V**, a little more or less is fine, with a third coming soon after. Skins are what payers collect; a payer buys the first dungeon, a hero skin, then the second dungeon. The sim's free player buys dungeons in a row and keeps a revive back.

**Second chances:** on top of the table, a free player can afford about **one revive and one week of streak freezes per climb** (~45 gems a climb: a 30-gem revive and 14 of freezes) without giving up the skin or dungeon targets. (The user left the number to me.)

**Speed spender** (a fourth profile, the user's ask, 2026-12-02): a free player who skips looks and dungeons and puts every gem into time savers. Checks: climb I gold at most ~15% over the plain free player's, and climbs at most ~10% shorter. If either is over, it comes back to the user before any saver's price or limit changes.

"Payer" targets are for the heavy payer unless stated; the light payer should land between the two columns. Note EXP potions speed levels, so they also speed tree points.

## 10. Gems

Stage 3's gem design (the user, 2026-12-02). Every gem number today is a placeholder: the sim sets the prices from the targets (§9), and the numbers below are starting points.

**Sources:**
- Kept: starting gems (30), level milestones (120, once per account), trials (275, once), prestige (80 each), gem packs.
- **New: login bonus.** 2 gems for every 7 days logged in, about 104 a year. The days needn't be in a row: a missed day pauses the count, it doesn't reset it (the user, 2026-12-03, after the review; a missed habit already costs through the boss, and this isn't a habit streak). Opening the app counts; no habit check needed.
- **Gone: the perfect week** (replaced by the login bonus) and **dungeon first-clear gems** (paying gems to enter and earning them back is circular).
- Free income falls every climb (about 145 spendable in climb I to about 60 in climb V), since only prestige keeps paying.

**Time savers: each priced against its own effect** (after the 2026-12-03 review; first drafted as one rate of 20 gems per day saved). A day of EXP and a day of gold do different things: gold speeds buys, EXP shortens climbs and moves prestige. So each saver is tested on its own measures (§9's speed spender, and the payer checks below). One boss kill of gold ≈ one day of income (0.8 kills a day plus the 0.2-kill purse).

| Saver | Saves | Starting price |
|---|---|---|
| Gold Pouch, small (1 kill of gold) | ~1 day of gold | 25 |
| Gold Pouch, large (2 kills) | ~2 days of gold | 45 (a bulk deal, the user's pick) |
| EXP Potion (+25% EXP, 3 days) | ¾ day of EXP | 15 → **30** (the sim, 2026-12-03: at 15 climb I runs 0.87× as long) |
| Double EXP (**+50%** EXP, 3 days; was +100%) | ~5 days of a climb, drunk at its start | **80** (the sim, 2026-12-03) |
| Restock | the week's four now instead of waiting (no gold saved) | 15 |

**Double EXP, the user's pick (2026-12-03, after the gem sim, `2026-12-03-gem-sim-report.md`):** weakened to +50%, no limit (kept simple). At +100% one boost saved ~9–10 days, and no price stopped a free player who saved for it; 200 was too high and competed with dungeons and skins. At +50% the price is 80: a speed spender who saves for it reaches rank V on about day 259 against the free player's 279, the same as one who spreads its gems over every saver (about day 257). At 60 the saver gets about 2 a climb (day 239).

Pouches are poor value on purpose: gold is the resource that speeds everything else, so a pouch is a payer's convenience, not the best use of a free player's gems. The daily limits stay (pouches once a day each, EXP potions back every 3 days), so a big gem pile can't be spent all at once. A free player who skips looks and dungeons can spend theirs on savers; the speed spender (§9) checks it stays small.

**Second chances:** revive 30 gems, flat, allowed on every death (once per boss, as today); streak freezes 2 a day. A revive saves about 2–3 days of death setback; the sim shows whether 30 is too cheap. No rising price or extra limits until it does.

**Class change mid-run:** about 30 gems.

**Looks and dungeons:** skins cost more than dungeons (the user, 2026-12-02). Dungeons are play and hold their own relic, so they're the cheaper gem buy; skins are what payers collect, and about 28 looks make the long payer sink. Not every player can afford everything: saving toward one is the point.

| Buy | Starting price |
|---|---|
| Dungeon (gem unlock, permanent once bought) | 150 → **200** (the gem sim, 2026-12-03: 2 by rank V; 150 gave about 3) |
| Plain arena or home look | 170 |
| Premium arena or home look | ~220 |
| Hero skin | ~280 |

**No free dungeons** (the user, 2026-12-03): every dungeon is bought with gems; the free dungeons the engine unlocks at prestige ranks I and III go. With the talent tree off gems, dungeons are what a free player's gems are for: about **2 by rank V**, a little more or less is fine.

Each dungeon has its own stage, and clearing it gives that arena skin free (the user's plan, for the dungeon design). So a dungeon beats buying an arena skin outright, which rewards play. A free player's 2 dungeons bring 2 arena looks with them. At 200 a dungeon costs a little more than a plain arena look (170) but brings its arena, its relic and the play.

**The Gold Pouch is the payer's main shortcut** (gems → gold → shop, catalog, upgrades). That's the speed-up the user asked for, not the "direct power" the anti-goals rule out: the player still spends gold at the same fixed prices. It keeps paying a set number of boss kills of gold, so one pouch is always about the same number of days saved. **Target: a heavy payer earns about 1.5× the free player's gold over a climb** (a third of it from pouches), measured over the whole climb, not month by month. **Warning: 1.67× (40% from pouches)**, which comes back to the user. The user's pick, 2026-12-03, after the review (was a 40% cap; the old 25-gem, 2-kill placeholder gave 46% in climb II).

**Real money at launch:** gem packs only. Pack sizes and gems per dollar are deferred until the system works (the user's call).

## 11. Approaches

- **A. One design, built in stages (picked).** The pieces depend on each other (tree gold competes with items; gem cuts depend on gold numbers), so one design; built as stage 0 sim ledger + numbers, 1 gold, 2 shop, 3 gems.
- B. A design per topic: smaller pieces, but gem numbers need gold and tree numbers, so earlier designs would be reopened.
- C. Numbers first: sim the economy before describing it; tuning something not yet defined.

Choices within the design, all the user's: catalog cheaper than the shop, at 60% of its price, with weekly deals at 30% (vs shop cheaper, vs 40%; changed 2026-12-02); one Wares screen, weekly on top and the permanent shop below (vs a separate catalog); tree gold by node height (vs by ranks owned); items gold only (gem shelf later); weekly shop (vs daily, every 3 days); Upgrades always open (vs rotation); all three heroes free (vs Ranger locked); dungeons gems only (vs real money, vs either).

Stage 3's gem choices (2026-12-02): looks and dungeons priced from the free player's gem income at their target day, time savers each priced against its own effect (vs one gems-per-day-saved rate, dropped after the 2026-12-03 review since EXP and gold days do different things); dungeons cheaper than skins, so dungeon first (vs skin first); the login bonus pauses on a missed day (vs resetting; the user switched after the review); the pouch keeps two sizes with a bulk deal on the large (vs one size); heavy payer at 1.5× the free player's gold with 1.67× as a warning (vs a 40% cap).

## 12. Build stages

0. **Sim ledger and numbers.** Extend `scripts/sim/` to track gold and gems earned and spent per day and per climb, with a free and payer spending rule. Derive every price from §9, print the target table (target day vs simmed day). The user reviews the tables before stage 1.
1. **Gold.** Fixed prices, prestige factor gone, talent points + gold by node height, Upgrades always open (rotation gone), sell on swap.
2. **Shop.** One Wares screen: 4 weekly items (unfound rares and up, deals at 30% when they run short) over the permanent shop at 60% (every common and uncommon, every item found; account-level), gem restock, Supplies and Looks tabs, Freeze and Gold Pouch moved.
3. **Gems.** First the sim: the login bonus in, the perfect week and dungeon first-clear gems out, every gem sink at its starting price (§10), the speed spender added, the skin and dungeon targets (§9), Double EXP at 35–40 and at 60, and one gem ledger by climb (each source earned, spent and carried over, so the free supply sums are printed, not worked out by hand); the report also separates gold from play and from pouches, climb length and prestige day, and deaths, revives and setbacks avoided; then set each gem price from the results. Then the game: the new prices, the login bonus replacing the perfect week, the small and large pouch prices, class change mid-run. The Vault's gem items and gem talent ranks are already gone. Dungeon prices, the dungeon arena-skin reward and gem packs are recorded here and built with dungeons and the store work.

## 13. Current saves (the user's call)

- Every owned talent rank is kept as is. No gem or gold refund.
- No back-dated talent points: points start from the next level gained.
- The catalog starts from the hero's current items only (`ownedItemIds` holds what's held now, not a history). High-score runs are ignored: the user is removing high scores, since runs no longer reset.
- Gems already spent (tree, Vault) stay spent. Three players are affected; the run-conversion backup still applies.

## 14. Left to the builder

- How the weekly stock stays build-relevant once it stocks only unfound items (deals help late; class fit is untested).
- Sell-on-swap rate (~10%) and whether it shows on the swap popup.
- Restock cap and price.
- Class change mid-run: what happens to gear that doesn't fit the new class, and the price.
- The exact node-height price bands.
- Upgrade price ladders.

**Stage 2's calls (built 2026-12-02):**
- Restock: 10 gems, once a day. It redraws all four, never the potions or the relic count.
- A weekly item found mid-week (a drop) sells at the deal price from then on, so it never costs more than in the permanent shop.
- The week's four live on the account, drawn on the first look at Wares each Monday week (the band is the hero's level then), so a death or a prestige keeps them.
- Supplies opens with the Shop (level 7), so the streak freeze and the Gold Pouch open at 7, not 10.
- Potions keep their 3-day window. A death keeps the ones bought (the hero carries over); a prestige's fresh hero gets them all back.
- A drop turned down still counts as found (as the sim counts); a shop offer turned down does not (it was never held).
- The Wares dot comes back each new week, not each day.

**Stage 3's calls (2026-12-02, mine, from the builder check):**
- The sim decides every gem price (the user: today's numbers are placeholders). §10's prices are only where the sim starts; the game then takes the sim's prices, skins included. Skins already owned stay owned.
- The 1.5× gold target binds the payer's speed, not a days target: at it a payer reaches shop items in about two thirds of the free player's days.
- The speed spender's checks are a warning, not pass/fail (as with time to purchase): the report shows them, and a fail comes back to the user before any saver's price or limit changes.
- The free sim player spends gems in this order: a revive and a week of freezes each climb, then dungeons (three in a row, to show whether a third fits), then time savers. A payer: the first dungeon, a hero skin, the second dungeon (was the free player's order until 2026-12-03).
- Logged in = the app opened that day (the daily purse's first open). The sim's players open the app every day they play. A perfect week under way when the update lands is dropped; the login count starts at 0.
- `FREE_DUNGEONS`, `FREE_DUNGEON_BOSS_GEMS` and `dungeonFirstClears` go; in the sim a dungeon is a gem sink only.

**Stage 3's game (built 2026-12-03, `docs/superpowers/plans/2026-12-03-economy-stage3-gems-game.md`):**
- Prices as the sim set them: Gold Pouch 25 / 45, EXP Potion 30, Double EXP 80 at +50%, restock 15, revive 30, dungeon 200 (`DUNGEON_GEMS`, a number only until dungeons are built). The sim's `PRICES.gems` now reads them from the engine; the hero skin's 280 is still the sim's own.
- The login bonus counts purse claims (`Account.loginDays`): every 7th pays 2 gems with the claim, logged as `7 days +2 gems`. A purse never claimed doesn't count that day. The perfect week, and the miss tracking only it used, are gone.
- The purse comes in sets of seven (the user, 2026-12-03, mock `docs/mockups/purse-week-boxes.html`): each set is priced on its day 1 from the boss then, a fifth of a kill with each day priced one boss further on (`purseSet`; 85%→115% of the day-1 boss was tried first and paid 10–12% less purse gold in the sim, since the boss moves on while the set is locked), in whole gold so the steps show, and locked (`Account.purseWeek`) so the numbers shown never change. The popup shows the seven as boxes four over three: claimed days checked off in red, today lifted, day 7 its gems only (it pays its gold too, in the big number). A death keeps the set; a prestige reprices the days still ahead from boss 1. The sim plays the same sets.
- A Double EXP bought at +100% before the update runs out at +100%, still read as Double EXP.
- No free dungeons: prestige ranks I and III give their bonuses and gems and no special (the user's pick); the ladder, the prestige popup and the level-up card show no special for them.
- Still open: skin prices (the sheet's 280 hero skin), class change mid-run, gem packs.
