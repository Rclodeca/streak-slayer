# Antidote, Potion Prices, Crit Nerf Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Price the gold potions in kills of gold, halve the Crit Potion, and add an Antidote that clears the hero's harmful effects.

**Architecture:** `tonicPrice` in `constants/economy.ts` takes the potion and the current boss index (like `pouchGold`); `supplies.ts` threads `bossIndex` through `tonicState`/`buyTonic` and gains the Antidote's rule; `useShop` passes `bossStore.boss.index`. The sim's run pays the same engine price.

**Tech Stack:** Vue 3, Pinia, TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-antidote-potion-prices-design.md`

## Global Constraints

- Price = share × `bossGold(bossIndex)`, rounded with `roundPrice` (nearest 5), never under 60.
- Shares: draught 0.5, heal 0.5, crit 0.5, antidote 1.
- `CRIT_BOOST_BONUS` = 0.1 (days stay 3). A running boost keeps the bonus stored on it.
- Antidote clears `wounds`, `blind`, `sever`, `sunder` from `statusEffects` and `character.poison`; never `critBoost`, `healBoost`, `expBoost`.
- Antidote row: one per 3-day window like every potion; status `clean` (label "Nothing to cure") when nothing harmful is active.
- Stage only this plan's files (other sessions edit the repo live).

## Review Focus

- A stale Wounds/Blind/Sever/Sunder entry (expired but still in `statusEffects`) must read as `clean`, not curable: the active* helpers are lazy.
- Poison alone (no status effects) must make the Antidote buyable.
- A running Crit/Mending/EXP boost must survive the Antidote.
- At boss 1 the floor holds: every gold potion is 60.
- A fallen hero can't buy it (`standing`), as with every potion.

---

### Task 1: Kill-based gold potion prices + Crit nerf

**Files:**
- Modify: `src/game-engine/constants/economy.ts` (`TONIC_GOLD`, `tonicPrice`)
- Modify: `src/game-engine/supplies.ts` (`tonicState`, `buyTonic` gain `bossIndex`)
- Modify: `src/game-engine/constants/tuning.ts` (`CRIT_BOOST_BONUS: 0.1`)
- Modify: `src/composables/useShop.ts` (pass `useBossStore().boss.index`)
- Modify: `scripts/sim/runner.ts`, `scripts/sim/economy/prices.ts` (comment: `supplies.health` is now the floor)
- Test: `src/game-engine/supplies.spec.ts`, `src/game-engine/economy.spec.ts`

**Interfaces:**
- Produces: `export const TONIC_KILLS: Record<GoldTonicId, number>`, `export const TONIC_FLOOR = 60`, `export type GoldTonicId = Exclude<TonicId, keyof typeof GEM_POTION_PRICES>`, `tonicPrice(id: GoldTonicId, bossIndex: number): number`; `tonicState(character, id, dayKey, gems, bossIndex)`, `buyTonic(character, id, dayKey, gems, bossIndex)`.

- [ ] **Step 1: Tests** in `economy.spec.ts` replace "a potion is 60 gold": `tonicPrice('draught', 1)` = 60 (floor), `tonicPrice('draught', 15)` = 95, `tonicPrice('crit', 15)` = 95, `tonicPrice('heal', 50)` = 270. In `supplies.spec.ts`: every call gains a boss index (1 unless the test is about price); the "costs 60 at prestige" test becomes "prices follow the boss, not the prestige": at boss 15, prestige 0 and 3 both read 95 for draught and crit, and buying takes 95. Crit effect text reads `+10% crit chance for 3 days.`
- [ ] **Step 2:** Run `npx vitest run src/game-engine/supplies.spec.ts src/game-engine/economy.spec.ts`; expect FAIL (signature/values).
- [ ] **Step 3: Implement** the Interfaces above; `useShop.tonic`/`buyTonic` pass `bossStore.boss.index`; the sim runner pays `Math.max(PRICES.supplies.health, tonicPrice('draught', boss.index))`.
- [ ] **Step 4:** Run `npx vitest run` and `npx vue-tsc --noEmit`; expect PASS (fix any shop spec that hard-codes 60).
- [ ] **Step 5: Commit** "Potions: gold potions priced in kills of gold (min 60); Crit Potion +10%".

### Task 2: Antidote

**Files:**
- Modify: `src/game-engine/types.ts` (`TonicId` gains `'antidote'`)
- Modify: `src/game-engine/supplies.ts` (def, `clean` status, cure)
- Modify: `src/composables/useShop.ts` (`TONIC_DONE.antidote` → `'Cured'`, `TONIC_TONES.antidote` → `'var(--icon-violet)'`)
- Modify: `src/components/shop/ShopSupplies.vue` (`clean` → label `'Nothing to cure'`)
- Modify: `scripts/item-art/picks.json` (`"antidote": { "tile": "Q54", "name": "Antidote", "icon": "potions/antidote" }`), then `npm run item-art` → `public/sprites/potions/antidote.png`
- Test: `src/game-engine/supplies.spec.ts`

**Interfaces:**
- Consumes: Task 1's `tonicPrice`, `bossIndex` params.
- Produces: `heroAfflicted(character: Character, dayKey: string): boolean`, `cureAfflictions(character: Character): Character` (exported from supplies.ts); `TONIC_DEFS` entry `{ id: 'antidote', name: 'Antidote', effect: 'Clears Wounds, Blind, Sever, Sunder and poison.', art: 'potions/antidote' }` placed after the Mending Potion.

- [ ] **Step 1: Tests** (`describe('the Antidote')`): `clean` with nothing on; `clean` with a Wounds applied 3 days ago (expired); `buy` with poison only; buying with wounds+blind+sever+sunder+poison+a critBoost leaves only the critBoost, no `poison`, gold down by `tonicPrice('antidote', 15)` (= 190), then `out` for the window; null for a fallen hero.
- [ ] **Step 2:** Run the spec; expect FAIL.
- [ ] **Step 3: Implement**: `heroAfflicted` uses `activeWoundsEffect`, `activeBlind`, `activeSever`, `activeSunder`, `heroPoisoned`; `tonicState` returns `clean` for the antidote when not afflicted; `buyTonic` applies `cureAfflictions`.
- [ ] **Step 4:** `npm run item-art`; check `git status` shows only `public/sprites/potions/antidote*.png` new. Run `npx vitest run` and `npx vue-tsc --noEmit`; expect PASS.
- [ ] **Step 5: Commit** "Antidote: a gold potion that clears the hero's harmful effects".
