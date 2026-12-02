# Economy rework — numbers

2026-12-02. These are the sim results for `2026-12-01-economy-rework-design.md` §9, with shop items and slots priced from the shopping list, for review before stage 1. To reproduce them, run `npm run sim -- --economy --seeds 20`, which takes about 35s. Prices come from `scripts/sim/economy/prices.ts`, and the list from `scripts/sim/economy/shoppingList.ts`. Days are median account days, written as day (climb·day in the climb). "Free" is the `decent` player with balanced talents.

## 1. The price sheet

Items and slots come from the shopping list (§2), with tier order kept, and the rare set by hand. The three adopted experiments (§7) are in: 20% sell, 40% balanced talents, and a Gold Pouch of 2 boss kills for 25 gems. Everything else is unchanged from stage 0.

| What | Now | First re-price | Stage 0 |
|---|---|---|---|
| Catalog: common / uncommon / rare / epic / relic | 40 / 385 / 575 / 1,810 / 3,125 | 40 / 525 / 425 / 1,815 / 3,490 | 40 / 120 / 500 / 1,100 / 4,000 |
| Weekly shop (60%): uncommon / rare / epic / relic | 230 / 345 / 1,085 / 1,875 | 315 / 255 / 1,090 / 2,095 | 70 / 300 / 660 / 2,400 |
| Sell on swap: share, rare / epic | 20%, 115 / 360 | 10%, 45 / 180 | 10%, 50 / 110 |
| Slots 5th / 6th / 7th / 8th | 280 / 515 / 700 / 1,005 | 265 / 580 / 710 / 1,085 | 100 / 300 / 550 / 850 |
| Balanced talents' share of gold | 40% | 33% | 33% |
| Gold Pouch | 25 gems for 2 boss kills | 15 gems for 3 | 15 gems for 3 |
| Enchant / Overdrive / Reroll ladders | unchanged | unchanged | 300–2,400 / 800–3,200 / 150–600 |
| Talent rank by node height 1–6, top node | unchanged | unchanged | 25–400, 1,500 |
| Health Potion | unchanged | unchanged | 60 |

**Tier order.** The list gives each buy the gold left between the list day before it and its own, so the day-2 uncommon came out dearer than the day-6 rare. Now, if a tier comes out cheaper than the one below it, the two swap prices. The list's tiers come in order, so the gold spent by each list day stays the same or drops, and no later buy gets later. This run's list gave the uncommon 285 and the rare 235 (shop), so they swapped.

**The rare is set by hand at 1.5× the uncommon** (shop 345, catalog 575). At the list's 285 it looked too cheap next to the uncommon for the power jump it gives. The prices after it weren't re-derived, so the buys after it come a little later: the 7th slot is now affordable on I·27 instead of I·25.

Other gem prices are unchanged: skin 250, dungeon 170, revive 15, freezes 2 a day, Double EXP 25, restock 10.

**How the prices were set.** Pass 0 ran the three experiments on the first re-price. Each pass after that applied the prices the one before it gave:

| Buy (shop price) | Pass 1 | Pass 2 | Sheet | List gives at the sheet |
|---|---|---|---|---|
| Uncommon | 235 | 230 | 230 | 235 |
| 5th slot | 285 | 270 | 280 | 265 |
| Rare | 285 | 285 | 345 (by hand) | 285 |
| Epic | 1,145 | 1,030 | 1,085 | 1,195 |
| 6th slot | 545 | 480 | 515 | 380 |
| 7th slot | 695 | 710 | 700 | 655 |
| 8th slot | 960 | 1,050 | 1,005 | 1,040 |
| Relic | 1,835 | 1,915 | 1,875 | 2,035 |

The uncommon, rare and relic settle. The epic and the 6th and 8th slots bounce: each pass lands on the other side of the one before, so iterating doesn't converge. The sheet takes the midpoint of passes 1 and 2 and checks the afford days there instead. Every free afford day lands within 2 days of its list day (§2).

## 2. The shopping list

Time to afford is the day a balanced player (40% to talents) could have each buy and everything before it on the list. Time to purchase is the day the sim's random-order player actually buys it. There's no pass/fail limit on the gap; read it by comparing the rows.

| Buy | List | Shop price | Afford: free | Light | Heavy | Purchase (free) | Days late | × |
|---|---|---|---|---|---|---|---|---|
| First uncommon | I·2 | 230 | I·2 | I·1 | I·1 | d6 (I·6) | 4 | 3.0 |
| 5th slot | I·4 | 280 | I·4 | I·3 | I·3 | d5 (I·5) | 1 | 1.3 |
| First rare | I·6 | 345 | I·7 | I·6 | I·4 | d8 (I·8) | 1 | 1.1 |
| First epic | I·15 | 1,085 | I·15 | I·16 | I·8 | d50 (II·18) | climb later | — |
| 6th slot | I·19 | 515 | I·20 | I·20 | I·10 | d12 (I·12) | −8 | 0.6 |
| 7th slot | I·25 | 700 | I·27 | I·26 | I·14 | d28 (I·28) | 1 | 1.0 |
| 8th slot | II·25 | 1,005 | II·26 | II·24 | II·13 | d62 (II·29) | 3 | 1.1 |
| First relic | II·40 | 1,875 | II·39 | II·33 | II·24 | d228 (V·43) | climb later | — |

Every free afford day is within 2 days of its list day. The light payer lands between free and heavy on every row but the epic, which they afford a day after free.

**The latest buys, by comparison:**
- **The relic is bought on day 228 (V·43)**, three climbs after afford. It was never bought on the first re-price.
- **The epic is a climb late**: bought in climb II (d50), though a balanced player could afford it on climb I day 15.
- The rest land between 8 days early and 4 days late. The 6th slot comes early because the list charges the epic before it, and the random player usually hasn't bought it yet.

**The first uncommon is now bought before the first rare** (d6 vs d8), so its row is a real measurement.

**Purchase days are sensitive.** The rare's bump alone moved the free epic purchase from d86 to d50 and the relic from d182 to d228. Read them as rough.

This is the random goal order at work: the epic is one goal among many, and it has to be in that week's stock and worth wearing. It doesn't mean the price is wrong. A player who wants it can have it on day 15.

**The heavy payer** affords each buy at about half the free day ("hit" on every row but the 5th slot). The 5th slot reads "late" only because half of day 4 is day 2, and they afford it on day 3. With the smaller pouch (§5), the epic, the slots and the relic no longer come at a third of the free day.

**My two picks, for you to confirm:**
- The rare is priced to day 6, the late end of 5–6 (its afford day is now I·7 with the hand price).
- In climb II, the regular player re-buys climb I's six on the same climb days (prestige wipes them), then the 8th slot on climb II day 25 and the relic on climb II day 40.

## 3. The other targets

| Milestone | Target (free / payer) | Free | Light | Heavy |
|---|---|---|---|---|
| First top talent node | late climb II / late climb I | d179 (IV·44) late | d141 | d98 (III·29) late |
| Tree full | ~day 250 / ~rank IV | d257 (V+·6) hit | d230 | d201 (V·23) late |
| First relic | climb II / late climb I | d228 (V·43) late | d210 | d69 (II·40) late |
| First hero skin | ~day 60 / day 1 | d70 (III·1) hit | d31 | d1 hit |
| First gem dungeon | ~day 120 / ~day 30 | d131 (IV·1) hit | d62 | d29 hit |

Compared with the first re-price:
- **The free player now gets the whole run:** top node d267 → d179, tree full never → d257, relic never → d228. 40% talents and 20% sell do most of this.
- **The skin is 6 days sooner** (d76 → d70) and the dungeon 2 days sooner.
- **The heavy payer's top node is slower** (d69 → d98) because the pouch pays less per gem. Their relic is about the same (d63 → d69).

`good` and `sloppy` weren't re-run on this sheet.

## 4. Unspent gold

| Climb | Held at ⅔ of the climb | Lost at prestige | Share of the climb's gold |
|---|---|---|---|
| I | 360 | 655 | 11% |
| II | 645 | 1,029 | 10% |
| III | 673 | 1,590 | 9% |
| IV | 1,164 | 1,857 | 8% |
| V | 1,375 | 1,906 | 7% |

Every climb still has something to save for: the free player still buys 1.5–1.8 things a week in every climb (§6). Two thirds in, they hold about one slot's worth in climbs I–III and about one epic's in IV and V, with the upgrade ladders still to buy. They lose 7–11% of each climb's gold at prestige.

## 5. Gems

**Gold Pouch share of the climb's gold (target: at most 40% for the heavy payer, §10):**

| Climb | Light | Heavy |
|---|---|---|
| I | 5% | 28% |
| II | 15% | 48% over |
| III | 17% | 33% |
| IV | 15% | 41% over |
| V | 13% | 39% |

At 2 kills for 25 gems the heavy payer is at or under 40% in climbs I, III and V, 48% in II and 41% in IV. It was 55–65% on the old 15-gem, 3-kill pouch.

**Days saved per 100 gems spent:**

| | Epic | 7th slot | 8th slot | Top node | Skin | Dungeon |
|---|---|---|---|---|---|---|
| Light | −1.8 | −4.0 | 0.2 | 4.5 | 11.5 | 11.1 |
| Heavy | 1.5 | 1.4 | 1.7 | 5.6 | 25.1 | 14.9 |

Gems spent include the skin and dungeon, so these are lower bounds. **The light payer buys the epic and the 6th and 7th slots later than free** (d61 vs d50, d20 vs d12, d44 vs d28). I haven't looked into why.

**Second chances:** a free player spends 14 gems a climb on a week of freezes. The median revive is 0 in climb I and 15 in climb II, as in stage 0.

## 6. Climbs

| Climb | Days | Kills a day | Gold a kill | Kills days 1–3 | 5th slot (climb day) | Buys a week | Shop share of items |
|---|---|---|---|---|---|---|---|
| I | 31 | 0.8 | 165 | 4 | 5 | 1.8 | 100% |
| II | 44 | 0.8 | 215 | 8 | 3 | 1.7 | 100% |
| III | 55 | 0.8 | 252 | 9 | 7 | 1.5 | 100% |
| IV | 64 | 0.8 | 295 | 10 | 4 | 1.6 | 100% |
| V | 67 | 0.9 | 330 | 11 | 2 | 1.7 | 75% |

The "5th slot" column counts only runs that bought it in that climb, so it can differ from §2's purchase day. The heavy payer buys 2.2–3.1 things a week. Their shop share falls to 57% by climb V as catalog repurchases take over.

**Income curve (free, gold by climb day, death losses off):**

| Climb | d3 | d7 | d10 | d14 | d21 | d28 |
|---|---|---|---|---|---|---|
| I | 625 | 1,575 | 2,255 | 3,070 | 4,305 | 5,610 |
| II | 1,115 | 2,345 | 3,110 | 4,195 | 5,860 | 7,510 |
| III | 1,275 | 2,705 | 3,745 | 4,880 | 6,710 | 8,545 |

**Climb length by talent style (free):**

| Style | I | II | III | IV | V | Rank V |
|---|---|---|---|---|---|---|
| Eager | 31 | 46 | 53 | 64 | 69 | d260 |
| Balanced | 31 | 44 | 55 | 64 | 67 | d260 |
| Light | 29 | 46 | 58 | 66 | 73 | d267 |

The talent style barely changes how long climbs take: rank V lands within 7 days across all three.

## 7. Experiments

Each was run against the first re-price (§1, middle column), decent player, balanced talents, 20 seeds. "(now)" below means that sheet. **Adopted:** 2 kills for 25 gems, 20% sell and 40% talents, run together and re-priced together (§1–§6); the shop stays at 60%.

**Gold Pouch: 3 vs 2 boss kills of gold.** The free player doesn't change.

| | 3 kills (now) | 2 kills | 2 kills, every other day |
|---|---|---|---|
| Heavy pouch share, climbs I–V | 55–65% | 45–55% | 48–53% |
| Heavy top node | d69 | d99 | d106 |
| Heavy relic | d63 (II·32) | d97 (III·22) | d99 (III·23) |
| Heavy afford: epic / 8th slot | I·6 / II·9 | I·8 / II·12 | I·9 / II·15 |

Two kills is still over 40%. Opening a pouch only every other day barely helps. The heavy payer's gem budget limits how many pouches they open (about 16 a month either way), not the once-a-day rule.

To reach 40%, pouch gold has to drop to about two thirds of the 2-kill amount. That's about 2 kills for 25 gems. **Adopted:** with it the heavy share is 30–47%, over only in climb II (§5).

**Sell on swap: 10% vs 20%.**

| | 10% (now) | 20% |
|---|---|---|
| Free top node / tree full / relic | d267 / never / never | d250 / d285 / d240 |
| Free epic / 8th slot purchase | d81 / d61 | d77 / d68 |
| Free skin | d76 | d71 |
| List prices it would give: epic, relic (catalog) | 1,785, 3,700 | 2,190, 3,475 |
| List prices it would give: slots | 265 / 590 / 720 / 780 | 320 / 565 / 580 / 1,315 |

The extra gold brings the free relic and the full tree into the run. Re-pricing from the list would hand some of that gold back to item and slot prices. **Adopted.**

**Weekly shop: 60% vs 70%.**

| | 60% (now) | 70% |
|---|---|---|
| Shop price: uncommon / rare / epic / relic | 315 / 255 / 1,090 / 2,095 | 370 / 300 / 1,270 / 2,445 |
| Free afford days | on the list | 1–3 days later; the relic past the curve |
| Free epic / 7th slot / 8th slot purchase | d81 / d39 / d61 | d74 / d29 / d53 |
| Free relic | never | d250 |
| Catalog prices it would give | 525 / 460 / 1,785 / 3,700 | 450 / 420 / 1,650 / 2,935 |

Re-priced from the list, the shop prices would land back on the same days. What 70% really changes is the catalog: about 15% cheaper next to the shop, so repurchases cost less. The random player did buy the epic and the slots sooner at 70%, but the afford days are what set prices. **Kept at 60%.**

**Balanced talent share: 33% vs 40% vs 45%.**

| | 33% (now) | 40% | 45% |
|---|---|---|---|
| Free top node | d267 (V·69) | d193 (IV·58) | d162 (IV·37) |
| Free tree full | never | d269 | d249 |
| Free relic | never | never | d272 |
| Free afford: rare / epic / 7th slot (today's prices) | I·6 / I·16 / I·25 | I·7 / I·17 / I·29 | I·8 / I·18 / — |
| List prices it would give: epic, relic (catalog) | 1,785, 3,700 | 1,600, 3,090 | 1,465, 2,910 |
| List prices it would give: slots | 265 / 590 / 720 / 780 | 235 / 500 / 630 / 805 | 220 / 460 / 575 / 700 |

At 40% the tree fills by day 269, inside its ~day 250 window, and the top node comes 74 days sooner, though still past late climb II. List buys come out about 10% cheaper to keep their days. At 45%, the 7th slot no longer fits in climb I at today's prices. **Adopted.**

## 8. Still open (yours to decide)

1. **Three prices bounce between passes.** The epic and the 6th and 8th slots land on the other side of the last pass each time, so the sheet uses the midpoint of two passes (§1). Afford days hold within 2 days there. The list still gives each buy the gold left in its gap, so the slots stay the most sensitive: at the sheet, the list gives the 6th slot 380 against 515. The rare is set by hand; a re-price from the list would put it back at 285.
2. **The epic comes a climb late and the relic three.** The free epic is bought in II·18 against afford I·15, and the relic in V·43 against climb II. The random order explains much of it, and these purchase days swing a lot with small price changes (§2).
3. **The top node is late for everyone.** Free is IV·44 against late climb II; heavy is III·29 against late climb I. The heavy relic and full tree are late too.
4. **The Gold Pouch is 48% in climb II and 41% in IV** for the heavy payer, 28–39% elsewhere.
5. **The light payer buys the epic and the 6th and 7th slots later than free** (§5). Not looked into.
6. **Free gems are still gated by price, not cut** (stage 0 §4's reasoning stands).
7. **My two list picks** (§2).

## 9. Not simmed

- The shop's lean toward unfound items.
- Class change mid-run.
- EXP Potions (Double EXP is simmed).
- Dungeons themselves.
- What enchants, Overdrive and rerolls do: they're priced only.
- Four trial sets: crits (17 gems), enchants (26), ranks (24), feats (12).
