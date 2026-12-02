# Economy rework — numbers

2026-12-02. These are the sim results for `2026-12-01-economy-rework-design.md` §9, with shop items and slots priced from the shopping list, for review before stage 1. To reproduce them, run `npm run sim -- --economy --seeds 20`, which takes about 35s. Prices come from `scripts/sim/economy/prices.ts`, and the list from `scripts/sim/economy/shoppingList.ts`. Days are median account days, written as day (climb·day in the climb). "Free" is the `decent` player with balanced talents.

## 1. The price sheet

Items and slots come from the shopping list (§2). Everything else is unchanged from stage 0.

| What | Now | Stage 0 |
|---|---|---|
| Catalog: common / uncommon / rare / epic / relic | 40 / 525 / 425 / 1,815 / 3,490 | 40 / 120 / 500 / 1,100 / 4,000 |
| Weekly shop (60%): uncommon / rare / epic / relic | 315 / 255 / 1,090 / 2,095 | 70 / 300 / 660 / 2,400 |
| Sell on swap (10%): rare / epic | 45 / 180 | 50 / 110 |
| Slots 5th / 6th / 7th / 8th | 265 / 580 / 710 / 1,085 | 100 / 300 / 550 / 850 |
| Enchant / Overdrive / Reroll ladders | unchanged | 300–2,400 / 800–3,200 / 150–600 |
| Talent rank by node height 1–6, top node | unchanged | 25–400, 1,500 |
| Health Potion | unchanged | 60 |

**The uncommon now costs more than the rare.** It's the day-2 buy, so it takes all of day 2's spendable gold (about 315). The rare on day 6 only gets what's left after the 5th slot. That can't ship as it is. I'd set the uncommon by hand under the rare (say 200 in the catalog, 120 in the shop, affordable on day 1) and let the list re-price the rest.

Gem prices are unchanged: skin 250, dungeon 170, revive 15, freezes 2 a day, Gold Pouch 15 gems for 3 boss kills of gold, Double EXP 25, restock 10.

How the prices were set: two passes of the list (`To apply:` in the report). Five prices held within 5% between passes. Three still moved:

| Buy | Pass 1 | Pass 2 |
|---|---|---|
| Rare | 255 | 275 |
| 8th slot | 1,085 | 780 |
| Relic | 2,095 | 2,220 |

The 8th slot is the sensitive one. Its price is what's left of climb II's day-25 gold after about 2,100 of re-bought climb I buys, so a 5% change in income moves it about 30%. The runs use fixed seeds, so this isn't noise, and iterating doesn't settle it: 930 applied gave 1,085, and 1,085 applied gave 780, so each pass swings wider. The price where the two agree is about 980; the sheet's 1,085 is about 10% over that. The sheet uses pass 1's derived prices, because those are the ones whose afford days were measured.

## 2. The shopping list

Time to afford is the day a balanced player (a third to talents) could have each buy and everything before it on the list. Time to purchase is the day the sim's random-order player actually buys it. There's no pass/fail limit on the gap; read it by comparing the rows.

| Buy | List | Shop price | Afford: free | Light | Heavy | Purchase (free) | Days late | × |
|---|---|---|---|---|---|---|---|---|
| First uncommon | I·2 | 315 | I·2 | I·2 | I·2 | d6 (I·6) | 4 | 3.0 |
| 5th slot | I·4 | 265 | I·4 | I·2 | I·2 | d5 (I·5) | 1 | 1.3 |
| First rare | I·6 | 255 | I·6 | I·3 | I·3 | d6 (I·6) | 0 | 1.0 |
| First epic | I·15 | 1,090 | I·16 | I·9 | I·6 | d81 (III·11) | climb later | — |
| 6th slot | I·19 | 580 | I·19 | I·14 | I·8 | d13 (I·13) | −6 | 0.7 |
| 7th slot | I·25 | 710 | I·25 | I·19 | I·9 | d39 (II·8) | climb later | — |
| 8th slot | II·25 | 1,085 | II·27 | II·18 | II·9 | d61 (II·29) | 2 | 1.1 |
| First relic | II·40 | 2,095 | II·42 | II·30 | II·13 | never | — | — |

Every free afford day is within 2 days of its list day. The light payer lands between free and heavy on every row.

**The latest buys, by comparison:**
- **The epic is the furthest out.** It's bought in climb III, though a balanced player could afford it on climb I day 16. At stage 0's 660 it came in climb II (d33).
- **The 7th slot slips into climb II.**
- **The relic is never bought by a free player.**
- The rest land within 2 days of afford. The 6th slot comes 6 days early because the list charges the 1,090 epic before it, and the random player usually hasn't bought the epic yet.

**The "First uncommon" row isn't a real measurement.** While the uncommon costs more than the rare, nobody buys one first. In all 20 free runs the first uncommon lands on the same day as the first rare, because a rare counts as "uncommon or better". That row is the rare's purchase, so leave it out of the comparison.

This is the random goal order at work: the epic is one goal among many, and it has to be in that week's stock and worth wearing. It doesn't mean the price is wrong. A player who wants it can have it on day 16.

**The heavy payer** affords each buy at about a third to half of the free day. Against "about half the free day" (±20%):
- **The epic, the 7th and 8th slots and the relic come early**, at about a third of the free day. The pouch drives this (§5).
- **The uncommon and the 5th slot read "late".** That's only because half of day 2 is day 1, which can't be beaten.

**My two picks, for you to confirm:**
- The rare is priced to day 6, the late end of 5–6.
- In climb II, the regular player re-buys climb I's six on the same climb days (prestige wipes them), then the 8th slot on climb II day 25 and the relic on climb II day 40.

## 3. The other targets

| Milestone | Target (free / payer) | Free | Light | Heavy |
|---|---|---|---|---|
| First top talent node | late climb II / late climb I | d267 (V·69) late | d154 | d69 (II·38) late |
| Tree full | ~day 250 / ~rank IV | never | d231 | d190 (V·24) late |
| First relic | climb II / late climb I | never | d98 | d63 (II·32) late |
| First hero skin | ~day 60 / day 1 | d76 (II·45) late | d30 | d1 hit |
| First gem dungeon | ~day 120 / ~day 30 | d133 hit | d68 | d30 hit |

Compared with stage 0's prices on today's stock rules (epics from level 5, the relic guarantee):
- **The free top node is 19 days later** (d248 then).
- **The skin is 7 days later**, d69 → d76. It lands with the second prestige's gems, and climb II runs a day longer.
- **The relic is earlier for payers** (light d154 → d98, heavy d90 → d63), because it's cheaper.

**Other players (free):**
- `good`: the top node is late (d239) and the relic late (d224).
- `sloppy`: never reaches a top node, a full tree or a relic. The skin lands on day 103 and the dungeon on day 255.

## 4. Unspent gold

| Climb | Held at ⅔ of the climb | Lost at prestige | Share of the climb's gold |
|---|---|---|---|
| I | 575 | 710 | 13% |
| II | 563 | 945 | 9% |
| III | 670 | 1,420 | 9% |
| IV | 1,125 | 2,067 | 8% |
| V | 1,330 | 1,804 | 7% |

Every climb still has something to save for: the free player still buys 1.6–1.8 things a week in climb V (§6). Two thirds in, they hold less than one more slot or epic in climbs I–III. In IV and V they hold about one epic's worth (1,125 and 1,330), with the upgrade ladders still to buy. They lose 7–13% of each climb's gold at prestige.

## 5. Gems

**Gold Pouch share of the climb's gold (target: at most 40% for the heavy payer, §10):**

| Climb | Light | Heavy |
|---|---|---|
| I | 15% | 55% over |
| II | 34% | 65% over |
| III | 36% | 60% over |
| IV | 31% | 65% over |
| V | 29% | 62% over |

**Days saved per 100 gems spent:**

| | Epic | 7th slot | 8th slot | Top node | Skin | Dungeon |
|---|---|---|---|---|---|---|
| Light | 9.5 | 14.9 | 2.8 | 12.2 | 14.2 | 10.4 |
| Heavy | 14.1 | 7.8 | 12.0 | 18.1 | 28.3 | 15.3 |

Gems spent include the skin and dungeon, so these are lower bounds.

**Second chances:** a free player spends 14 gems a climb on a week of freezes. The median revive is 0 in climb I and 15 in climb II, as in stage 0.

## 6. Climbs

| Climb | Days | Kills a day | Gold a kill | Kills days 1–3 | 5th slot (climb day) | Buys a week | Shop share of items |
|---|---|---|---|---|---|---|---|
| I | 31 | 0.8 | 165 | 4 | 3 | 1.6 | 100% |
| II | 45 | 0.8 | 215 | 7 | 3 | 1.7 | 100% |
| III | 56 | 0.8 | 253 | 9 | 4 | 1.6 | 100% |
| IV | 63 | 0.9 | 296 | 10 | 3 | 1.6 | 80% |
| V | 71 | 0.8 | 334 | 11 | 3 | 1.8 | 75% |

The heavy payer buys 3.2–4.7 things a week. Their shop share falls to 43% by climb V as catalog repurchases take over.

**Income curve (free, gold by climb day, death losses off):**

| Climb | d3 | d7 | d10 | d14 | d21 | d28 |
|---|---|---|---|---|---|---|
| I | 620 | 1,435 | 2,045 | 2,750 | 4,070 | 5,105 |
| II | 1,025 | 2,020 | 2,755 | 3,710 | 5,125 | 6,865 |
| III | 1,225 | 2,740 | 3,620 | 4,930 | 6,790 | 8,295 |

**Climb length by talent style (free):**

| Style | I | II | III | IV | V | Rank V |
|---|---|---|---|---|---|---|
| Eager | 31 | 47 | 54 | 63 | 71 | d268 |
| Balanced | 31 | 45 | 56 | 63 | 71 | d263 |
| Light | 29 | 46 | 61 | 69 | 72 | d272 |

The talent style barely changes how long climbs take: rank V lands within 9 days across all three.

## 7. Experiments

Each was run against the sheet above, decent player, balanced talents, 20 seeds.

**Gold Pouch: 3 vs 2 boss kills of gold.** The free player doesn't change.

| | 3 kills (now) | 2 kills | 2 kills, every other day |
|---|---|---|---|
| Heavy pouch share, climbs I–V | 55–65% | 45–55% | 48–53% |
| Heavy top node | d69 | d99 | d106 |
| Heavy relic | d63 (II·32) | d97 (III·22) | d99 (III·23) |
| Heavy afford: epic / 8th slot | I·6 / II·9 | I·8 / II·12 | I·9 / II·15 |

Two kills is still over 40%. Opening a pouch only every other day barely helps. The heavy payer's gem budget limits how many pouches they open (about 16 a month either way), not the once-a-day rule.

To reach 40%, pouch gold has to drop to about two thirds of the 2-kill amount. That's about 2 kills for 25 gems, which I haven't simmed. **Recommendation:** 2 kills, then sim the 25-gem price.

**Sell on swap: 10% vs 20%.**

| | 10% (now) | 20% |
|---|---|---|
| Free top node / tree full / relic | d267 / never / never | d250 / d285 / d240 |
| Free epic / 8th slot purchase | d81 / d61 | d77 / d68 |
| Free skin | d76 | d71 |
| List prices it would give: epic, relic (catalog) | 1,785, 3,700 | 2,190, 3,475 |
| List prices it would give: slots | 265 / 590 / 720 / 780 | 320 / 565 / 580 / 1,315 |

The extra gold brings the free relic and the full tree into the run. Re-pricing from the list would hand some of that gold back to item and slot prices. **Recommendation:** take 20%, then re-price.

**Weekly shop: 60% vs 70%.**

| | 60% (now) | 70% |
|---|---|---|
| Shop price: uncommon / rare / epic / relic | 315 / 255 / 1,090 / 2,095 | 370 / 300 / 1,270 / 2,445 |
| Free afford days | on the list | 1–3 days later; the relic past the curve |
| Free epic / 7th slot / 8th slot purchase | d81 / d39 / d61 | d74 / d29 / d53 |
| Free relic | never | d250 |
| Catalog prices it would give | 525 / 460 / 1,785 / 3,700 | 450 / 420 / 1,650 / 2,935 |

Re-priced from the list, the shop prices would land back on the same days. What 70% really changes is the catalog: about 15% cheaper next to the shop, so repurchases cost less. The random player did buy the epic and the slots sooner at 70%, but the afford days are what set prices. **Recommendation:** keep 60%.

**Balanced talent share: 33% vs 40% vs 45%.**

| | 33% (now) | 40% | 45% |
|---|---|---|---|
| Free top node | d267 (V·69) | d193 (IV·58) | d162 (IV·37) |
| Free tree full | never | d269 | d249 |
| Free relic | never | never | d272 |
| Free afford: rare / epic / 7th slot (today's prices) | I·6 / I·16 / I·25 | I·7 / I·17 / I·29 | I·8 / I·18 / — |
| List prices it would give: epic, relic (catalog) | 1,785, 3,700 | 1,600, 3,090 | 1,465, 2,910 |
| List prices it would give: slots | 265 / 590 / 720 / 780 | 235 / 500 / 630 / 805 | 220 / 460 / 575 / 700 |

At 40% the tree fills by day 269, inside its ~day 250 window, and the top node comes 74 days sooner, though still past late climb II. List buys come out about 10% cheaper to keep their days. At 45%, the 7th slot no longer fits in climb I at today's prices. **Recommendation:** 40%, then re-price.

## 8. Still open (yours to decide)

1. **The pricing method ties each price to the gap between list days, not to the item's tier.** Each buy gets whatever gold is left between the list day before it and its own. That's why the first buy (day 2, which also gets the starting gold) costs more than the rare, and why the 8th slot swings so much (§1). Either price the uncommon by hand under the rare and re-derive the rest, or change the method to keep tier order, for example by never pricing an item below the tier under it.
2. **The epic and the 7th slot come a climb late, and the free relic never comes.** The random order explains the first two, but they're the furthest from afford. A free player only gets a relic at all with 45% talents, 20% sell or a 70% shop, and then not until climb V or later.
3. **The top node is late for everyone.** Free is V·69 against late climb II; even 45% talents only gets it to IV·37.
4. **The Gold Pouch is over 40%.** §7 suggests 2 kills for 25 gems next.
5. **Combining the recommendations.** 20% sell and 40% talents should be run together and re-priced together, since both move the list prices.
6. **Free gems are still gated by price, not cut** (stage 0 §4's reasoning stands).
7. **My two list picks** (§2).

## 9. Not simmed

- The shop's lean toward unfound items.
- Class change mid-run.
- EXP Potions (Double EXP is simmed).
- Dungeons themselves.
- What enchants, Overdrive and rerolls do: they're priced only.
- Four trial sets: crits (17 gems), enchants (26), ranks (24), feats (12).
