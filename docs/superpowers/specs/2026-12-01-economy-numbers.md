# Economy rework — stage 0 numbers

2026-12-01. These are the sim results for `2026-12-01-economy-rework-design.md` §9, for review before stage 1. To reproduce them, run `npm run sim -- --economy --seeds 20`, which takes about 30s. Prices come from `scripts/sim/economy/prices.ts`. Days are median account days, written as day (climb·day in the climb). "Free" is the `decent` player with balanced talents.

## 1. The price sheet (proposed)

| What | Gold |
|---|---|
| Catalog price: common / uncommon / rare / epic / relic | 40 / 120 / 500 / 1,100 / 4,000 |
| Weekly shop (60%): rare / epic / relic | 300 / 660 / 2,400 |
| Sell on swap (10%): rare / epic | 50 / 110 |
| Slots 5th / 6th / 7th / 8th | 100 / 300 / 550 / 850 |
| Enchant ladder | 300, 600, 1,200, 2,400 |
| Overdrive ladder | 800, 1,600, 3,200 |
| Reroll ladder | 150, 300, 600 |
| Talent rank by node height 1–6 | 25, 50, 100, 175, 275, 400 |
| Top node (★) | 1,500 |
| Health Potion | 60 |

The full tree costs about 32,000 gold.

| What | Gems |
|---|---|
| Hero skin | 250 (now 120) |
| Gem dungeon | 170 |
| Revive / a week of freezes | 15 / 14 |
| Gold Pouch | 15 gems for 3 boss kills of gold, once a day |
| Double EXP / restock | 25 / 10 |

Free gem sources are unchanged (§4 explains why).

## 2. Targets vs the sim

| Milestone | Target (free / payer) | Free | Light | Heavy |
|---|---|---|---|---|
| First rare from the shop | day 2–3 / day 1 | d4 late | d2 | d3 late |
| First epic from the shop | ~day 10 / ~day 5 | d28 late | d4 | d4 hit |
| 6th slot | day 7 / half | d12 late | d5 | d5 hit |
| 8th slot | ~day 25 / half | d52 (II·23) late | d48 | d9 early |
| First top talent node | late climb II / late climb I | d255 (V·57) late | d150 | d72 (II·44) late |
| Tree full | ~day 250 / ~rank IV | never | d231 | d190 (V·20) late |
| First relic | climb II / late climb I | d265 (V+) late | d104 | d16 (I·16) early |
| First hero skin | ~day 60 / day 1 | d70 hit | d30 | d1 hit |
| First gem dungeon | ~day 120 / ~day 30 | d127 hit | d61 | d27 hit |

The light payer lands between the free player and the heavy payer on every row except the first rare, where it's a day ahead of the heavy payer (d2 vs d3).

**Other players (free):**
- `good`: misses the same item, slot, talent and relic rows: rare d4, epic d25, 6th slot d13, 8th slot d52, top node d234, relic d235.
- `sloppy`: the skin lands on day 103 and the dungeon on day 245. It never reaches a top node, a full tree or a relic.

## 3. What's off, and why

**1. The free player's item and slot days run late, and lower prices won't fix it.**

The sim player has no buying order (your call). It saves for one random goal at a time: a slot, an item, or an upgrade. So the median player reaches any one buy later than a player who saves for it alone.

The "fits" column shows the gold a free player has left for that buy on the target day, after everything else they bought. The prices are already at or under it:

| Milestone | Gold in hand for it | Price |
|---|---|---|
| Rare by day 3 | 405 | 300 |
| Epic by day 10 | 725 | 660 |
| Slots 5–6 by day 7 | 440 | 400 |

So a player who wants the rare can have it on day 2–3. The typical mixed player gets it on day 4.

Slots 5–8 are the exception: by day 25 a free player has about 1,305 gold for them, against 1,800. Cutting them to about 1,300 would bring the free 8th slot closer, but the heavy payer already has it on day 9 (early).

**Answered (2026-12-01):** prices are set from time to afford along a regular player's shopping list, and the random-order sim's time to purchase is the check. See the design doc §9. The prices in §1 are from before that decision and will be re-set.

**2. Talents depend almost entirely on the talent style.**

| Milestone (free) | Eager | Balanced | Light |
|---|---|---|---|
| First top node | d124 | d255 | never |
| Tree full | d209 | never | never |
| 8th slot | d98 | d52 | d31 |

Eager fills the tree near the target, but its 8th slot slips to day 98.

Balanced is a third of each climb's gold. This changes what I told you in the plan. A talent rank as one random goal among the others never reached a top node, because a single rank goal gets almost no gold. And spending every point per goal made balanced the same as eager.

Two things hold the top node back:
- the sim spreads points into the cheap offshoots before finishing a shoot's main nodes
- a third of the gold isn't enough

Cheaper bands would speed up all three styles alike.

**3. The relic is late for free players and early for the heavy payer.**

A free player only saves for the relic when nothing cheaper is in reach. The heavy payer buys it on day 16 with Gold Pouch gold.

## 4. Gems

**Skin and dungeon:** I hit their targets by raising prices (skin 250, dungeon 170) instead of cutting free gems as §10 says.

A cut can't hit both columns. With free gems halved and the skin at 120, the dungeon would have to cost about 85 gems, and the heavy payer would buy both on day 1 (target ~day 30). Most free gems come early (trials, then 80 at each prestige), so the gem price sets the timing.

**Second chances:** a free player spends 14 gems a climb on a week of freezes. The median revive is 0 in climb I (most players don't die) and 15 in climb II, so about 29 gems once deaths start, as intended.

**Perfect week:** it almost never paid out for `decent` in the sim (median 0), because a week with every habit done is rare at its done rates.

**Gold Pouch:** it's strong. The heavy payer's pouches earn more gold than everything else combined:

| Heavy payer | Pouch gold | Other gold |
|---|---|---|
| Climb I | 7,500 | about 5,800 |
| Climb II | 18,000 | about 10,300 |

That's why the heavy payer is early on the 8th slot and the relic. Cutting it to 2 boss kills of gold would bring those rows back toward target.

**Days saved per 100 gems spent (heavy payer vs free, decent player):**

| Shortcut | Epic | 8th slot | Top node | Relic |
|---|---|---|---|---|
| Gold Pouch | 7.7 | 11.2 | 16.1 | 49.4 |
| Double EXP | 0.8 | ~0 | 4.6 | 6.4 |
| Restock | 0 | ~0 | ~0 | 2.9 |

Gems spent include the skin and dungeon, so these are lower bounds.

Restock does almost nothing, because the stock floor (§5) always holds something worth buying. Restocking only helps a player hunting one specific item, which the sim doesn't model.

## 5. Proposals that change the design (yours to approve)

1. **Weekly stock by level (the user's sketch, now the sim's default; §2–§4 above were run on the earlier floor of 1 rare, 1 epic and 1 relic):** 10 items. Through level 10: at least 3 rares, no epics or relics. From level 11: at least 3 rares and 2 epics, and a relic in about a third of stocks. Today's odds stock a rare in only 7–14% of slots and an epic in 1–2% early. Results (decent, balanced, 20 seeds):

   | Milestone | Free | Heavy |
   |---|---|---|
   | First rare | d6 | d3 |
   | First epic | d37 (II·8) | d16 |
   | First relic | never (most runs) | d76 (II·43) |
   | 8th slot | d58 | d13 |

   The first epic slips from d28 to d37. A free player reaches level 11 on about day 9, after the week-2 stock is drawn (day 8), so the first stock with epics is week 3 (day 15). Each climb starts again at level 1 with no epics until about day 9. Guaranteeing 1 epic instead of 2 changes little (free d38).

   **Income per climb (decent, free):**

   | Climb | Days | Gold earned | Gold a day | Free gems |
   |---|---|---|---|---|
   | I | 31 | 5,875 | 198 | 162 |
   | II | 44 | 10,535 | 232 | 153 |
   | III | 57 | 15,235 | 293 | 130 |
   | IV | 67 | 21,320 | 330 | 111 |
   | V | 67 | 27,970 | 406 | 87 |
2. **Gem gates by price, not a free-gem cut:** see §4.
3. **Balanced talents = a third of the gold:** see §3.2.

## 6. Ledger per climb (median per run)

Each row is the median of that row alone. Combined rows add up medians, so columns don't balance exactly.

| | Free I | Free II | Heavy I | Heavy II |
|---|---|---|---|---|
| Gold: kills | 3,960 | 7,190 | 3,960 | 7,310 |
| Gold: purse | 1,170 | 2,470 | 1,030 | 2,140 |
| Gold: trials + start + sell | 715 | 670 | 795 | 845 |
| Gold: Gold Pouch | — | — | 7,500 | 18,000 |
| Spent: shop + catalog | 960 | 1,820 | 3,430 | 7,660 |
| Spent: slots | 950 | 1,800 | 1,800 | 1,800 |
| Spent: talents | 1,725 | 3,175 | 2,450 | 8,850 |
| Spent: upgrades | 1,650 | 2,400 | 4,500 | 7,700 |
| Lost to deaths | 0 | 0 | 0 | 0 |
| Lost at prestige | 600 | 1,120 | 1,145 | 2,050 |
| Gems in (levels, trials, start, prestige) | 155 | 160 | 162 | 160 |
| Gems bought | — | — | 500 | 1,000 |

## 7. Not simmed

- Four trial sets: crits (17 gems), enchants (26), ranks (24), feats (12).
- What enchants, Overdrive and rerolls do: they're priced only.
- Dungeons themselves.
- The shop's lean toward unfound items.
- EXP Potions (Double EXP is simmed).
