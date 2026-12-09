# The Venom Hollow, and dungeon signatures as a general system

Date: 2026-12-08. Builds on `docs/superpowers/specs/2026-12-07-dungeons-design.md` (the Drowned Crypt). Everything there still holds unless this doc says otherwise.

## 1. Intent

A second dungeon, spider themed, built around poison. The user plans to add many more dungeons, so this work also turns the dungeon signature skill (today the Crypt's Toll, wired by hand into about 17 files) into a general system. After it, a new dungeon should be one entry in the dungeon list, one signature file and its art.

- **Goals:** the Venom Hollow plays as described below; Toll moves onto the same system and plays exactly as it does today; adding dungeon three needs no changes to combat, the rollover or the screens.
- **Non-goals:** new screens or layouts (the Crypt's list, sheet, clear and fall screens are reused as they are); final art, names or relic stats; a sources-for-keys decision.
- **Anti-goals:** poison that can kill you on its own; a signature that punishes checking a habit; any change to how the Crypt plays.

## 2. Approaches (picked: A)

- **A. One plug-in file per signature (picked).** Each signature answers a fixed set of questions (a habit was checked, a hit is about to land, the day ended, the boss died, you left, what the boss modal and popup show). Combat, the rollover and the screens ask every active signature and never name one. Each dungeon's relic plugs into the same questions. The user left the how to the builder; this is the builder's pick because it keeps each new dungeon in one place and stays readable.
- **B. Signatures as data** (trigger, effect, clears-on). Rejected: every truly new idea needs a new building block anyway, it costs more up front, and it's harder to debug.
- **C. Wire each signature by hand, like Toll today.** Rejected by the user: many more dungeons are coming.

## 3. The general system

### 3.1 Signatures

A signature is a module with an id (`toll`, `venom`, later others), registered in one list. It can take part in:

| Moment | Toll uses it for | Venom uses it for |
|---|---|---|
| Fired (boss crosses 75%) | starts marking | turns poison on for this fight |
| A habit's blow to the boss | 2× on the marked habit | — |
| A hit about to land on the hero | 2× on the marked habit's miss / give-in | poisons the hero |
| The day ends (rollover) | picks the next mark | cure on a perfect day, else the poison tick |
| The boss dies / is replaced | marks stop | poison clears |
| The hero leaves or falls in the dungeon | marks stop | poison clears |
| Boss modal | the marked habit | "Poisoned" and its daily loss |
| Hero status (stage chips) | — | a Poisoned chip |
| Popup and effect text | its line | its line |
| Activity log | — | the poison tick entry |

A signature only acts while it is **active**: its slot on the current boss has fired and not failed (as `tollActive` does today). The same rule covers any future signature.

### 3.2 Relics

Each dungeon's relic is the signature turned in the hero's favour. It plugs into the same moments, keyed by the item's effect id (as `drowned-bell` is today), and works in normal play.

**One shared rule, written once:** a dungeon's relic worn inside its own dungeon removes that signature's downside. (Crypt: the bell keeps the 2× mark and drops the 2× hit. Hollow: hits no longer poison you.)

### 3.3 Shared pieces

- **Floor at 1 HP:** a daily drain (poison on the hero, the Fang on the boss) never takes anyone below 1 HP. The kill or death always comes from a real check or miss.
- **Perfect day (the user's rule):** at least one habit was due that day, every due good habit was done, and no bad habit was given in (checked). Due means: every daily, good or bad; a weekly only on the week's last day (a weekly done earlier that week counts as done). A day with nothing due (no dailies, no bad habits, no weekly on its last day) is never perfect. This is the one meaning in the whole game: the Perfect days trial (`trials.ts`) moves to it too (builder's call, so the two never disagree).
- **When a day is judged (builder's call):** after the missed-habits popup is cleared, so "I did this" counts as done. The trial is judged at the same moment.
- **Several days away (builder's call):** the rollover judges and ticks once, as Doom does today.
- **Per-dungeon skill table as data:** each dungeon lists, per boss, which breakpoints carry the signature and which draw from its themed set. Crypt: I–III = 75 signature / 25 set; IV–VI = 75 signature / 50 set / 25 set. Hollow: every boss = 75 signature / 25 set.

### 3.4 Moving Toll

Toll and the Drowned Bell move onto the system first, before Venom exists. The Crypt must play exactly as it does now. The existing Toll, bell and dungeon tests are the guard and must pass unchanged (only import paths may move).

## 4. The Venom Hollow

| | |
|---|---|
| Name | The Venom Hollow (short: Hollow) |
| Line (placeholder) | "Something waits in the silk." |
| Bosses I–VI | the six sprites in `public/sprites/bosses/spider/1-6`, in that order |
| Boss names (placeholders) | Thornback, Hollow Lurker, Ash Stalker, Banded Hunter, Fangmother, The Red Widow |
| Signature | Venom, at 75% |
| Themed set | Blind, Sunder, Wounds; one per boss at 25%, picked at random |
| Relic | Widow's Fang (placeholder name) |
| Arena | a green-tinted stand-in over an existing stage until new art |
| Arena skin | `arena-venom-hollow`; placeholder art until the Pixellab run |

Everything else is as in the Crypt: 200 gems or a key to open for good, boss stats +10%, the gold rules, the guaranteed epic on boss V's first kill, the relic and arena skin on boss VI's first clear, and the clear, leave and fall flows.

### 4.1 Venom (the signature)

Popup and modal line: **"Hits poison you. A perfect day cures it."**

- From the moment Venom fires, every **hit** poisons the hero. A hit is a boss attack: a missed good habit, a given-in bad habit, or a missed quest deadline (builder's call: `missQuest` is the same `bossStrike`), including the ones a recap resolves. Boss skills that take HP (Doom, Rend, Ravage) are not hits. A hit fully cancelled to 0 damage doesn't poison.
- **Poisoned:** the hero loses **10% of max HP** at each day's end. It never takes the hero below 1 HP. It doesn't stack: more hits while poisoned change nothing.
- **Clears on:** a perfect day, the boss dying, or leaving or falling out of the dungeon.
- **First tick (changed 2026-12-09, the user's call):** the poison stores the day the hit landed and ticks at the end of that same day. A hit that lands in the morning's recap (a missed habit from yesterday) counts as landing today, so it still gets a night before its first tick; a recap hit never gets cured by the ended day's perfect score.
- **Order at the day's end:** the ended day's misses land first (they can poison). Then, if that day was perfect, the poison clears and doesn't tick. Otherwise it ticks if it began on or before the ended day.
- Coin of Fate's 50% fail applies to Venom the same way it does to Toll: a failed Venom never poisons (builder's call).
- The new boss after a kill starts clean; Venom poisons again only after that boss's own Venom fires.

### 4.2 Widow's Fang (the relic)

Effect text: **"A perfect day poisons the boss: 20% of its HP each day until it dies."**

- When a day ends perfect, the current boss is poisoned. At each day's end from then on, including that same rollover, it loses **20% of its max HP**.
- It never takes the boss below 1 HP; the killing blow is always a check. Undying's floor still holds.
- **It can cross a skill's line, and that skill fires (the user's rule).** The rollover runs when the player opens the app, so a breakpoint the tick crosses fires then, through the same breakpoint code a blow uses, and its popup shows on login. Skills are never skipped. If the tick crosses more than one line, it follows whatever a single blow crossing several lines does today. How that popup queues with the missed-habits popup is left to the builder.
- It doesn't stack. More perfect days change nothing.
- **Once poisoned, the boss stays poisoned (the user's rule)** until it dies or is replaced, even if the Fang is taken off, sold or lost. The next boss starts clean and needs a new perfect day with the Fang worn.
- Worn in the Hollow, hits no longer poison the hero (3.2).
- **Sim (2026-12-08/09, real-engine sim, relic worn on top of normal gear, so an upper bound):** the share of all boss HP the Fang took, for a good player with 5 habits, was about 20% when the tick crossed lines freely (the crossed skills were lost, not fired) and about 14% when it stopped at each line. The rule above, crossing lines and firing the skills, lands between those two. Other players, with lines crossed freely: about 11% for good with 10 and for decent with 5, about 4% for decent with 10, and about 1% for sloppy and bad. Deaths, prestige day and levels didn't move in any real way in either run. "Permanent until the boss dies" played the same as a 3-day limit, because sim bosses rarely live that long; it matters against slow, tanky bosses, which is the point. The sim's perfect day used dailies and bad habits only (it ran no weeklies).
- **Stats and icon:** placeholders on the same budget as the Drowned Bell (two percent bonuses), with an existing item icon until new art. A "dungeon: true" relic, so it never shows in the weekly stock.
- **Builder's call:** if the hero goes into a dungeon while the waiting boss carries the Fang's poison, the poison stays on that boss but doesn't tick while it waits.

## 5. Code it touches

- **New:** the signature system (registry, shared floor and perfect-day helpers), `toll` moved into it, a `venom` signature, the Fang's relic hooks.
- `src/game-engine/dungeons.ts`: `DungeonDef.signature` becomes any signature id; the per-boss skill table becomes data; the Hollow entry.
- `src/game-engine/combat.ts`, `bossSkills.ts`, `types.ts` (`BossSkillId` gains `venom`; poison state on the hero, the Fang's on the boss; save conversion so old saves load), `items.ts`, `constants/itemCatalog.ts`, `constants/tuning.ts` (`UNLOCK_INDEX.venom` = never on the road, the 10% and 20%).
- `src/composables/useDailyRollover.ts`, `useCombatActions.ts`, `useMissedSkillsGate.ts`: ask the system, don't name Toll.
- UI that names Toll today: `BossPanel.vue`, `BossSkillPopup.vue`, `GainPopup.vue`, `ActivityLog.vue`, `DeathScreen.vue`, `DungeonFall.vue`, `statIcons.ts`. They ask the system for text, chips and log entries.
- `src/game-engine/trials.ts`: the Perfect days trial uses the shared perfect-day rule (3.3) and is judged after the missed-habits popup.
- `src/game-engine/skins.ts`: the Hollow arena skin.
- `src/components/boss/bossSprites.ts`: `ARENA_DROP` for `bosses/spider/1-6`, like crypt.
- Sim: `scripts/sim-fang/` was a throwaway copy for the Fang numbers; it is not part of this work and should be deleted.

## 6. Still to decide (the user's)

- Final names: Venom, Widow's Fang, the six bosses, the line.
- Art: the Hollow arena and its skin (Pixellab, 216 × 116, shown and approved before any paid run), the Fang's icon.
- The Fang's final stats.
- The order and art of later dungeons.

## 7. Left to the builder

- The exact shape of the signature interface and where its files live.
- How poison state is stored on the hero and the boss, and the save conversion.
- How the Poisoned chip and the boss-modal line are drawn, using the existing status chip and modal row styles.
- The poison tick's log and banner wording, kept terse.
