# StreakSlayer: gem sim, first results

2026-12-03. Stage 3 of the economy rework (`2026-12-01-economy-rework-design.md` §9–§10, §14). The sim now plays the gem design: the starting prices, the login bonus, two pouch sizes, the EXP Potion, the speed spender, and the look order (first dungeon → hero skin → second dungeon). Every number here is from the sim (20 seeds, 300 days, `decent` player, balanced talents) unless marked. **No price has changed yet**: these are proposals for you to pick from.

Runs (output in the session scratchpad):
- Baseline at the starting prices: `npm run sim -- --economy --seeds 20`.
- Double EXP at 35 and at 60.
- Follow-ups: Double EXP and the EXP Potion priced out of reach, Double EXP with no bonus, Double EXP at +50%, Double EXP at 120, a heavy payer with Double EXP first on their list (at 40, at 120, and at +50% for 60), and the hero skin at 220, 230 and 250.

## The short version

- **Pouches (25 / 45) work.** The heavy payer gets 1.14–1.47× the free player's gold and never reaches the 1.67× warning. Keep them.
- **Double EXP is the problem, and its price isn't the fix.** One Double EXP a climb cuts about 10 days off climbs II–V. That's about 4 gems per day saved, against the ~20 everything else costs. At 35, 40 or 60 the speed spender buys one a climb all the same, and a heavy payer buys about 2 a climb even at 120. The lever is how strong it is.
- **The free player's looks land on prestige days.** The 80 gems from each prestige are a big lump, so buys land on the first day of a climb:
  - first dungeon: day 32, the start of climb II
  - skin: day 142, the start of climb IV
  - second dungeon: day 284, the day of the 5th prestige
- **Revive at 30 isn't cheap speed.** A heavy payer revives about 2 times a climb. That keeps about 2 levels and ~1% of the climb's gold.
- **The heavy payer can't buy the skin on day 1, as expected.** They buy the dungeon on day 1 and the skin and second dungeon on day 31.

## Free gems by climb (baseline)

| | I | II | III | IV | V | V+ (after rank V) |
|---|---|---|---|---|---|---|
| Earned | 171 | 167 | 148 | 134 | 108 | 93 |
| of it: trials | 100 | 45 | 16 | 11 | 7 | 7 |
| of it: prestige | 0 | 80 | 80 | 80 | 80 | 80 |
| of it: login | 8 | 14 | 16 | 19 | 21 | 6 |
| Revives + freezes | 20 | 37 | 35 | 41 | 37 | 21 |
| Looks | 0 | 150 | 0 | 238 | 50 | 125 |
| Carried out | 151 | 131 | 244 | 100 | 121 | 57 |

- **By the end of climb V:**
  - Earned: 728 gems.
  - Second chances: about 170.
  - Spendable on looks: about 560, against the 610 that 1 skin + 2 dungeons + a revive held back need.
  - So the second dungeon comes with the 5th prestige's 80 gems, at rank V, not in late climb V.
- **The login bonus** pays about 78 gems by rank V, close to the review's guess (about +75).

## Targets (baseline)

| Milestone | Free (target) | Free | Light | Heavy (target) | Heavy |
|---|---|---|---|---|---|
| First dungeon | day 35–50 | d32 (II·1), 3 days early | d21 | day 1 | d1 ✓ |
| First bought skin | ~climb IV (~day 140) | d142 (IV·1) ✓ | d75 | day 1 | d31 |
| Second dungeon | late climb V | d284 (V+·1), at rank V | d121 | ~day 30 | d31 ✓ |

The light payer lands between free and heavy on all three.

**Hero skin price vs the second dungeon** (free player, first skin / second dungeon):

| Skin | First skin | Second dungeon |
|---|---|---|
| 220 | d133 (IV·1) | d213 (V·1) |
| 230 | d136 (III·59) | d217 (V·3) |
| 250 | d139 (IV·1) | d254 (V+·1) |
| **280** | d142 (IV·1) | d284 (V+·1) |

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
- **Raising the gold, if you want 1.5× more often:** a bigger share of bought gems for savers (0.5 now) does it, rather than cheaper pouches. A bigger share also delays the payer's looks.

## The speed spender (free, no looks, every gem on time savers)

Warnings: climb I gold over 1.15× the free player's, or any climb under 0.9× as long.

| Setting | Climb I gold × | Climb days I / II / III / IV / V (free: 31 / 49 / 57 / 68 / 75) | Rank V (free: d279) |
|---|---|---|---|
| Baseline (Double EXP 40, EXP Potion 15) | 0.89 | 28 / 39 / 49 / 56 / 64 ⚠ | d237 |
| Double EXP 35 | 0.89 | 28 / 39 / 48 / 57 / 66 ⚠ | d238 |
| Double EXP 60 | 0.89 | 28 / 37 / 48 / 57 / 63 ⚠ | d231 |
| Double EXP +50% (at 40) | 0.89 | 28 / 43 / 53 / 61 / 70 ⚠ II, IV | d255 |
| **Double EXP 120** (free can't reach it) | 0.89 | 28 / 44 / 53 / 64 / 74 ⚠ II (0.90) | d264 |
| No EXP savers (pouches only) | 1.16 ⚠ | 33 / 49 / 62 / 64 / 67 | d274 |
| Double EXP bought, with no bonus (control) | 1.16 ⚠ | 33 / 46 / 60 / 67 / 70 | d273 |

- **The climb I gold warning didn't fire,** though the design report expected it to. The speed spender puts its climb I gems into EXP, not gold. With pouches only, climb I gold goes just over the line (1.16×).
- **Climbs II–V run too short, and Double EXP causes it.** The control run (same buys, no bonus) brings the climbs back to the free player's.
- **Each Double EXP saves about 10 days.** That's far more than the 3 days of EXP it gives. Climb II moves the most every time.
- **Why it's so strong isn't known yet.** A best guess is that EXP early in a climb compounds: a stronger hero kills bosses faster, which gives more EXP. Worth a look before the game changes.
- **The EXP Potion at 15** (used 2–5 times a climb) is mild. With Double EXP out of reach, rank V comes 5% sooner (d264).

**A heavy payer with Double EXP first on their list:**

| Setting | Double EXPs a climb | Rank V | Heavy gold × free |
|---|---|---|---|
| Double EXP 40 | ~2 | d236 | 1.12–1.27 |
| Double EXP 120 | ~2 | d237 | 1.03–1.14 |
| Double EXP +50%, at 60 | ~2 | d246 | 1.09–1.26 |

Price doesn't slow a payer: half their bought gems buy about 2 a climb at any price. The spec sets no climb-length target for payers, so whether a payer reaching rank V about 6 weeks sooner is fine is your call.

## Deaths and revives (baseline, per climb, mean per run)

| | Deaths | Revives | Levels kept | Gold kept |
|---|---|---|---|---|
| Free, climbs I–V | 0.1–1.8 | 0.2–0.9 | 0.2–0.9 | 14–102 |
| Heavy, climbs I–V | 0 | 0.5–2.5 | 0.5–2.5 | 25–279 |

- **Free player:** about 1 revive a climb, about 25 gems a climb.
- **Heavy payer:** never takes a death and spends at most ~77 gems a climb on revives. The gold kept is about 1% of their climb's gold.
- **Verdict:** at 30, a revive isn't a speed shortcut.

## Proposed prices

| Item | Start | Proposed | Why |
|---|---|---|---|
| Gold Pouch, small / large | 25 / 45 | **25 / 45** | Heavy 1.14–1.47×, under the 1.67× warning |
| EXP Potion (+25%, 3 days) | 15 | **15** | Mild: 5% sooner to rank V |
| Double EXP (+100%, 3 days) | 40 | **120**, and you decide on its strength | At 35–60 every speed spender buys one a climb (~10 days saved). At 120 it's out of free reach. Payers still buy ~2 a climb at any price. |
| Restock | 15 | **15** | Barely used (1–7 a climb); nothing to set it from |
| Revive | 30 | **30** | Heavy keeps ~1% of climb gold; free ~1 a climb |
| Freeze | 2 a day | **2** | 14 a climb, fine |
| Dungeon | 150 | **150** | First on day 32 (climb II's start). Read the target as "start of climb II", since prestige gems set it. |
| Hero skin | 280 | **280** (or 230) | Day 142 hits. The second dungeon comes at rank V. At 230 it moves to climb V's start (d217). |
| Login bonus | 2 per 7 days | **2 per 7 days** | ~78 by rank V |

## Your calls

1. **Double EXP.**
   - **Price at 120, strength kept (my pick).** The speed spender stays within its lines, though climb II sits right on the 0.90 line. A payer still reaches rank V about 6 weeks early.
   - **Make it weaker as well** (+50%), with payers ~5 weeks early.
   - **Or find out first why one boost saves 10 days,** then set it.
2. **Second dungeon at rank V** (skin 280), **or at the start of climb V** (skin 230).
3. **The heavy payer's skin:** day 31 at the 0.5 share. Getting both the dungeon and the skin on day 1 needs a savers share of 0.14 or less, or the payer buying the skin before the dungeon.
4. **The heavy payer's spare gems.** They end the run holding about 2,400 gems, because the sim only lets them buy three looks. The game has about 28 looks, so this is fine there.

Not simmed:
- missed login days (the sim's player opens the app every day)
- a dungeon's free arena skin
- the four trial sets the sim doesn't play
- class change mid-run
