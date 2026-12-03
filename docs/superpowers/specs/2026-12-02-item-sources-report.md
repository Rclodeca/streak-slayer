# StreakSlayer: where gear comes from (drops, weekly shop, catalog)

2026-12-02. A follow-up to the gold economy report (`2026-12-02-economy-report.md`), which ChatGPT reviewed twice. This one covers only where the player's items come from. The designer wants **the weekly shop to matter more and boss drops a bit less**, without breaking the other goals, and is stuck on how. The questions for the reviewer are at the end.

The price sheet is `scripts/sim/economy/prices.ts`. Reproduce: `npm run sim -- --economy --seeds 50 --days 1000 --players decent --talents balanced` (about 5 minutes); for the one-drop test add `--set ITEM_DROP_MAX_COUNT=1 --only`.

## The game, as far as items go
- A habit-tracker RPG. Completing habits damages a boss, and each kill pays gold and drops items.
- **Gear:** 4 slots to start, and up to 4 more bought with gold (255, 535, 780, 1,040). There's no inventory: an item that isn't worn is gone. A worn item replaced by a better one sells for 30% of its price.
- **Classes:** warrior, cleric and ranger. A hero's skills (habits) lean toward the class's damage type, so its best items are the ones for that type.
- **Climbs:** a run is a climb that ends in prestige (ranks I to V). Prestige wipes level, gold, items, slots and upgrades; talents are kept. After rank V the hero stays at V for good ("V+" below).
- **Items:** 94 in all: 16 common, 17 uncommon, 28 rare, 16 epic, 17 relic. Relics never drop.

## The three places items come from
**Boss drops**
- 1–3 items a kill: at level 1, 50% one, 40% two, 10% three; from level 14, 20% / 70% / 10%. About 1.8 a kill.
- Never an item the hero is holding. Never a relic.
- Rarity by level (percent of drops):

| Level | Common | Uncommon | Rare | Epic |
|---|---|---|---|---|
| 1 | 75 | 23 | 2 | 0 |
| 5 | 55 | 35.5 | 9 | 0.5 |
| 14 | 30 | 43 | 25 | 2 |
| 29 | 10 | 44 | 39 | 7 |
| 44+ | 0 | 40 | 49 | 11 |

**Weekly shop**
- 10 items, a new set each week. Prices: uncommon 235, rare 375, epic 1,235, relic 2,110.
- What it stocks depends on the hero's level when the week starts. Level resets at prestige, so every climb starts at the first step.

| Level | Stock |
|---|---|
| 1–9 | 1 rare, 3 uncommons, the rest commons |
| 10–39 | 2 epics, 3 rares, the rest uncommons |
| 40+ | 1–3 epics, 1–2 uncommons, the rest rares; a relic in a third of weeks, guaranteed after 2 weeks without one |

- **It only stocks items the account has never owned.** Its job is discovery. When a rarity runs out of unfound items, other rarities fill in.
- Gems can reroll the week's stock (a small daily cap).

**Catalog**
- Every item the account has ever owned (dropped or bought), kept through prestige.
- Costs 40% of the shop price: uncommon 95, rare 150, epic 495, relic 845. The designer chose this so that buying an item back after a prestige never costs more than the first time.

## The sim
- **Player:** a "decent" player (about 0.8 kills a day), 50 seeded runs of 1,000 days. Rank V lands around day 270.
- **Payers:** free buys no gems; light buys 125 gems every 30 days; heavy buys 500.
- **Talents:** "balanced" gets 40% of the climb's gold.
- **Buyer:** each next goal is a slot, an item or an upgrade, equally likely.
  - For an item it aims for the best rarity it can afford within about 3 days' income.
  - It only buys items it would wear, and buys from the catalog when the catalog has the item, since that's always cheaper.
  - A goal in the weekly shop lapses if the item leaves at the weekly turnover.
- **Gear picker:** wears the items that add the most damage for the hero's skill types, plus 1–3 tank or support items. Rarity only breaks ties.

| Climb | Days | Gold earned (free) | Gold a day |
|---|---|---|---|
| I | 31 | 6,585 | 212 |
| II | 46 | 12,050 | 260 |
| III | 57 | 17,630 | 309 |
| IV | 66 | 23,905 | 370 |
| V | 72 | 29,980 | 428 |

## Where the gear comes from today
Share of the gear worn at each climb's end, as drops / weekly shop / catalog (percent):

| End of climb | Free | Light | Heavy |
|---|---|---|---|
| I | 88 / 11 / 1 | 86 / 12 / 2 | 83 / 16 / 1 |
| II | 77 / 8 / 15 | 72 / 10 / 18 | 60 / 21 / 19 |
| III | 62 / 9 / 30 | 53 / 12 / 34 | 42 / 21 / 37 |
| IV | 56 / 10 / 34 | 43 / 14 / 42 | 29 / 22 / 49 |
| V | 56 / 8 / 36 | 43 / 13 / 44 | 35 / 12 / 53 |

- A free player ends climb V wearing 8 items: about 6.5 epics and 1.2 rares. About 4–5 of the 8 dropped, 3 came from the catalog and 1 from the weekly shop.
- After rank V, gear is mostly relics, which only the weekly shop sells, so drops fall to about 14%.

## Why the weekly shop stays small (our reading)
1. **Drops come fast.**
   - Climb I drops about 44 items in 24 kills.
   - The first epic is worn around day 23, and 96% of first epics come from a drop.
2. **The account finds most items early, and the shop only sells unfound ones.**
   - Items found (catalog size) at each climb's end: 34, 56, 68, 74, 76 of 94. Almost no relics are among them yet.
   - By the end of climb III, only about 9 non-relics are still unfound; by the end of IV, about 3.
   - From climb IV on, the weekly stock can only show those few items and the occasional relic. It runs out of things to sell.
3. **The catalog wins every rebuy.**
   - After a prestige the hero starts with nothing.
   - Every item found before costs 40% in the catalog, against full price for an unfound one in the shop.
4. **Items get a small slice of gold.** The weekly shop and catalog together take 11–17% of a free player's spending each climb. Talents take about 35%. Upgrades, mostly enchants, grow to about a third by climb V.
5. **The stock is random within its rarities.** Many items don't fit the hero's class, so the buyer skips them. The sim doesn't measure how often.

## What we've tried
| Test | Result |
|---|---|
| Catalog at 40% vs 60% of the shop price (vs 143% before) | No measurable change in goals, climb lengths or first-relic days. At either price the catalog takes over rebuys from the shop. |
| Weekly stock of 7 vs 10 items | No difference. |
| Stock shows only unfound items vs any item not held | Unfound-only finds every non-relic 20–45 days sooner (about day 280–330). Nothing else moves. |
| One drop per boss (`ITEM_DROP_MAX_COUNT=1`) | See below. |

**One drop per boss**, free player, drops / weekly shop / catalog at each climb's end:

| End of climb | Today | One drop |
|---|---|---|
| I | 88 / 11 / 1 | 83 / 16 / 1 |
| II | 77 / 8 / 15 | 72 / 6 / 22 |
| III | 62 / 9 / 30 | 62 / 9 / 29 |
| IV | 56 / 10 / 34 | 51 / 12 / 37 |
| V | 56 / 8 / 36 | 46 / 11 / 42 |

- About 45% fewer items drop (climb I: 44 → 24).
- The weekly shop gains only 3–5 points; most of the gap goes to the catalog. A heavy payer at climb V goes from 35 / 12 / 53 to 24 / 17 / 59.
- Climbs take 1–3 days longer.
- Every non-relic is found around day 400 instead of 280, and by day 1,000 only 78% of runs have found them all.

## The designer's goals, today and with one drop
| Goal | Aim | Today | One drop |
|---|---|---|---|
| 2+ epics worn at the end of climb I | most runs | 22% of runs | 16% |
| 3–5 rares worn at the end of climb I | most runs | 56% | 66% |
| All 4 slots bought by the end of climb II | most runs | 62% | 64% |
| Talent tree full by the end of climb V | yes | 100% | 100% |
| First relic bought | free climb III, payers climb II | free day 320 (after V), light 266 (after V), heavy 160 (IV) | free 350, light 301, heavy 182 |
| Weekly shop matters more, drops a bit less | no number yet | see above | see above |

Other goals, much the same in both runs:
- **A few Health Potions a run:** 1.3–4 a climb, almost none missed.
- **1–2 Overdrives a run:** 0.8–3.5 a climb, over the aim from climb IV.
- **Enchants pricey (all 8 very hard and late) and 1–3 rerolls a run:** not measured here; see the economy report.

## Why we're stuck
- **Fairness against the weekly shop.** A cheap catalog keeps prestige fair, but it's the cheapest source for everything already found, so the weekly shop only ever sells first copies.
- **Discovery against a small item pool.** With 77 non-relics and about 1.8 drops a kill, the account has found almost everything by climb III. After that a discovery shop has little left to show.
- **Fewer drops mostly feed the catalog.** They also hurt the early-epic goal, which is already short.
- **Gold is spoken for.** Talents and enchants take most of it, so items compete for a small share.

## Ideas not yet tested
1. **Class-suited stock:** about half the week's items fit the hero's class.
2. **More epics in the mid stock:** 3 a week from level 10, instead of 2.
3. **Fewer epic drops:** 11% → 7% at high levels, 7% → 4% at mid levels. Epics would then come more from the shop.
4. **A catalog price that rises with each prestige rank:** cheap rebuys early, more reason to find new items later.
5. **Only bought items enter the catalog:** drops are still worn, but buying one back later requires having bought it once. The shop becomes how items get into the catalog.
6. **A role for the shop once most items are found:** for example a weekly item at a deal, or something only the shop sells besides relics.

## Questions for the reviewer
1. Can the weekly shop matter more while the catalog stays cheap and the shop only stocks unfound items, or does one of those have to give?
2. For a game like this, what share of worn gear should each source have at the end of each climb?
3. Which lever would you pull first, and why? Is one of the ideas above a trap?
4. Once most items are found (climb III on), what should the weekly shop be for?
5. Are we measuring the right thing? We use the share of gear worn at a climb's end; it could be the share of items acquired, or the gold spent on each source.
6. Does anything in the sim's buyer bias these results? It picks goals at random, only buys what it would wear, and buys an item from the cheaper place.

**Caveats:** 50 runs give about ±5–10 points of noise on a share. The buyer is random, not a planner. The picker is close to "always the rarer item", but a well-fitting rare can beat an off-class epic.
