# StreakSlayer: gold economy rework, current numbers and what we've tried

2026-12-02. A self-contained summary for outside review (written to share with ChatGPT). The current sheet is `scripts/sim/economy/prices.ts`. At the time of writing, step 7's 70% shop, ×1.6 enchants and halved Overdrive were in the working tree, not committed. Full detail of steps 1–5 is in `2026-12-01-economy-numbers.md`; its §1–§6 tables are from step 5 (60% shop, old upgrade ladders), not the sheet below. Reproduce: `npm run sim -- --economy --seeds 20` (about 35s).

## The game
StreakSlayer is a habit-tracker RPG. Completing habits damages a boss, and each kill pays gold. The money basics:
- **Boss gold:** a kill pays `40 + 10 × boss number`, so boss #10 pays 140 and boss #30 pays 340.
- **Daily purse:** pays a fifth of one boss kill's gold once a day.
- **Climbs:** a run is a "climb". At the end of each climb you prestige (ranks I to V). Prestige resets the boss count to #1 and wipes your level, gold, items and extra slots.
- **Talents:** a talent tree you rebuild each climb, bought with gold.
- **Gems:** gems are the premium currency. They come free from levels, trials and prestige (80 per prestige), and can also be bought (one-time packs, no ads).
- **The rework:** every gold price is now a fixed number. They used to scale with the boss.

## The sim
- **Runs:** 20 seeded runs of a "decent" player, about 0.8 boss kills a day, from first launch through rank V.
- **How it shops:** each next goal is picked at random, with a slot, an item and an upgrade equally likely. For items it aims for the best one within about 3 days' income.
- **Talents:** the "balanced" style spends 40% of the climb's gold on talents.
- **Payer types:**
  - Free: buys no gems.
  - Light: buys 125 gems every 30 days.
  - Heavy: buys 500 gems every 30 days.

**Free player income per climb:**

| Climb | Days | Gold earned | Gold a day |
|---|---|---|---|
| I | 29 | 6,390 | 216 |
| II | 44 | 11,260 | 255 |
| III | 53 | 16,910 | 325 |
| IV | 60 | 22,150 | 355 |
| V | 72 | 28,835 | 417 |

## Current prices

| Item rarity | Catalog (buy again any time) | Weekly shop (70%) | Sell when replaced (20%) |
|---|---|---|---|
| Common | 40 | 30 | 10 |
| Uncommon | 385 | 270 | 75 |
| Rare | 575 | 405 | 115 |
| Epic | 1,810 | 1,265 | 360 |
| Relic | 3,125 | 2,190 | 625 |

**The weekly shop** holds 10 items:
- **Below level 5:** rare is the top rarity, with at least 3 rares.
- **From level 5:** at least 3 rares and 2 epics, and a ⅓ chance of a relic.
- **Relic guarantee:** after 2 weeks without a relic, the next week has one.

| Other gold prices | Price |
|---|---|
| Slots 5th / 6th / 7th / 8th | 280 / 515 / 700 / 1,005 |
| Enchant 1st to 8th (×1.6) | 750 / 1,200 / 1,920 / 3,070 / 4,915 / 7,865 / 12,585 / 20,135 |
| Overdrive | 400 / 800 / 1,600, then 1,600 each |
| Reroll | 150 / 300 / 600, then 600 each |
| Talent rank by node height 1 to 6 | 25 / 50 / 100 / 175 / 275 / 400 |
| Top talent node | 1,500 |
| Health Potion | 60 |

| Gem prices | Gems |
|---|---|
| Gold Pouch: 2 boss kills of gold, at most once a day | 25 |
| Double EXP / Restock / Revive | 25 / 10 / 15 |
| Freeze | 2 a day |
| Hero skin | 250 |
| Gem dungeon | 170 |

## How prices were set: the shopping list
A "regular player" list sets the yardstick for when each buy should be affordable:
- **Climb I:** uncommon on day 2, 5th slot day 4, rare day 6, epic day 15, 6th slot day 19, 7th slot day 25.
- **Climb II:** the same six again (prestige wiped them), then the 8th slot on day 25 and the relic on day 40.

Each buy was priced at the gold a balanced free player has left on that day, after the buys before it. After that, some prices were set by hand (see "What we've tried").

## Results on the current prices (free player)

| Buy | List day | Affordable on | Actually bought |
|---|---|---|---|
| Uncommon | I·2 | I·2 | day 5 |
| 5th slot | I·4 | I·4 | day 5 |
| Rare | I·6 | I·8 | day 8 |
| Epic | I·15 | I·18 | day 97 (climb III) |
| 6th slot | I·19 | I·22 | day 13 |
| 7th slot | I·25 | not in climb I | day 22 |
| 8th slot | II·25 | II·28 | day 55 |
| Relic | II·40 | not in climb II | day 241 (climb V) |

"Actually bought" is when the sim's random-order shopper bought it. The epic and relic come late because that player spreads gold across slots, upgrades and talents instead of saving for one big item, and prestige wipes leftover gold.

**Where climb I's gold goes (free player):**

| Spent on | Gold |
|---|---|
| Talents | 2,125 |
| Slots | 1,495 |
| Upgrades | 1,350 |
| One rare | 405 |
| Lost at prestige | 667 |

| Target | Goal (free / payer) | Free | Light payer | Heavy payer |
|---|---|---|---|---|
| First top talent node | late climb II / late climb I | day 163 (IV) | day 153 | day 99 (III) |
| Full talent tree | ~day 250 / ~rank IV | day 256 | day 236 | day 212 (V) |
| First relic | climb II / late climb I | day 241 (V) | day 216 | day 125 (III) |
| First hero skin | ~day 60 / day 1 | day 71 | day 31 | day 1 |
| First gem dungeon | ~day 120 / ~day 30 | day 126 | day 64 | day 29 |

**Other results:**
- **Unspent gold:** the free player loses 5–11% of each climb's gold at prestige.
- **Gold Pouch:** the target is at most 40% of the heavy payer's climb gold. It's 27% / 47% / 35% / 40% / 40% across climbs I to V, so only climb II is over.
- **Heavy payer:** affords things at about half the free player's day. It gets the epic on day 40 and the relic on day 125.

## What we've tried

| Step | What | Result |
|---|---|---|
| 1 | **Stage 0 prices.** Catalog uncommon 120 / rare 500 / epic 1,100 / relic 4,000; slots 100 / 300 / 550 / 850; 60% shop; 10% sell; 33% talents; pouch 15 gems for 3 kills | Free player never filled the tree or got a relic. Heavy pouch was 55–65% of climb gold |
| 2 | **Prices from the shopping list** | The uncommon came out dearer than the rare (each price takes the gold in its gap on the list). Re-pricing passes bounce instead of settling, especially the 8th slot |
| 3 | **Experiments,** one at a time: pouch at 2 kills, and once every other day; sell 10% vs 20%; shop 60% vs 70%; talents 33% / 40% / 45% | 20% sell and 40% talents brought the free relic and full tree into range. Every-other-day pouch barely helped |
| 4 | **Adopted:** 20% sell, 40% talents, pouch 2 kills for 25 gems. Added a rule: if a higher rarity prices below a lower one, they swap. Used the midpoint of two re-price passes | Free player got the tree (~day 265) and a relic (~day 180–230). Pouch mostly under 40% |
| 5 | **Rare set by hand** at 1.5× the uncommon, because it looked too cheap next to it for its power jump | Afford days barely moved; purchase days swung a lot |
| 6 | **Steep ladders:** slots 500 / 1,250 / 3,100 / 7,800, and enchants from 1,200 rising ×1.5 | Free player never bought the 8th slot or a relic, and bought less each week. Slots went back to 280–1,005 |
| 7 | **Current:** enchants from 750 rising ×1.6, so all 8 are reachable by late climbs; Overdrive halved; shop raised to 70% | Upgrades became a real gold sink (free player: 1,350 in climb I, 3,000 in climb II). The list's buys no longer fit within climb I |

## Open questions
1. Should the target be what a gear-focused player can afford (epic about day 18) or what a random buyer actually buys (epic about day 97)?
2. Is a 70% weekly shop with a catalog at 100% the right gap? From climb III a third of the free player's items come from the catalog.
3. Gold Pouch: 47% of the heavy payer's climb II gold. Cheaper gold per gem, or a cap?
4. The top talent node is late for everyone (free: climb IV, target late climb II). Should the top node cost less, or should the tree get a bigger share?
5. Prices worked out from the list bounce between passes (epic, 6th and 8th slots). Is there a better way to price than "gold left in each gap"?
