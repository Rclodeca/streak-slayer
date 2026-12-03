# StreakSlayer: gem design for review

2026-12-03. A review request for the gem side of the economy rework (stage 3). The gold side was reviewed twice already (`2026-12-02-economy-report.md`). The full design is `2026-12-01-economy-rework-design.md` §9–§10. **No gem price here is final:** the sim will set each one from the targets below. These are the starting points and the method. The sim hasn't been updated for this design yet, so the numbers are rough sums plus a baseline from the old placeholder prices.

## The game, briefly
- A habit-tracker RPG. Completing habits damages a boss, and each kill pays gold. A run is a **climb** that ends in **prestige** (ranks I–V). Prestige resets level, gold, items, slots and upgrades.
- Climbs last about 31 / 49 / 57 / 68 / 75 days (EXP sets this, not gold). Rank V lands around day 270.
- Gold buys items, slots, upgrades, talents and the prestige itself, all at fixed prices set from "days of income".
- **Gems** are the premium currency. They come free from play or in bought packs. They shorten time, give second chances, and buy looks and dungeons. They never buy power directly (items, enchants, talent ranks, slots).
- Audience: the designer and two friends for now, aiming for a mobile release later. There's no competition between players.

## Player profiles
- **Free:** the sim's "decent" player (about 0.8 boss kills a day), buys no gems.
- **Light payer:** 125 bought gems a month (a stand-in for about $5).
- **Heavy payer:** 500 a month (about $20).
- **Speed spender (new):** a free player who skips looks and dungeons and spends every gem on time savers.

## Faucets (gems in)
| Source | Amount | Notes |
|---|---|---|
| Starting gems | 30 | once |
| Level milestones | 120 in all | 4 each at L5–20, 8 at L25–40, 12 at L45–70; once per account, not per climb |
| Trials (milestone sets) | 275 in all | once; front-loaded (about 100 in climb I) |
| Prestige | 80 each, 400 in all | |
| **New: login bonus** | 2 gems per 7 days logged in a row | about 104 a year; a missed day resets the count |
| Removed: perfect week | was 2 a week | replaced by the login bonus |
| Removed: dungeon first-clear gems | were 100 | dungeons now cost gems to enter, so paying gems back was circular |

**Free income by climb, rough (new faucets):** about 170 / 168 / 152 / 131 / 108 earned, or about 730 by the end of climb V. Less about 25 a climb for second chances, plus about 80 from trial sets the sim doesn't model, that's **about 650–700 spendable by rank V**. Income falls every climb because levels and trials pay only once. Climb I is the richest.

## Sinks (gems out)
**Time savers, priced at one rate: about 20 gems per day saved.**

| Saver | Saves | Starting price | Limit |
|---|---|---|---|
| Gold Pouch, small (1 boss kill of gold) | ~1 day of gold | 20 | once a day |
| Gold Pouch, large (2 kills) | ~2 days of gold | 35 (a bulk deal) | once a day |
| EXP Potion (+25% EXP, 3 days) | ¾ day of EXP | 15 | once per 3 days |
| Double EXP (+100% EXP, 3 days) | 3 days of EXP | 60 | once per 3 days |
| Restock (redraw the weekly 4 shop items) | waiting time only | 15 | once a day |

- **How 20 was set:** the heavy payer buys 500 gems a month. The target is at most **40% of a heavy payer's gold from pouches**, which is 1.67× the free player's gold, so items come in about 60% of the days. To hit that, a month's gems can buy at most about 20 days of extra gold. That's 25 gems a day if everything went to pouches, less what goes on looks and dungeons.
- **Why one boss kill counts as one day:** a player gets about 0.8 kills a day plus a daily purse worth 0.2 of a kill.
- **Where the 40% came from:** a rule of thumb from the last review, not data. We considered 1.5× (a third of the gold from gems, which would put the rate at about 25 a day) and kept 40% for now.

**Second chances (cheap on purpose, below the rate):**
- revive at about 15 gems, once per boss (it saves about 2–3 days of death setback)
- streak freeze at 2 gems a day
- the goal: a free player can afford one revive and a week of freezes each climb

**Class change mid-run:** about 30.

**Looks and dungeons (priced from the free player's gem income at the target day):**
| Buy | Starting price |
|---|---|
| Dungeon (a ~6-boss side challenge with its own relic; permanent once bought) | 150 |
| Plain arena or home look | 170 |
| Premium arena or home look | ~220 |
| Hero skin | ~280 |

- Skins cost more than dungeons. Dungeons are play, and paywalling play hard feels bad. Skins are what payers collect, and about 28 looks make a long payer sink.
- Each dungeon has its own arena, and clearing it gives that arena skin free. So a dungeon is a better deal than buying an arena skin.

## Targets
| Milestone | Free | Heavy payer |
|---|---|---|
| First dungeon | ~day 35–50 | day 1 |
| First bought skin | ~climb IV (~day 140) | day 1 |
| Second dungeon | late climb V | ~day 30 |
| Gold from pouches | — | at most ~40% of a climb's gold |

The light payer should land between free and heavy. Over five climbs a free player affords **1 bought skin and 2 dungeons** (about 580 gems), with a little left for a class change or a time saver. The free sim spends in this order: second chances, then the first dungeon, then a hero skin, then the second dungeon, then time savers.

**Rough check (my sums, not simmed):**
- First dungeon at the end of climb I (~day 30), a little before its target.
- The skin early in climb IV.
- The second dungeon mid to late climb V.
- The heavy payer buys a skin and a dungeon on day 1.

**Speed spender check:** climb I gold at most ~15% over the free player's, and climbs at most ~10% shorter. It's a warning, not pass/fail. **Expected problem:** a free player's ~150 spendable gems in climb I buy about 7 days of gold, around +18% of climb I's gold. So climb I probably fails, because trials pay most of their gems there.

## Baseline from the old placeholders (sim, 20 seeds, for comparison only)
The old prices: pouch 25 for 2 kills, skin 250 in the sim (120 in the game), dungeon 170, revive 15.

| | Free | Heavy |
|---|---|---|
| First skin | day 74 | day 1 |
| First dungeon | day 139 | day 31 |
| Pouch share of gold, climbs I–V | — | 29% / 46% / 43% / 40% / 39% |

The heavy payer spent about two thirds of their gems on pouches and none on Double EXP or restocks. The free player spent only 17–25 gems a climb outside the skin and dungeon.

## Questions for the reviewer
1. **One rate for every time saver.** Is "gems per day saved" a sound way to price them? Does a day of EXP equal a day of gold? EXP sets climb length; gold sets what you can buy.
2. **The 40% cap (1.67× a free player's gold).** Is that a sensible speed for a heavy payer in a solo game whose point is saving up for big buys? Would 1.5× be safer?
3. **Climb I's gem bulge.** Trials pay most of their gems in climb I, which is the climb most sensitive to speed-ups. Should trial gems be spread out, the speed savers limited early, or is it fine?
4. **Skins above dungeons,** with each dungeon giving its arena skin free. Any risk that the bought arena looks become pointless?
5. **Free supply falling each climb** (about 170 down to 108). Does a late climb still have a gem goal, or does it need a late source?
6. **Second chances priced below the rate.** A revive at 15 saves 2–3 days, so a payer reviving every death gets cheap speed. A problem?
7. **The login bonus** (2 per 7 days in a row, reset on a miss). Is that the right size next to the other sources? Is a reset too harsh for a habit app?
8. **Anything missing** from the faucets, sinks or checks.

## Review outcome (2026-12-03)
ChatGPT reviewed this report. Taken into the design (`2026-12-01-economy-rework-design.md` §9–§10):
- Time savers priced each against its own effect, not one rate. Pouches 25 / 45; Double EXP tested at 35–40 against 60.
- Heavy payer target 1.5× the free player's gold over a climb, with 1.67× (40% from pouches) as the warning line.
- Login bonus pauses on a missed day instead of resetting; opening the app counts.
- Revive 30, flat, on every death.
- One gem ledger by climb in the sim, so the free supply is printed instead of summed by hand. The 825 vs ~730 gap: the fifth prestige pays after climb V (−80), unsimmed trials (−79), unreached trial rungs (about −10), login (about +75).
- Not changed yet, pending the sim: faucets, trial timing, revive rules.
