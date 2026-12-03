# StreakSlayer: gem sim, first results

2026-12-03. Stage 3 of the economy rework (`2026-12-01-economy-rework-design.md` §9–§10, §14). The sim now plays the gem design: the starting prices, the login bonus, two pouch sizes, the EXP Potion, the speed spender, and the look order (first dungeon → hero skin → second dungeon). Every number here is from the sim (20 seeds, 300 days, `decent` player, balanced talents). **No price has changed yet**: these are proposals for you to pick from.

The sim buys gems each morning, before the day's play, so an EXP boost plays all 3 of its days. A review caught that the first version bought them after the day's play, which gave boosts only 2 days; every number here is from the fixed sim.

Runs (output in the session scratchpad, `v2/`):
- Baseline at the starting prices.
- Double EXP at 35, 60 and 120.
- Double EXP at +50%.
- Both EXP savers priced out of reach.
- Double EXP bought but with no bonus (the control).
- A speed spender who saves for Double EXP (it buys nothing else), at 60, 120 and 200, and at 120 with +50%.
- A heavy payer with Double EXP first on their list, at 40 and 200.
- The hero skin at 230 and 250.
- A candidate set: Double EXP 200, EXP Potion 30.

## The short version

- **Pouches (25 / 45) work.** The heavy payer gets 1.14–1.47× the free player's gold and never reaches the 1.67× warning. Keep them.
- **EXP is the speed knob, and both EXP savers are too strong at their starting prices.**
  - Each Double EXP saves about 9–10 days.
  - The EXP Potion at 15 cuts climb I from 31 days to 27.
  - With every gem on time savers, the speed spender reaches rank V on day 227, against the free player's 279.
- **Price alone can't bring the speed spender inside both warnings.** At 200, a free player who saves still buys a Double EXP about every other climb.
- **The free player's looks land on prestige days.** The 80 gems from each prestige are a big lump, so buys land on the second day of a climb:
  - first dungeon: day 33
  - skin: day 142
  - second dungeon: day 285, just after the 5th prestige
- **Revive at 30 isn't cheap speed.** A heavy payer revives about 2 times a climb. That keeps about 2 levels and ~1% of the climb's gold.
- **The heavy payer can't buy the skin on day 1, as expected.** They buy the dungeon on day 1 and the skin and second dungeon on day 31.

## Free gems by climb (baseline)

| | I | II | III | IV | V | V+ (after rank V) |
|---|---|---|---|---|---|---|
| Earned | 171 | 167 | 148 | 134 | 108 | 93 |
| of it: trials | 100 | 45 | 16 | 11 | 7 | 7 |
| of it: prestige | 0 | 80 | 80 | 80 | 80 | 80 |
| of it: login | 8 | 14 | 16 | 19 | 21 | 6 |
| Revives + freezes | 20 | 37 | 35 | 41 | 37 | 19 |
| Looks | 0 | 150 | 0 | 238 | 50 | 125 |
| Pouches | 0 | 0 | 0 | 0 | 0 | 16 |
| Carried in | 0 | 151 | 131 | 244 | 100 | 126 |
| Carried out | 151 | 131 | 244 | 100 | 126 | 58 (held at the run's end) |

- **By the end of climb V:**
  - Earned: 728 gems.
  - Second chances: about 170.
  - Spendable on looks: about 560, against the 610 that 1 skin + 2 dungeons + a revive held back need.
  - So the second dungeon comes with the 5th prestige's 80 gems, at rank V, not in late climb V.
- **The login bonus** pays about 78 gems by rank V, close to the review's guess (about +75).

## Targets (baseline)

| Milestone | Free (target) | Free | Light | Heavy (target) | Heavy |
|---|---|---|---|---|---|
| First dungeon | day 35–50 | d33 (II·2), 2 days early | d21 | day 1 | d1 ✓ |
| First bought skin | ~climb IV (~day 140) | d142 (IV·2) ✓ | d76 | day 1 | d31 |
| Second dungeon | late climb V | d285 (V+·2), at rank V | d121 | ~day 30 | d31 ✓ |

The light payer lands between free and heavy on all three.

**Hero skin price vs the second dungeon** (free player, first skin / second dungeon):

| Skin | First skin | Second dungeon |
|---|---|---|
| 230 | d136 (III·59) | d218 (V·4) |
| 250 | d139 (IV·2) | d255 (V+·2) |
| **280** | d142 (IV·2) | d285 (V+·2) |

Somewhere between 230 and 250 the second dungeon jumps from the start of climb V to the 5th prestige. "Late climb V" can't be reached by price alone, because the gems arrive in prestige lumps.

## Heavy payer gold against the free player's (baseline)

| Climb | Free gold | Heavy from play | Heavy from pouches | × free | Check |
|---|---|---|---|---|---|
| I | 6,440 | 6,400 | 800 | 1.14 | under |
| II | 11,210 | 11,485 | 4,860 | 1.47 | on |
| III | 16,960 | 17,180 | 6,740 | 1.39 | on |
| IV | 24,630 | 23,115 | 9,030 | 1.35 | under |
| V | 29,480 | 30,775 | 10,550 | 1.43 | on |

- **Under the 1.5× target, never near 1.67×.** Climb I is lowest because the pot is small early.
- **The light payer** gets 1.00–1.11×.
- **The limit is the gems, not the pouches.** Half of 500 a month goes to the pot, about 8 gems a day, against the 70 a day both pouches could take.
- **Raising the gold, if you want 1.5× more often:** a bigger share of bought gems for savers (0.5 now) does it, rather than cheaper pouches.

## The speed spender (free, no looks, every gem on time savers)

Warnings: climb I gold over 1.15× the free player's, or any climb under 0.9× as long. The free player's climbs: 31 / 49 / 57 / 68 / 75 days, rank V on d279.

| Setting | Climb days I / II / III / IV / V | Warns | Rank V |
|---|---|---|---|
| Baseline (Double EXP 40, Potion 15) | 27 / 37 / 47 / 50 / 63 | every climb | d227 |
| Double EXP 35 | 27 / 36 / 46 / 55 / 59 | every climb | d224 |
| Double EXP 60 | 27 / 36 / 45 / 55 / 61 | every climb | d225 |
| Double EXP 120 (never bought) | 27 / 44 / 54 / 64 / 67 | I, II, V | d257 |
| Double EXP +50% (at 40) | 27 / 41 / 51 / 63 / 72 | I, II, III | d254 |
| Control: Double EXP bought, no bonus | 27 / 43 / 58 / 61 / 69 | I, II, IV | d265 |
| No EXP savers (pouches only) | 32 / 46 / 57 / 64 / 71 | none | d274 |
| Saves for Double EXP only, at 60 | 29 / 31 / 43 / 50 / 57 | II–V | d214 |
| Saves for Double EXP only, at 120 | 31 / 36 / 50 / 60 / 65 | II–V | d248 |
| Saves for Double EXP only, at 200 | 31 / 40 / 58 / 57 / 73 | II, IV | d255 |
| Saves for Double EXP only, at 120 and +50% | 31 / 42 / 55 / 59 / 66 | II, IV, V | d257 |
| **Candidate: Double EXP 200, Potion 30** | 32 / 42 / 51 / 60 / 72 | II, III, IV | d265 |

- **The climb I gold warning never fired,** though the design report expected it to. In the sim's runs climb I gold stayed at 0.90–1.10× the free player's (1.10 with pouches only). The speed spender's climb I gems go to EXP Potions, which shorten the climb rather than raise its gold. Warnings come from short climbs instead.
- **Each Double EXP saves about 9–10 days.** The control (same buys, no Double EXP bonus) reaches rank V on d265, against the baseline's d227, over 4 boosts.
- **Why it's so strong.** The reviewer traced it:
  - The speed spender buys its Double EXP right after a prestige (the 80 prestige gems tip the pot over its price).
  - The boost then covers the start of the climb, the richest EXP days. A fresh hero kills about 3–4 bosses a day there, against about 0.8 a day over the climb, and each kill pays about 0.64 of a level.
  - So 3 days of double EXP land on days worth several average days each.
  - A real player would likely drink it at the same moment.
- **Price slows it but doesn't stop it.** A free player who saves gets about 1.5 a climb at 120, and one about every other climb at 200.
- **The EXP Potion at 15** is bought about 5 times in climb I and cuts it to 27 days (0.87×). At 30 it's bought about once or twice a climb and climb I stays at 32 days.

**A heavy payer with Double EXP first on their list:**

| Setting | Double EXP gems a climb | Rank V | Heavy gold × free |
|---|---|---|---|
| Double EXP 40 | 72–98 (~2 boosts) | d226 | 1.11–1.23 |
| Double EXP 200 | 290–420 (~2 boosts) | d238 | 0.95–1.01 |

- **Price barely slows a payer:** half their bought gems buy about 2 boosts a climb either way.
- **At 200 the pouches go:** a payer who wants EXP gets the free player's gold.
- **Your call:** the spec sets no climb-length target for payers, so whether a payer reaching rank V 6–7 weeks sooner is fine is up to you.

## Deaths and revives (baseline, per climb, mean per run)

| | Deaths | Revives | Levels kept | Gold kept |
|---|---|---|---|---|
| Free, climbs I–V | 0.1–1.8 | 0.2–0.9 | 0.2–0.9 | 14–102 |
| Heavy, climbs I–V | 0 | 0.5–2.5 | 0.5–2.5 | 25–279 |

- **Free player:** about 1 revive a climb, about 25 gems a climb.
- **Heavy payer:** never takes a death and spends at most ~77 gems a climb on revives. The gold kept is about 1% of their climb's gold.
- **Verdict:** at 30, a revive isn't a speed shortcut.
- **Partial climbs:** climb V includes runs cut off at day 300, so its deaths read a little low.

## Proposed prices

| Item | Start | Proposed | Why |
|---|---|---|---|
| Gold Pouch, small / large | 25 / 45 | **25 / 45** | Heavy 1.14–1.47×, under the 1.67× warning |
| EXP Potion (+25%, 3 days) | 15 | **30** | At 15, climb I runs 0.87× as long. At 30 it holds at 32 days (candidate run). |
| Double EXP (+100%, 3 days) | 40 | **200**, and you decide on its strength | Worth ~9–10 days. 200 is that at the ~20-gems-a-day rate. A free player gets one every other climb. |
| Restock | 15 | **15** | Barely used (1–7 a climb); nothing to set it from |
| Revive | 30 | **30** | Heavy keeps ~1% of climb gold; free ~1 a climb |
| Freeze | 2 a day | **2** | 14 a climb, fine |
| Dungeon | 150 | **150** | First on day 33 (climb II's second day). Read the target as "start of climb II", since prestige gems set it. |
| Hero skin | 280 | **280** (or 230) | Day 142 hits. The second dungeon comes at rank V. At 230 it moves to climb V's start (d218). |
| Login bonus | 2 per 7 days | **2 per 7 days** | ~78 by rank V |

With the candidate set (Double EXP 200, Potion 30), the speed spender reaches rank V on d265, 5% sooner than the free player. Climb I is fine. Climbs II–IV are 0.86–0.89× as long, just under the 0.9 line.

## Your calls

1. **The speed spender's climbs II–IV.** Even the candidate prices leave them just under the 0.9 line.
   - **Accept it (my pick).** It's a warning, not a failure, and rank V comes only 5% sooner.
   - **Make Double EXP weaker as well** (+50%).
   - **Keep it out of a climb's first days,** where it's strongest.
2. **Payers and Double EXP.** A payer who puts EXP first reaches rank V 6–7 weeks sooner at any price. Fine, or should Double EXP have a limit (once a climb)?
3. **Second dungeon at rank V** (skin 280), **or at the start of climb V** (skin 230).
4. **The heavy payer's skin:** day 31 at the 0.5 share. Getting both the dungeon and the skin on day 1 needs a savers share of 0.14 or less, or the payer buying the skin before the dungeon.
5. **The heavy payer's spare gems.** They end the run holding about 2,400 gems, because the sim only lets them buy three looks. The game has about 28 looks, so this is fine there.
6. **The free dungeons at prestige ranks I and III.** The game engine already gives these (`prestigeRun.ts`); the sim doesn't. If they stay, "2 bought dungeons by rank V" means 4 in all.

Not simmed:
- missed login days (the sim's player opens the app every day)
- a dungeon's free arena skin
- the four trial sets the sim doesn't play
- class change mid-run
- the free dungeons at prestige

## After your picks (2026-12-03)

Your picks:
- **Double EXP:** weakened to +50%, no limit.
- **Free dungeons:** removed. All dungeons cost gems.
- **The free player's gems:** go to dungeons, about 2 by rank V.

From the sim (20 seeds; EXP Potion 30 in every run):

**Double EXP's price at +50%** (the free player reaches rank V on d279):

| Price | Speed spender, gems spread over all savers | Speed spender saving for Double EXP |
|---|---|---|
| 40 | d257 | — |
| 60 | d256 | d239 (about 2 a climb) |
| **80** | d257 | **d259** |
| 100 | d258 | d255 |

- **Each +50% boost saves about 5 days.** The control (boost bought, no bonus) reaches rank V on d277.
- **Why 80:** at 80, saving for Double EXP is no faster than spreading gems around. At 60, saving pays.
- **A heavy payer who puts it first** buys about 2 a climb and reaches rank V on d244 (d226 at +100%).

**The free player's dungeons** (free player's look list now dungeons only; payers keep dungeon → skin → dungeon):

| Dungeon price | 1st | 2nd | By rank V |
|---|---|---|---|
| 150 | d33 | d83 | about 3 |
| 175 | d33 | d131 | about 2.9 |
| **200** | d33 (II·2) | d139 (IV·2) | 2; the third comes with the 5th prestige |

**Prices now on the sim's sheet:**

| Item | Price |
|---|---|
| Gold Pouch small / large | 25 / 45 |
| EXP Potion | 30 |
| Double EXP (+50%, 3 days) | 80 |
| Restock | 15 |
| Revive | 30 |
| Freeze | 2 a day |
| Dungeon | 200 |
| Hero skin | 280 |
| Login bonus | 2 per 7 days |

The engine's Double EXP strength is still +100% until the game changes. Until then, sim runs need `--set DOUBLE_EXP_BONUS=0.5`.

**With every pick (baseline run):**

| | First dungeon | Second dungeon | Skin | Rank V |
|---|---|---|---|---|
| Free | d33 ✓ | d139 ✓ | — | d279 |
| Light | d31 | d132 | d91 | d258 |
| Heavy | d1 ✓ | d34 ✓ | d31 | d266 |
| Speed spender | — | — | — | d257 |

- **Heavy payer gold:** 1.14–1.47× the free player's, never near the 1.67× warning.
- **Speed spender:** climb I is fine. Climbs II–IV run 0.84–0.88× as long as the free player's, a little under the 0.9 warning line, and rank V comes 8% sooner. This is a warning, not a failure, and you accepted it.
