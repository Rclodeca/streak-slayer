# More True and Mixed Items Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add six stat items and one epic with a new "first hit of each type" effect, and buff Chaos Blade, so a Ranger sees more drops that help it.

**Architecture:** Items are rows in `src/game-engine/constants/itemCatalog.ts`. Stats are read live from the catalog by id (`itemBonusPercent`), and drops and the shop draw from the whole catalog, so new rows need no other wiring. The epic's effect copies Starfall's once-a-day pattern: a per-type day stamp in `Character.effectDayKeys`, read in `effectDamageMultiplier` and stamped in `completeHabit`.

**Tech Stack:** TypeScript, Vitest, vite-node (sim and catalog page scripts).

**Spec:** `docs/superpowers/specs/2026-12-06-mixed-true-items-design.md`

## Global Constraints

- Stats exactly as the spec's table. Damage, healing, lifesteal and EXP bonuses are percent only.
- Names and art were picked by the user on 2026-12-06 (`docs/mockups/new-items-art.html`), all from the existing Pixellab pool, so there's no new run. Each item's icon is `items/<id>`, built from its tile by `npm run item-art` (`scripts/item-art/picks.json`).

  | id | name | tile |
  |---|---|---|
  | `physical-true-uncommon` | Tracker's Knife | W19 |
  | `magic-true-uncommon` | Glintwood Spear | G12 |
  | `physical-magic-uncommon` | Runed Maul | W55 |
  | `physical-true-rare` | Bloodfletch Bow | B64 |
  | `physical-magic-rare` | Arcblade | W31 |
  | `true-sustain-rare` | Royal Dagger | G34 |
  | `prism-epic` | Trinity Staff | E16 |
- Push only when the user asks (push = deploy to the live site).
- Other sessions edit this repo live: stage only this plan's hunks (`git add -p` when a file has other changes).

## Review Focus

- **A heal skill is used first on a day.** The effect must not stamp anything, and the first physical/magic/true hit afterwards still gets ×1.5. Pinned in Task 2's itemEffects test.
- **Yesterday's stamp.** A type stamped on an earlier day key gets ×1.5 again today. Pinned in Task 2.
- **An Overdrive use as the day's first hit of a type.** It counts and stamps, as Starfall does, since Overdrive goes through `completeHabit`. Pinned in Task 2's combat test.
- **The stats modal's damage breakdown** (`combat.ts:141`) calls `effectDamageMultiplier`. It should show the ×1.5 while the type is unstamped, and nothing after. No code needed; check it by eye in Task 3.
- **Unequipping the epic mid-day** leaves its stamps behind. They're harmless: with no effect equipped, the stamps are never read. No test.

---

### Task 1: Six stat items and the Chaos Blade buff

**Files:**
- Modify: `src/game-engine/constants/itemCatalog.ts` (new rows near the true-damage block and the hybrid block; Chaos Blade at line 43)
- Test: `src/game-engine/items.spec.ts:52-58,75-82`, `src/game-engine/shop.spec.ts:393`

**Interfaces:**
- Produces: item ids `physical-true-uncommon`, `magic-true-uncommon`, `physical-magic-uncommon`, `physical-true-rare`, `physical-magic-rare`, `true-sustain-rare`.

- [ ] **Step 1: Update the catalog tests to the new counts**

In `items.spec.ts`:
- Rename the count test to `'has 100 items with unique ids: 16 common, 20 uncommon, 31 rare, 16 epic, 17 relics'`.
- Lengths become 100, and the rarity counts `[16, 20, 31, 16, 17]`.
- The hybrid test becomes `'has at most 5 physical+magic hybrids and at most 2 armor+magicResist items'`, with `toBeLessThanOrEqual(5)`. The user approved more hybrids on 2026-12-06.
- Add to the `ITEM_CATALOG` describe:

```ts
it('gives the 2026-12-06 mixed and true items their stats, and Chaos Blade 20/20', () => {
  const stats = (id: string) => Object.fromEntries(ITEM_CATALOG.find((i) => i.id === id)!.bonuses.map((b) => [b.stat, b.percent]));
  expect(stats('physical-true-uncommon')).toEqual({ physicalDamage: 8, trueDamage: 12 });
  expect(stats('magic-true-uncommon')).toEqual({ magicDamage: 8, trueDamage: 12, critChance: 5 });
  expect(stats('physical-magic-uncommon')).toEqual({ physicalDamage: 8, magicDamage: 8 });
  expect(stats('physical-true-rare')).toEqual({ physicalDamage: 18, trueDamage: 25, lifesteal: 1 });
  expect(stats('physical-magic-rare')).toEqual({ physicalDamage: 18, magicDamage: 18, critChance: 8 });
  expect(stats('true-sustain-rare')).toEqual({ trueDamage: 38, healing: 5, expGain: 5 });
  expect(stats('chaos-blade')).toEqual({ physicalDamage: 20, magicDamage: 20 });
});
```

In `shop.spec.ts:393`, `toHaveLength(94)` becomes 100.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/game-engine/items.spec.ts src/game-engine/shop.spec.ts`
Expected: FAIL on the count, the shop length and the new stats test.

- [ ] **Step 3: Build the seven sprites**

Add the seven entries to `picks.json` `items`, in the existing entry shape (`tile`, `name`, `oldName` = `name`, `renamed: false`, `rarity`, `icon: "items/<id>"`, `approvedByClick: true`), with the tiles from Global Constraints. The epic goes in now too, so Task 2 needs no art step. Update `_about`'s "94 catalog items" to 101.
Run: `npm run item-art`
Expected: seven new 32x32 files in `public/sprites/items/`. The edge-touch list may name the knife or the spear, which is fine for blades and polearms.

- [ ] **Step 4: Add the six rows and buff Chaos Blade**

Each row follows the existing row shape (`type: 'equipment'`, no `effect`), with the name from Global Constraints and `icon: 'items/<id>'`.

Chaos Blade's bonuses become 20/20. Update the hybrid block's comment ("The only two physical+magic hybrids…"), since it's no longer true.

- [ ] **Step 5: Run the whole suite**

Run: `npx vitest run`
Expected: PASS. A drop or shop snapshot test can shift because the pool grew. Re-capture those only if the change is the pool size, and say which ones. The two `HabitList.spec` hint tests are known to flake, so rerun them before treating a failure as real.

- [ ] **Step 6: Commit**

```bash
git add src/game-engine/constants/itemCatalog.ts src/game-engine/items.spec.ts src/game-engine/shop.spec.ts scripts/item-art/picks.json public/sprites/items/ docs/superpowers/specs/2026-12-06-mixed-true-items-design.md docs/superpowers/plans/2026-12-06-mixed-true-items.md docs/mockups/new-items-art.html docs/mockups/new-items-compare.html
git commit -m "Six mixed and true items for Ranger drops (Tracker's Knife, Glintwood Spear, Runed Maul, Bloodfletch Bow, Arcblade, Royal Dagger); Chaos Blade 20/20"
```

### Task 2: The all-types epic and its effect

**Files:**
- Modify: `src/game-engine/items.ts:33-61` (`ItemEffectId`), `src/game-engine/types.ts:127` (`effectDayKeys`), `src/game-engine/constants/tuning.ts:434` (`ITEM_EFFECTS`), `src/game-engine/itemEffects.ts`, `src/game-engine/combat.ts:300-337`, `src/game-engine/constants/itemCatalog.ts`
- Test: `src/game-engine/itemEffects.spec.ts`, `src/game-engine/combat.spec.ts` (beside the Starfall test, line 1520), `src/game-engine/items.spec.ts`, `src/game-engine/shop.spec.ts`

**Interfaces:**
- Consumes: `effectUsedToday`, `stampEffectDay` (`itemEffects.ts`).
- Produces:
  - `ItemEffectId` gains `'prism'`.
  - `effectDayKeys` gains `prismPhysical?`, `prismMagic?` and `prismTrue?` (strings).
  - `TUNING.ITEM_EFFECTS.PRISM_FIRST_HIT_MULTIPLIER = 1.5`.
  - `prismReady(character: Character, habit: Habit, currentDayKey: string): boolean` and `stampPrism(character: Character, habit: Habit, currentDayKey: string): Character`, exported from `itemEffects.ts`.
  - The item id `prism-epic`.

- [ ] **Step 1: Write the failing tests**

`itemEffects.spec.ts`:

```ts
describe('Prism', () => {
  const c = makeCharacter({ equippedItemIds: ['prism-epic'] });
  it('makes the first hit of each damage type each day ×1.5', () => {
    for (const damageType of ['physical', 'magic', 'trueDamage'] as const) {
      expect(effectDamageMultiplier(c, makeHabit({ damageType }), makeBoss(), DAY_KEY)).toBeCloseTo(E.PRISM_FIRST_HIT_MULTIPLIER, 10);
    }
    const physicalDone = { ...c, effectDayKeys: { prismPhysical: DAY_KEY } };
    expect(effectDamageMultiplier(physicalDone, makeHabit({ damageType: 'physical' }), makeBoss(), DAY_KEY)).toBe(1);
    expect(effectDamageMultiplier(physicalDone, makeHabit({ damageType: 'magic' }), makeBoss(), DAY_KEY)).toBeCloseTo(E.PRISM_FIRST_HIT_MULTIPLIER, 10);
    const yesterday = { ...c, effectDayKeys: { prismPhysical: '2025-12-31' } };
    expect(effectDamageMultiplier(yesterday, makeHabit({ damageType: 'physical' }), makeBoss(), DAY_KEY)).toBeCloseTo(E.PRISM_FIRST_HIT_MULTIPLIER, 10);
  });
  it('never fires on, or is stamped by, a heal skill, or without the item', () => {
    const heal = makeHabit({ damageType: 'healing' });
    expect(prismReady(c, heal, DAY_KEY)).toBe(false);
    expect(stampPrism(c, heal, DAY_KEY)).toBe(c);
    expect(prismReady(makeCharacter(), makeHabit({ damageType: 'physical' }), DAY_KEY)).toBe(false);
  });
});
```

Use the spec file's own helpers. Add `prismReady` and `stampPrism` to its import, and use its existing `E` / `makeBoss` / `makeHabit` (add them if the file names them differently).

`combat.spec.ts`, beside the Starfall test:

```ts
it('Prism hits ×1.5 on the first physical hit of the day, stamps it, and a magic hit after still gets it', () => {
  const first = hit(['prism-epic'], { damageType: 'physical' }, { playerHasHit: true });
  expect(first.character.effectDayKeys?.prismPhysical).toBe(DAY_KEY);
  const second = completeHabit(first.character, makeHabit({ damageType: 'physical' }), [makeHabit({ damageType: 'physical' })], first.boss, DAY_KEY, noCritRng);
  expect((first.damageDealt ?? 0) / (second.damageDealt ?? 0)).toBeCloseTo(E.PRISM_FIRST_HIT_MULTIPLIER, 6);
  expect(second.character.effectDayKeys?.prismPhysical).toBe(DAY_KEY);
  const magic = completeHabit(second.character, makeHabit({ damageType: 'magic' }), [makeHabit({ damageType: 'magic' })], second.boss, DAY_KEY, noCritRng);
  expect(magic.character.effectDayKeys?.prismMagic).toBe(DAY_KEY);
});

it('Prism counts an Overdrive use as the first hit of its type', () => {
  // Build with the file's Overdrive helper (the isOverdriveUse path at combat.ts:374), on a character wearing prism-epic:
  // after the use, effectDayKeys.prismPhysical === DAY_KEY.
});
```

The Overdrive test's body is the implementer's to write with the file's existing Overdrive call. The assertion is the stamp.

`items.spec.ts`: the counts become 101, with `[16, 20, 31, 17, 17]`, and hybrids at most 6. Add:

```ts
expect(stats('prism-epic')).toEqual({ physicalDamage: 25, magicDamage: 25, trueDamage: 35 });
```

`shop.spec.ts:393` becomes 101.

- [ ] **Step 2: Run them to see them fail**

Run: `npx vitest run src/game-engine/itemEffects.spec.ts src/game-engine/combat.spec.ts src/game-engine/items.spec.ts src/game-engine/shop.spec.ts`
Expected: FAIL (`prismReady` is missing, `prism-epic` is missing, and the counts are off).

- [ ] **Step 3: Implement**

- `types.ts`: add the three keys to `effectDayKeys`, and extend its comment ("…Prism's first hit of each type").
- `tuning.ts`: add `PRISM_FIRST_HIT_MULTIPLIER: 1.5` to `ITEM_EFFECTS`.
- `items.ts`: add `'prism'` to `ItemEffectId`.
- `itemEffects.ts`:
  - A private map `{ physical: 'prismPhysical', magic: 'prismMagic', trueDamage: 'prismTrue' }` from damage type to day key.
  - `prismReady`: true when the habit's type is in the map, the effect is equipped, and that key isn't used today.
  - `stampPrism`: stamps through `stampEffectDay` when `prismReady`, and returns the same object otherwise.
  - `effectDamageMultiplier`: `if (prismReady(...)) multiplier *= E.PRISM_FIRST_HIT_MULTIPLIER`. Add Prism to its doc comment.
- `combat.ts`: in `completeHabit`'s damage path, run the stamp chain as `stampPrism(starfall-stamped character, habit, currentDayKey)` before `bumpCritStreak`. The healing path returns earlier and never stamps.
- `itemCatalog.ts`: add the `prism-epic` row with name `Trinity Staff`, icon `items/prism-epic` (built in Task 1), bonuses 25/25/35, `effect: 'prism'`, `effectText: 'The first hit of each type each day deals +50%.'`.

- [ ] **Step 4: Run the whole suite**

Run: `npx vitest run`
Expected: PASS (see Task 1, Step 4, for the snapshot and flake notes).

- [ ] **Step 5: Commit**

```bash
git add src/game-engine/items.ts src/game-engine/types.ts src/game-engine/constants/tuning.ts src/game-engine/itemEffects.ts src/game-engine/combat.ts src/game-engine/constants/itemCatalog.ts src/game-engine/itemEffects.spec.ts src/game-engine/combat.spec.ts src/game-engine/items.spec.ts src/game-engine/shop.spec.ts
git commit -m "Trinity Staff epic: physical/magic/true 25/25/35, the first hit of each type each day deals +50%"
```

### Task 3: Catalog page and sim check

**Files:**
- Modify: `docs/mockups/item-catalog.html` (generated), `scripts/item-catalog-page.ts` (the damage filter from this session, if it's still uncommitted)

- [ ] **Step 1: Regenerate the catalog page**

Run: `npm run item-catalog-page`
Expected: `wrote 101 items to docs/mockups/item-catalog.html`. The damage filter's counts read True 10 and Mixed 11.

- [ ] **Step 2: Sim the three classes (capped)**

Run: `perl -e 'alarm 150; exec @ARGV' node <scratchpad>/kills.mjs "$PWD"` (this session's kills-by-day script; or `npm run sim -- --classes <c>` per class, each capped at 90s).
Expected: Ranger's kills by day 30/60/180 stay within about 5% of Mage. Report the table against this session's baseline. If Ranger jumps clearly ahead, stop and tell the user before changing any numbers.

- [ ] **Step 3: Look at the stats modal**

Use `npm run dev` with a debug-granted `prism-epic`. The damage breakdown should show the ×1.5 on an unused type and drop it after one hit.

- [ ] **Step 4: Commit**

```bash
git add docs/mockups/item-catalog.html scripts/item-catalog-page.ts
git commit -m "Item catalog page: damage-type filter row; regenerated with the new items"
```

Push only when the user asks.
