# StreakSlayer: gold economy rework, current numbers and what we've tried

2026-12-02, second version, after an outside review (ChatGPT) of the first. The first version is in git at `8f4a781`. The current sheet is `scripts/sim/economy/prices.ts`, and its targets are in `scripts/sim/economy/effort.ts`. Reproduce: `npm run sim -- --economy --seeds 20` (about 35s).

## What changed in this round
- **The sim now counts boss drops.** Before, "first epic" only counted an epic the player bought. Now it also records the first rare, epic and relic worn from any source, where each came from, and the gear worn at each climb's end.
- **Prices come from days of income.** Each price is meant for a point in a climb and costs a set number of days of gold income there. Changing one price no longer moves another, which ends the bouncing between passes.
- **The user's goals are now a table in the report** (see "Goals" below).
- **Prestige costs gold:** 1,000 for the first rank, rising to 3,060 for the fifth.
- **The report is easier to read.** The gold tables are averages per run, so their rows add up (every finished climb ends at 0 left). Each day is shown in one format. "Bought" and "worn" are labeled apart.
- **The sim's random buyer is a little more realistic.** It only picks an upgrade within about a week's income. When the weekly stock turns over, it keeps saving for the same rarity instead of dropping the goal.

## The game
StreakSlayer is a habit-tracker RPG. Completing habits damages a boss, and each kill pays gold.
- **Boss gold:** `40 + 10 × boss number` a kill. A daily purse adds a fifth of one kill. Replacing a worn item sells the old one for 20% of its price.
- **Climbs:** a run is a climb, ending in prestige (ranks I to V). Prestige resets level, gold, items, slots and upgrades. Talent ranks are kept.
- **Talents:** a tree bought with gold (about 32,000 for all of it), meant to fill by the end of climb V.
- **Gems:** the premium currency (free from levels, trials and prestige, or bought in packs). Gems never buy direct power.

## The sim
- **Players:** 20 seeded runs of a "decent" player (about 0.8 kills a day) from first launch to day 300 (rank V lands around day 270).
- **Shopping:** each next goal is a slot, an item or an upgrade, equally likely. For items it aims for the best one within about 3 days' income. Balanced talents get 40% of the climb's gold.
- **Payer types:** free buys no gems; light buys 125 gems every 30 days; heavy buys 500.

| Climb | Days | Gold earned | Gold a day |
|---|---|---|---|
| I | 31 | 6,460 | 214 |
| II | 47 | 11,765 | 246 |
| III | 57 | 17,485 | 316 |
| IV | 65 | 23,390 | 379 |
| V | 71 | 30,725 | 445 |

## The biggest finding: bosses gear the player
| | Climb I | Climb II | Climb III |
|---|---|---|---|
| Rares dropped | 10.5 | 19.9 | 30.9 |
| Epics dropped | 1.4 | 3.4 | 5.3 |
| Epics worn at the climb's end | 1.3 | 3.0 | 4.6 |
| Rares worn at the climb's end | 4.6 | 3.9 | 3.3 |
| Worn items that dropped | 82% | 82% | 77% |

- **First rare worn:** day 3 (70% from a drop).
- **First epic worn:** around day 20–27 (about 95% from a drop).
- **First epic bought:** day 85 (climb III). This was the old report's "epic on day 97" alarm: the player already wears a dropped epic by then.
- **Shop uncommons and rares barely matter.** Drops cover them from day 3, so the shop's job is epics and relics.

## Current prices
| Item | Catalog | Weekly shop (70%) | Sell (20%) |
|---|---|---|---|
| Uncommon | 335 | 235 | 65 |
| Rare | 535 | 375 | 105 |
| Epic | 1,765 | 1,235 | 355 |
| Relic | 3,015 | 2,110 | 605 |

| Other gold prices | Price |
|---|---|
| Slots 5th / 6th / 7th / 8th | 255 / 535 / 780 / 1,040 |
| Overdrive | 385 / 770 / 1,545, then 1,545 each |
| Reroll | 145 / 310 / 660, then 660 each |
| Enchant 1st to 8th | 1,370 / 2,130 / 3,300 / 5,120 / 7,945 / 12,325 / 19,120 / 29,660 (80,970 for all 8) |
| Prestige, rank I to V | 1,000 / 1,325 / 1,750 / 2,315 / 3,060 |
| Health Potion | 60 |
| Talent rank by node height 1–6 / top node | 25 / 50 / 100 / 175 / 275 / 400 / 1,500 |

Gem prices are unchanged: Gold Pouch 25 gems for 2 kills of gold, at most once a day; skin 250; gem dungeon 170.

## How prices are set now: days of income
Each price has a point in a climb and a number of days of the free player's gold income there. The price is that many days of gold. Gold a day is read per run (the week around the day, without the starting gold), then the median is taken. A ladder names its first and last step, and every step between rises by the same factor. The sheet above is a 50-seed run's output; the first prestige step was kept at the user's 1,000 (the method gives about 900).

| Price | Meant for | Days of income |
|---|---|---|
| Shop uncommon / rare | I·2 / I·6 | 1.3 / 1.8 |
| Shop epic | I·15 | 6.25 |
| Shop relic | III·20 | 8 |
| Slots 5th / 6th / 7th / 8th | I·4 / I·12 / II·8 / II·25 | 1.4 / 2.75 / 3 / 4.6 |
| Reroll 1st → 3rd | I·8 → III·25 | 0.75 → 2.4 |
| Overdrive 1st → 3rd | I·10 → III·30 | 2 → 6 |
| Enchant 1st → 8th | II·30 → end of V | 6 → 70 |
| Health Potion | I·15 | 0.3 |
| Prestige I → V | end of I → end of V | 4.65 → 7 |

**Every price in days of each climb's gold:**
| Price | I | II | III | IV | V |
|---|---|---|---|---|---|
| Shop epic | 6.0 | 5.1 | 4.0 | 3.3 | 2.8 |
| Shop relic | 10 | 8.7 | 6.8 | 5.6 | 4.8 |
| 8th slot | 5.0 | 4.3 | 3.3 | 2.8 | 2.4 |
| 2nd Overdrive | 3.7 | 3.2 | 2.5 | 2.1 | 1.7 |
| 3rd reroll | 3.2 | 2.7 | 2.1 | 1.8 | 1.5 |
| 1st enchant | 6.6 | 5.6 | 4.4 | 3.6 | 3.1 |
| 8th enchant | 143 | 122 | 95 | 79 | 67 |
| All 8 enchants | 391 | 334 | 260 | 216 | 183 |
| That climb's prestige | 4.8 | 5.5 | 5.6 | 6.2 | 6.9 |

## The shopping list (what a planning player buys)
Drops supply the rares and one epic, so the list buys no uncommon or rare. Climb II re-buys climb I's buys on the same days, because prestige wiped them. "In order" is the day a balanced free player can afford a buy after the ones before it, counting what their talents actually took.

| Buy | List day | Price | Affordable (in order) | On its own |
|---|---|---|---|---|
| 5th slot | I·4 | 255 | I·1 | I·1 |
| 1st reroll | I·8 | 145 | I·2 | I·1 |
| 1st Overdrive | I·10 | 385 | I·5 | I·2 |
| 6th slot | I·12 | 535 | I·9 | I·4 |
| Shop epic (the 2nd epic, with a drop) | I·15 | 1,235 | I·18 | I·8 |
| 3 Health Potions | I·18 | 180 | I·18 | I·1 |
| Prestige | end of I (I·31) | 1,000 | I·28 | I·6 |
| 7th slot | II·8 | 780 | II·21 | II·4 |
| 2nd Overdrive | II·20 | 770 | II·27 | II·4 |
| 8th slot | II·25 | 1,040 | II·36 | II·5 |
| 2nd reroll | II·25 | 310 | II·38 | II·2 |
| Prestige | end of II (II·47) | 1,325 | II·47 | II·7 |

**Budget:** climb I's list costs 3,735 against 4,335 spendable after talents (600 left over). Climb II's costs 6,960 against 7,345 (385 left over). The relic is not on the list: it doesn't fit in climb II next to all the slots, upgrades and the prestige price, so it's climb III's save.

## Goals (free player, balanced talents, random buyer)
Averages per run; brackets show the share of runs that meet the goal.

| Goal | Aim | I | II | III | IV | V |
|---|---|---|---|---|---|---|
| Slots bought | all 4 by end of II | 2.5 (5%) | 3.1 (40%) | 3.9 (95%) | 3.9 (90%) | 3.9 (90%) |
| Epics worn at the end | 2 by end of I | 1.3 (35%) | 3.0 (95%) | 4.6 | 5.5 | 6.2 |
| Rares worn at the end | 3–5 by end of I | 4.6 (80%) | 3.9 | 3.3 | 2.3 | 1.4 |
| Tree bought (pace to fill by V) | full by end of V | 6% (7%) | 20% (20%) | 39% (40%) | 66% (66%) | 97% (100%) |
| Health Potions drunk / missed for gold | a few, none missed | 1.4 / 0.1 | 2.8 / 0 | 3.5 / 0 | 4.3 / 0 | 4.1 / 0 |
| Overdrive bought | 1–2 | 1.1 | 1.4 | 1.6 | 1.9 | 2.7 |
| Rerolls bought | 1–3 | 0.6 | 1.3 | 1.6 | 1.8 | 2.6 |
| Enchants bought (most in any run) | few; all 8 very late | 0.5 (1) | 0.8 (2) | 1.2 (2) | 1.4 (3) | 2.0 (3) |
| Days saving for prestige | a little longer | 2 | 2 | 2 | 1 | 4 |

**Reading it:**
- **Everything is affordable on time for a player who plans** (the list fits both climbs).
- **The random buyer reaches 2 epics in climb I only 35% of the time,** and all 4 slots in climb II 40% of the time. It spreads gold across goals instead of saving.
- **A shop epic is hard to save for in time.** In climb I it costs about 9 days of the gold left after talents, longer than the week it's on sale. A player only gets one by saving before it shows up.
- **Enchants are a late sink.** No run gets past 3 in a climb, and all 8 cost 183 days of climb V's gold.
- **The tree is 97% bought at rank V** and fills a few days after it (day 266).

## Prestige price
| Prestige price | Days saving, climbs I→V | Rank V lands |
|---|---|---|
| none | 0 / 0 / 0 / 0 / 0 | ~day 258 |
| flat 1,000 | 2 / 1 / 0 / 0 / 0 | ~day 266 |
| about 4 days of each climb's gold (860 → 1,700) | 1 / 0 / 0 / 0 / 0 | ~day 270 |
| **1,000 rising to 3,060 (adopted)** | **2 / 2 / 2 / 1 / 4** | **~day 271** |

Prestige wipes leftover gold, so a flat 1,000 mostly charges gold the player would lose anyway. From climb III they already hold more than that when prestige opens. The rising price makes every prestige a short save, and the gold wiped at prestige falls from 5–11% of a climb's gold to 0–2%. The sim's player only starts saving once prestige opens, so a player who saves ahead waits less.

## Other targets
| Target | Goal (free / heavy payer) | Free | Light | Heavy |
|---|---|---|---|---|
| First top talent node | late climb II / late climb I | day 178 (IV) | day 153 (IV) | day 101 (III) |
| Full tree | ~day 250 / ~rank IV | day 266 | day 237 | day 215 (V) |
| First relic | climb III / climb II (moved from climb II) | under half the runs by day 300 | day 157 (IV) | day 97 (III) |
| First hero skin | ~day 60 / day 1 | day 75 | day 31 | day 1 |
| First gem dungeon | ~day 120 / ~day 30 | day 137 | day 68 | day 31 |

**Gold Pouch:** the heavy payer gets 26% / 46% / 37% / 40% / 38% of its climb gold from pouches (cap 40%), so climb II is still over.

## What we've tried
| Step | What | Result |
|---|---|---|
| 1 | Stage 0 prices | Free player never filled the tree or got a relic; heavy pouch 55–65% of gold |
| 2 | Prices from the shopping list ("gold left in each gap") | Uncommon priced above the rare; re-pricing bounced |
| 3–4 | Experiments, then adopted: 20% sell, 40% talents, pouch 2 kills for 25 gems | Tree and a relic came into range |
| 5 | Rare at 1.5× the uncommon by hand | Afford days barely moved |
| 6 | Steep slot and enchant ladders | Free player never bought the 8th slot or a relic; slots went back |
| 7 | Enchants 750 ×1.6, Overdrive halved, shop 70% | Upgrades became a real sink |
| 8 | Counted drops and wear | Drops gear the player: the "late epic" was a counting gap |
| 9 | Prestige price: none / 1,000 / 4 days / 1,000→3,000 | The rising price makes each prestige a short save (above) |
| 10 | Prices from days of income, the list rebuilt around drops and the user's goals | The list fits both climbs; the sheet matches what the method gives |
| 11 | Random buyer: upgrades only within a week's income; keep saving for a rarity across the weekly turnover | Small effect, within the noise: epics and enchants a touch better, climb II slots a touch worse |

## Open questions
1. **Relic:** its target moved to climb III, because climb II's gold goes to slots, upgrades and prestige. OK? The random free buyer still rarely buys one: it only aims for the relic when it happens to hold most of the price.
2. **2 epics by the end of climb I:** affordable by day 18 with planning, but only 35% of random buyers get there. Is planning enough, or should drops give more epics in climb I (about 1.4 drop now), or the shop epic cost less?
3. **Shop uncommons and rares:** drops make them almost pointless. Fine, or should the shop below level 5 sell something else?
4. **Gold Pouch:** 46% of the heavy payer's climb II gold. Cheaper gold per gem, or a cap?
5. **First top talent node:** still climb IV (target late climb II). Cheaper top node, or a bigger talent share?
