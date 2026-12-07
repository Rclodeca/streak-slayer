# More true and mixed items (2026-12-06)

## Why

The user felt Ranger was weaker in playtesting, though it kept up with levels and prestige. `npm run sim` agrees on the totals: median boss kills by day 30/60/180 are within noise of Warrior and Mage at 5 and 10 habits. The likely cause of the feel is drops. Drops aren't class-weighted, and the catalog had 20 physical, 19 magic, 9 true and 5 mixed damage items. A Ranger sees a useful true drop far less often than a Warrior or Mage sees its main stat, and a physical or magic item boosts only half of a Ranger's skills.

## Goals, non-goals

- Goal: more drops that help a Ranger, mainly items that pair true with another type, without raising Ranger's total power (the sim says it's fine).
- Goal: true items stay rarer than physical and magic (10 vs 20/19 after this).
- Non-goal: Ranger base stat or level-scaling buffs (rejected: the sim shows no gap).
- Non-goal: names and art. These are picked last, after the stats, from the November Pixellab item pool if it has fits (no new paid run without a yes).
- Out of scope here, still open from the same session: the boss retune after the rank-progress rework (new ranks make runs ~10–15% faster: decent 5-habit prestige day 31 vs 35) and the practice-dummy first boss tutorial.

## Approaches

- A. Buff Ranger's stats (base or per level). Rejected: the sim shows no total-power gap.
- B. Only add true items. Rejected: the user wants true to stay rare.
- C. **Picked:** one more pure true rare, plus mixed items, most of which carry true. Physical + magic items are still in the mix by the user's call.

## The items

Placeholder ids until names are picked. True numbers follow the 1.5× true rule (`project-true-damage-pass`).

| # | Rarity | Kind | Stats | Effect |
|---|---|---|---|---|
| 1 | Uncommon | Physical + True | Physical +8%, True +12% | — |
| 2 | Uncommon | Magic + True | Magic +8%, True +12%, Crit +5% | — |
| 3 | Uncommon | Physical + Magic | Physical +8%, Magic +8% | — |
| 4 | Rare | Physical + True | Physical +18%, True +25%, Lifesteal +1% | — |
| 5 | Rare | Physical + Magic | Physical +18%, Magic +18%, Crit +8% | — |
| 6 | Epic | All three | Physical +25%, Magic +25%, True +35% | The first hit of each type each day deals +50%. |
| 7 | Rare | True | True +38%, Healing +5%, EXP +5% | — |

**Chaos Blade** (rare): Physical +15%, Magic +15% → Physical +20%, Magic +20%.

Resulting damage-item counts (common/uncommon/rare/epic/relic):

- Physical: 2/4/8/3/3 = 20
- Magic: 2/3/7/4/3 = 19
- True: 1/1/4/2/2 = 10
- Mixed: 1/3/4/1/2 = 11

## The epic's effect

- "The first hit of each type each day deals +50%." Types are physical, magic and true. Heal skills don't count.
- Built like Starfall (`starfallReady` / `stampEffectDay` in `itemEffects.ts`): a per-type day stamp on the character. The first damaging hit of a type on a day gets ×1.5 and stamps that type for the day.
- The multiplier tuning goes in the item-effect constants beside the others.

## Builder's calls (flagged)

- Whether forced hits (Overdrive and the like) and quests count as "a hit of that type". Follow whatever Starfall does.
- How the new items enter the shop stock and drop pool: they should join automatically by rarity, like any catalog item. Check this.
- Chaos Blade's buff should reach owned copies through the catalog. If item stats are copied into saves anywhere, migrate them.
- Keep `items.spec.ts`'s item-rule checks passing (for example the majority-survivability check on physical items).
- After the build: regenerate `docs/mockups/item-catalog.html`, and run `npm run sim` once per class to confirm Ranger didn't jump ahead.
