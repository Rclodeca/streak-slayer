# Antidote, potion prices, Crit Potion nerf (short design)

2026-12-09. A small change: one new Supplies potion, the gold potions' prices, and the Crit Potion's bonus.

## Why
- Late bosses (and the Venom Hollow) put debuffs on the hero, and nothing in the shop answers them.
- The gold potions cost a flat 60, set at about a third of a day's gold in climb I. Gold a day roughly doubles by climb V, so by then they cost next to nothing.
- +20% crit for 3 days is about +20% damage for 3 days, too strong for a cheap potion.

## What gets built
1. **Antidote**, a new gold potion on the Supplies list, after the Mending Potion.
   - Clears every harmful effect on the hero: Wounds, Blind, Sever, Sunder (in `statusEffects`) and Venom's poison (`character.poison`).
   - Leaves the boosts alone (Crit, Mending, EXP potions share the `statusEffects` list).
   - Follows the potion rules: one per 3-day window, used at once, and greyed out with "Nothing to cure" while nothing harmful is on the hero (as the Health Potion shows "Full health").
   - Art: potions pool 2026-11-14, tile 54 (purple square bottle, cork), built to `public/sprites/potions/antidote.png` via `npm run item-art` (picks.json `potions`, folder Q).
2. **Gold potion prices in kills of gold**: price = share × `bossGold(current boss)`, rounded to 5, never under 60.
   | Potion | Share of a kill |
   |---|---|
   | Health | 0.5 |
   | Mending | 0.5 |
   | Crit | 0.5 (my call: was 0.75 at +20%; the nerf halves it, so it sits with Mending) |
   | Antidote | 1 |
3. **Crit Potion: +10% crit** for 3 days (was +20%). A boost already running keeps its +20% until it runs out.

## Approaches considered
- **Kills of gold (picked):** tracks income through every climb, like the Gold Pouch, daily purse and trial gold already do. Breaks the rework's "gold prices are fixed" rule, for potions only; gear, slots and upgrades stay fixed.
- **Higher fixed prices (rejected):** simpler, keeps the rule, but drifts cheap again in later climbs.
- **Steps by prestige rank (rejected):** too coarse; income also rises within a climb.

## Evidence
Economy sim, 5 seeds, free player, Health Potion only, 0.5 kills: about 160–235 gold a potion in climbs II–V (about half a day's gold), 2–6% of each climb's gold, one missed potion in 5 runs in each of climbs II and III (the goal is none). Accepted by the user; 0.4 is the fallback if misses matter later. Crit, Mending and the antidote are not simmed.

## Left to the builder
- The sim's potion price (`scripts/sim/economy/prices.ts`, `runner.ts`) follows the new rule, so later sims match the game.
- Antidote effect text, short and plain per the UI text rules, e.g. "Clears every harmful effect." (exact words open).
- Tests: the antidote clears each debuff and poison, keeps boosts, the "Nothing to cure" state, prices at a few boss numbers and the 60 floor.
