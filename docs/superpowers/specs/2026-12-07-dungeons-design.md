# Dungeons design

Date: 2026-12-07. Covers the dungeon system and the first dungeon, **The Drowned Crypt**. Other dungeons are content added later on the same system. Rules from the 2026-11-19 brainstorm, the round-two mock (`docs/mockups/dungeons-2.html`, approved 2026-12-07, commit 70651b8) and the 2026-12-07 gimmick session. Everything is the user's unless marked **(my call)**.

## 1. Why

Normal play is one long road of bosses that only grow bigger numbers. A dungeon is a short side trip of six themed bosses with its own rule, its own arena and its own relic. It's what a free player's gems are for (about two dungeons by prestige rank V, per the economy rework), and it should feel like a place, not six more bosses.

## 2. Goals, non-goals, anti-goals

**Goals**
- Each dungeon has a clear identity: themed bosses, one signature rule, and a relic that is that rule turned in the player's favour.
- Easy to explain: every dungeon rule is a boss skill, so the existing skill popup explains it.
- Cheap to extend: a new dungeon needs one new idea (its signature skill and relic), not new screens.

**Non-goals**
- Dungeons beyond the Crypt. The mock's Serpent's Deep, Ember Halls and Hollow Keep are placeholders.
- The relic pass (which existing relics become dungeon-only). Done later.
- Real-money dungeon packs (parked in the economy rework).

**Anti-goals**
- New complex UI per dungeon. A gimmick is a boss skill, or at most a tiny symbol on the stage. No second counter on the stage: the "1/6" marker already sits there.
- Duplicate items, ever.
- Anything that protects a streak.

## 3. Approaches

**Gimmick format.** Considered new per-dungeon UI (water lines, hidden health bars), a small stage counter or symbol, and boss skills. The user picked **boss skills**: they already have a popup that explains them, they fit the existing pattern, and they don't need new ideas for UI each time.

**Gimmick shape.** Three options:
1. A themed set of existing skills only. Cheapest, but a player past boss 20 already meets those skills, so the dungeon feels like a normal fight.
2. One new signature skill per dungeon. Clear identity, and the relic pairs with it, but alone the bosses feel unrelated.
3. **Both (picked):** a signature skill on every boss, plus a themed set of existing skills for the other breakpoints. Identity from the signature, cohesion from the set, one new idea per dungeon.

**Relic pairing.** The relic is the dungeon's rule with the downside removed, so the theme is complete and the relic is worth wearing in normal play.

## 4. How a dungeon works

**Entry**
- A castle button sits in the stage corner strip under Challenges. It opens the dungeon list (doorway cards, option A of the mock).
- Tap a doorway → the dungeon's title card screen (option C): title, the boss ledger, the Clear rewards card, and the Enter button.
- A dungeon costs **200 gems** (`DUNGEON_GEMS`), bought once, permanent (account). No free dungeons.
- An unbought dungeon's button is midnight **"Enter ◆200"**; one tap buys and enters. A bought one is silver **"Enter"**.
- Entering plays the title-card fade ("The Drowned Crypt", "1/6").

**Inside**
- The current road boss waits. It keeps its HP % and its used skills.
- Six bosses in order (I–VI). The stage shows a marker "Crypt 1/6". The castle button, lit, opens the in-dungeon sheet.
- Dungeon kills count as normal progress: the boss counter moves for each one. Each dungeon boss is made at the current counter, like a normal boss, then gets **+10% to its stats**. The player gets no buff.
- When the player comes back to the road, the waiting boss is rescaled to the new counter and keeps its HP %.

**Leaving**
- "Leave the dungeon" (stone) in the sheet, then a confirm: "You can come back any time, but you'll start over." Buttons: stone Stay, crimson Leave. Leaving returns to the waiting boss, and the dungeon resets to boss I.

**Death**
- The mock's "Fallen" screen, with the death screen's "Rising again costs" card.
- "Revive at half HP ◆30" (midnight) keeps the player in the dungeon.
- "Rise again" (stone) ends the dungeon and sends the player straight back to the waiting boss, as it was (rescaled to the counter, keeping its HP %). The player loses a level, a random equipped item and the gold share, as in a normal death (`DEATH_SETBACK`). Unlike a road death, the boss isn't replaced and there's no boss-power setback.

**Clear**
- Killing boss VI shows "Dungeon cleared": the ledger, the Clear rewards card, then silver "Return", which fades back to the road.

## 5. Rewards

**Once per account.** First-time rewards are tracked per account, not per prestige climb, the same as buying the dungeon. A prestige doesn't bring them back.

**Gold.** Each dungeon boss pays gold in place of a normal kill's gold, and rises boss by boss:
- **The first time each boss is beaten:** 2× `bossGold` at that boss's counter. This is tracked per boss, so leaving or dying partway can't farm it: a boss already beaten once pays 1× on every later run, even if the dungeon was never cleared.
- **After that:** 1× `bossGold`.
- The 2× is never explained on screen. The enter screen simply shows what each boss will pay, so bosses already beaten show 1×.

**Once only**
- **Boss V**, the first time it dies, drops a guaranteed epic, unnamed on screen. It's an epic the player doesn't own or hold. There's always one: a hero holds at most 8 items, so they can't have every epic.
- **Boss VI**, on the first clear, gives the dungeon's **exclusive arena skin**. The skin's art isn't shown before it's won.

**The relic.** Boss VI drops the dungeon's relic, on any clear, but only if the player doesn't own or hold it. No duplicates. So a replay is a free way to get the relic back after it's lost, instead of buying it from the permanent shop. Relics never drop from normal bosses, and each dungeon's themed relic is first found only in that dungeon (economy rework). Once found, it joins the permanent shop like any found relic.

**Replays** are otherwise normal play: six bosses at 1× gold, plus the relic if the player doesn't have it.

## 6. Dungeon skills

Every dungeon has:
- One **signature skill**. Every boss in the dungeon fires it at **75%** HP.
- A **themed set** of existing skills, used at the other breakpoints.

The dungeon fixes how many skills each boss has, whatever the boss number:

| Bosses | Skills | Breakpoints |
|---|---|---|
| I–III | the signature skill + 1 from the set | 75% signature, 25% set skill |
| IV–VI | the signature skill + 2 from the set | 75% signature, 50% and 25% set skills |

- No skill repeats within one boss.
- **(my call)** The two-skill layout is 75/25 because that's how two-skill bosses already work (`TUNING.BOSS_SKILLS.SLOTS`).
- Dungeon bosses don't roll normal skills (`rollBossSkills`); their skills come only from this table.
- Each skill is explained the usual way: the skill popup (`BossSkillPopup.vue`) when it fires, and its line in the boss modal.

## 7. The Drowned Crypt

**Bosses** (from the mock, existing sprites): I Drowned Squire, II Bell Wraith, III The Weeping Abbot, IV Lantern Hag, V Grave Choir, VI The Drowned King. Line: "The bells still ring below." Its arena is new art (`docs/pixellab-scenes.md`, 216 × 116); until then, the mock's tinted stand-in.

**Signature skill: Toll** (name is a placeholder). When it fires, one habit is marked each day until the boss dies. The marked habit is shown only in the boss modal. Toll's popup states the rule plainly.

| Marked habit | Effect |
|---|---|
| Daily good habit | Checked: deals 2×. Missed: its hit at day's end is 2×. |
| Bad habit | Resisted: its damage to the boss is 2×. Given in: you take 2×. |
| Weekly | In the pool only if the player has no dailies. Checked that day: deals 2×. Marked on the week's last day and missed: you take 2×. |

- **(my call)** A weekly already done this week can't be marked, since it couldn't be checked again.
- **(my call)** On the day Toll fires, the mark goes on a habit not yet checked today. If all are checked, the first mark comes the next day.
- A new mark is picked each day at rollover.

**Themed set:** Doom, Wounds, Sever. Undying was removed, and Rend and Ravage are left out so a Crypt boss never adds an instant HP hit on top of Doom.
- **Doom:** takes 50% of current HP in 3 days, unless the boss dies first.
- **Wounds:** healing halved for 2 days.
- **Sever:** no item lifesteal for 2 days.

The usual blockers still apply (Aegis blocks Wounds, Omen Hourglass halves Doom, Coin of Fate's 50% fail). A newer player meets Doom long before boss 20. That's safe: HP hits floor at 1 HP, so Doom can't kill on its own.

**Relic: a bell** (name is a placeholder). The same daily mark, from the same pool, at 2× with no downside, shown in the boss modal. It works in normal play. Worn inside the Crypt, there is still one mark, and the bell removes Toll's downside: the mark deals 2×, and missing it or giving in hits normally. Rough value: with 6 daily habits about +17% damage a day; bigger for players with only 2–3 habits. Check that in the sim before changing the multiplier.

## 8. Screens (from the approved mock)

`docs/mockups/dungeons-2.html` is the reference for every screen: the list (doorway cards with open, cleared, buy and locked states), the enter screen, the in-dungeon sheet, the clear screen and the fall screen. Key rules:
- **Ledger rows:** numeral, sprite, name ("???" until seen), reward sockets, and gold on the far right. Row V has the epic socket; row VI has the skin socket and the relic socket.
- **Beaten rows:** a brass ✓ replaces the numeral, the name is struck through, the sprite shows at 60%, and a brass ✓ sits by the gold. Inside a run (the sheet and fall screens), gold and rewards not yet reached are dimmed.
- **Clear rewards card:** the relic shown the way the shop draws it, then Guaranteed Epic, Exclusive Arena Skin ("Owned" once cleared), and the gold total. In the sheet the gold counts up ("1,060 / 3,420 Gold").
- **Buttons by job:** silver for free main actions, midnight for the one purchase, stone for second choices, crimson for the confirm Leave.
- **No waiting-boss card** anywhere.

## 9. Code it touches

- `src/game-engine/bossSkills.ts` and `TUNING.BOSS_SKILLS`: Toll, the fixed per-dungeon skill table, effect text.
- `src/game-engine/combat.ts` and the rollover: the 2× mark on hits and misses.
- `src/game-engine/constants/economy.ts`: `bossGold`, `DUNGEON_GEMS`, `REVIVE_GEMS`, `DEATH_SETBACK`.
- `src/game-engine/items.ts` and `constants/itemCatalog.ts`: the bell relic, the epic and relic drops (no duplicates), and dungeon relics kept out of the weekly stock until found.
- `src/game-engine/skins.ts`: the Crypt arena skin.
- The account and character stores: dungeons bought, and per dungeon which bosses have been beaten and whether it's been cleared (account-level); the active run (which dungeon, which boss, the waiting boss).
- New UI: the castle button, the dungeon list, the enter, clear and fall screens, the in-dungeon sheet, the stage marker. Reuse `DeathScreen.vue` for the fall.

## 10. Still to decide (the user's)

- **Boss III art:** The Weeping Abbot uses the old `hooded` sprite, which is the old online art. Replace it with new art.
- **The Crypt's relic:** name, art and stats aren't final. The user may not like the bell theme. The effect (the Toll mark, 2×, no downside) stays.
- **Names:** "Toll" is a placeholder.
- **The Crypt's arena:** new art, plus its arena skin.

## 11. Left to the builder

- How the dungeon run and waiting boss are stored, and save conversion for old saves.
- How the stage marker and the lit castle fit the current pinned stage and Focus strip.
