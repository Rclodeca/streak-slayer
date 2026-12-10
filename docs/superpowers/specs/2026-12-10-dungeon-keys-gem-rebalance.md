# Dungeon keys and the free gem rebalance

2026-12-10. A proposal for outside review. Nothing here is built yet.

## The game, briefly

StreakSlayer is a habit tracker played as an RPG. Checking off habits damages a boss; missing them hurts the hero. The hero climbs levels, and prestiges (ranks I–V) to start a new climb stronger. It is a web app now, headed for iOS/Android. It makes money by selling gems only: no ads, no subscription.

A free player's climbs take about 31 / 49 / 57 / 68 / 75 days, so **rank V comes around day 280**. The targets below are measured to that point.

## What changed

Dungeons are side runs of six themed bosses. Each one awards a relic, a guaranteed epic and an arena skin of its own. Two dungeons exist (the Crypt and the Hollow), and more will follow. Each costs **200 gems** to open, and it stays open for good.

**Keys** were added. A key opens one dungeon for good, and keys are used before gems. Two keys are given free; any more are sold in real-money packs (not built). Nothing in the game hands out a key yet.

The gem economy was tuned before keys existed. The target was **a free player affording 2 dungeons by about rank V**, paid for with free gems.

## Free gems today

One-time sources:

| Source | Gems |
|---|---|
| Starting gems | 30 |
| Level milestones (first time reaching L5…L70) | 120 |
| Trials (achievement ladders) | 275 |
| Prestige (80 at each of 5 ranks) | 400 |

Repeating: a login bonus of 2 gems for every 7 days the daily purse is claimed (about 78 by rank V).

From the economy sim (decent free player, 20 seeds, 300 days):
- About **730 gems earned by rank V**.
- About **170 of them on revives and streak freezes**, roughly one revive a climb.
- That leaves **about 560 for looks and dungeons**.

## Gem prices today

| Item | Gems |
|---|---|
| Dungeon (permanent) | 200 |
| Revive (death screen, once per boss) | 30 |
| EXP Potion / Double EXP (+50%) | 30 / 80 |
| Gold Pouch small / large (once a day each) | 25 / 45 |
| Shop restock | 15 |
| Streak freeze | 2 a day, 5 a week |
| Hero skin | 120 |
| Home base / arena skin | 90 |
| Premium home / arena skin | 150 |

Looks a free player gets without spending gems: each dungeon's arena skin (on first clear), and the Mythic hero skins, one per class, at rank V. Neither kind is ever sold.

## The proposal

1. **Give 2 keys to every player.**
   - Key 1 comes at the first prestige (rank I, about day 31).
   - Key 2 comes at the third prestige (rank III, about day 137).
   - So both current dungeons are free, and each is a prize for a prestige.
2. **Cut 400 free gems**, the price of the two dungeons the keys replace:
   - Trials 275 → 125 (−150, taken from the early rungs).
   - Prestige 80 → 30 each (−250 over five ranks).
   - Starting gems, level milestones and the login bonus stay as they are.
3. **Raise skin prices** to the 280 hero skin the gem sim proposed, keeping today's ratios between kinds:

| Skin | Now | Proposed |
|---|---|---|
| Home base / arena | 90 | 210 |
| Hero | 120 | 280 |
| Premium home / arena | 150 | 350 |

## Where that leaves a free player at rank V

| | Before keys | Proposed |
|---|---|---|
| Free gems earned | ~730 | ~330 |
| Dungeons | 2, bought with gems (the 2nd around rank V) | 2, from keys (day ~31 and day ~137) |
| Gems after both dungeons, if no revives | ~330 | ~330 |
| What those gems buy | one hero skin + 50, or a future dungeon | the same |
| Free-only looks | 2 dungeon arenas, Mythic skins at V | the same |

The gem budget ends up the same as before. The differences: the first dungeon comes at about the same time (day ~31 instead of ~33) and the second much sooner (day ~137 instead of rank V, day ~280), and a free player gets them whatever they spend gems on.

## Reasoning

- **2 keys rather than 1 key plus gems.** 2 keys guarantee the target. With 1 key, the second dungeon would compete with skins and some players would never buy it. The price: gems lose their main use for free players and become mostly revive money, with one skin at the end.
- **400 rather than 350.** It matches what the keys replace exactly, so nothing else moves. 350 left a free player 50 gems better off than before (about 7% of all free gems).
- **Cutting prestige more than Trials.** Trials are the small, frequent rewards that make early play feel good. Prestige already feels big, and the first and third now also give a key.
- **Mythic and dungeon skins don't count against the budget.** They are trophies that can't be bought, so they replace no gem purchase. And the Mythic skins only arrive at day ~280.

## Questions for the reviewer

1. Free gems drop to about 330 by rank V, and around 170 of that is typically spent on revives. Does that make gems feel too scarce for a free player, or does a hero skin every ~9 months sound right?
2. Is giving away both current dungeons by day ~137 (prestiges I and III) the right pace? Or should the second dungeon stay a gem purchase to give free gems a purpose (the 1-key option)?
3. Prestige gems at 30: is that still enough for a prestige to feel rewarding?
4. Do 210 / 280 / 350 skin prices leave payers good value, given gems are the only thing sold?
5. Future dungeons: should they cost gems (200), come in paid packs, or be unlocked by more keys from play?

## Caveats

- The sim figures above come from the 2026-12-03 gem sim. At that point a dungeon cost 150, skins were simmed at 280, and there were no keys. The sim will be re-run on the final numbers before anything is built.
- Of the 400 cut, about 350 lands before the end of climb V, but only if the Trials cut comes from early rungs. The last 50 is the fifth prestige, paid on reaching rank V.
