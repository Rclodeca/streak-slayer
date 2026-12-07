# Practice dummy (the tutorial first boss)

Approved in chat 2026-12-06. A small change: this is the conversation written down.

## Why

A new player's first fight should teach the loop without risk: check a habit, the boss falls, you level up, and level 2 opens Tasks. Then the Tasks tab teaches the second way to earn EXP.

## The dummy

- A brand-new save's first boss is a **Practice Dummy**, before Boss #1. It shows no number; the boss after it is #1, the same as a new save's first boss today, so the difficulty curve doesn't move.
- 50 HP, 0 attack, 0 armor, 0 magic resist, no lifesteal, no skills. Any check of a habit kills it, whatever the roll or damage type (a heal skill too), so it always dies in one hit.
- The kill gives exactly the EXP left to level 2. No gold, no item drop, no on-kill heals. The usual level-up popup shows, with its Tasks unlock card.
- Only a fresh save starts with it. Prestige and death never bring it back; existing saves never see it.
- Art: Pixellab run `assets/pixellab/2026-12-06-practice-dummy/` tile 10, mirrored to face left (the `npm run boss-art` default), built to `public/sprites/bosses/dummy/1.png`.

## The Tasks tutorial

- While Tasks is open and the new task hint is unseen, the phone's Tasks tab wears the small "new" dot the Shop and Talents tabs use.
- The first time Tasks is on screen with no popup up, a SpotlightHint (the "Start here" style) lights the + button:
  - **Swear a task** / Add something you need to do. / *Done by its deadline, it gives EXP.* / [Got it]
- Tapping the lit + opens the New task form. Either way the hint is seen once and never again (hintStore, its own localStorage key).
- On a computer there's no tab bar and no dot; the hint shows when the Tasks section opens.
- A save whose hints were stored before this hint existed counts it as seen when Tasks is already open on load.

## Approaches

- **Chosen: a flagged boss (`dummy: true`) at power index 1.** Every formula read from the boss index (purse, trials, vault, shown HP) stays exactly as for boss 1; only naming, the sprite, the hit and the kill branch on the flag.
- Index 0: the kill path's `index + 1` would make the next boss 1 for free, but every other formula would meet a boss 0 it was never written for.
- A new personality: every `Record<Personality, …>` table (weights, names, families, multipliers) would need a dummy entry it never uses.

## Left to the builder

The exact placement of the dummy branch in the engine and the shared popup-blocker list the hints wait on.
