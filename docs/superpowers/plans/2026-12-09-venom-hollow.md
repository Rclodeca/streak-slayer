# The Venom Hollow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A second dungeon, the Venom Hollow (Venom signature, Widow's Fang relic), built on a new general signature system that Toll moves onto first.

**Architecture:** Each signature is one module in `src/game-engine/signatures/` implementing a shared `Signature` interface; a registry dispatches every hook (blow factor, hit factor, after-hit, refresh, day settle, modal tiles, popup line), so combat, the rollover and the screens never name a signature. One new day-settle step in `useCombatActions` (replacing the three bare `landDoom()` calls) judges the ended day with one shared perfect-day rule and runs Doom, the trial day-end and every signature's settle. Dungeons become pure data: signature id, relic id, and a per-slot skill layout.

**Tech Stack:** Vue 3, Pinia, TypeScript, Vitest (`npm run test:unit`), `vue-tsc -b` via `npm run build`, ESLint (`npm run lint`).

**Spec:** `docs/superpowers/specs/2026-12-08-venom-hollow-design.md` (builds on `docs/superpowers/specs/2026-12-07-dungeons-design.md`).

## Global Constraints

- The Crypt plays exactly as today. Existing Toll, bell and dungeon tests pass unchanged except for import paths.
- Venom: hero loses **10% of max HP** a day (`effectiveStat(character, 'health')`), never below 1 HP, no stacking; clears on a perfect day, the boss dying, or leaving/falling out of the dungeon.
- Fang: boss loses **20% of its max HP** a day, never below 1 HP, no stacking; set by a perfect day with the Fang worn; stays on that boss until it dies or is replaced even if the Fang comes off; can cross skill lines and the crossed skill fires through `resolveBreakpoints`.
- Perfect day: at least one habit due that day; every due good habit done; no bad habit checked. Due = every daily (good or bad) due that day; a weekly only on its week's last day.
- Copy (exact): Venom line `Hits poison you. A perfect day cures it.`; Fang effect text `A perfect day poisons the boss: 20% of its HP each day until it dies.`; Hollow line `Something waits in the silk.`; names `The Venom Hollow` (short `Hollow`), `Widow's Fang`, bosses `Thornback`, `Hollow Lurker`, `Ash Stalker`, `Banded Hunter`, `Fangmother`, `The Red Widow`.
- Terse UI text; no "you have" lines; no `localStorage` from components; tap targets ≥ 44px (no new buttons are planned).
- Other sessions edit this repo live: stage only this work's hunks (`git add -p` or explicit paths), never `git add -A`.

## Review Focus

1. **The rollover runs twice in a day** (app reopened, or the popup still up): Venom and the Fang must tick at most once per ended day. Test in Task 3.
2. **The hero is at 0 HP when the day settles** (fell, death screen up): no Venom tick, no Fang tick, no fired skill. Test in Task 3.
3. **The Fang's tick crosses two lines at once** (boss at 80%, lines at 75% and 65%, ticked to 60%): only the highest fires, the other is spent, as `resolveBreakpoints` does for a blow. Test in Task 6.
4. **Leaving, falling or clearing the Hollow while poisoned**: the poison is gone on the road boss and never ticks there. Test in Task 5.
5. **A save from before this work** (no `poison`, no `fangPoison`, no `settledDayKey`, `DungeonId` 'crypt' only): loads and plays with nothing set. Test in Task 3 (settle with all fields absent) and Task 7 (old account `dungeons` record without `hollow`).

---

## File map

- Create `src/game-engine/perfectDay.ts` (+ spec): the one perfect-day rule.
- Create `src/game-engine/signatures/index.ts`: `Signature` interface, registry, dispatch helpers.
- Move `src/game-engine/toll.ts` → `src/game-engine/signatures/toll.ts` (and `toll.spec.ts` beside it); add its `Signature` object.
- Create `src/game-engine/signatures/venom.ts` (+ spec): Venom and the Fang.
- Modify `src/game-engine/types.ts`, `constants/tuning.ts`, `constants/itemCatalog.ts`, `items.ts`, `bossSkills.ts`, `dungeons.ts`, `skins.ts`, `trials.ts`, `index.ts`.
- Modify `src/composables/useCombatActions.ts`, `useDailyRollover.ts`, `useMissedSkillsGate.ts`, `useQuestMissGate.ts`.
- Modify `src/components/boss/BossPanel.vue`, `BossSkillPopup.vue`, `src/components/ui/ActivityLog.vue`, `statIcons.ts`, `src/composables/useHeroStats.ts`, `src/store/activityLogStore.ts`, `src/components/boss/bossSprites.ts`.

---

### Task 1: One perfect-day rule

**Files:**
- Create: `src/game-engine/perfectDay.ts`, `src/game-engine/perfectDay.spec.ts`
- Modify: `src/game-engine/trials.ts:204-212` (`perfectDays` handler), `src/composables/useMissedSkillsGate.ts:120-150` (`acknowledge`), `src/game-engine/index.ts` (export)
- Test: `src/game-engine/trials.spec.ts`, `src/composables/useMissedSkillsGate.spec.ts` (create if absent)

**Interfaces:**
- Produces: `isPerfectDay(habits: Habit[], character: Character, endedDate: Date): boolean` in `perfectDay.ts`.

- [ ] **Step 1: Write the failing tests** in `perfectDay.spec.ts` (`ended` = a Wednesday, `sunday` = that week's last day per `weekDayKeys`):
  - `it('a day with every due daily done and no bad habit checked is perfect')`: two good dailies with `lastCompletedPeriodKey === dayKey(ended)` → `true`.
  - `it('one missed good daily breaks it')` → `false`.
  - `it('a checked bad habit breaks it')`: `character.lastBadCheckDayKey === dayKey(ended)` → `false`.
  - `it('bad habits alone count: resisting them all is perfect')`: only bad dailies, none checked → `true`.
  - `it('a weekly counts only on its week\'s last day')`: one good weekly not done, ended = Wednesday → `false` because nothing is due (no dailies); ended = Sunday, weekly done that week (`lastCompletedPeriodKey === periodKeyFor('weekly', sunday)`) → `true`; ended = Sunday, not done → `false`.
  - `it('nothing due is never perfect')`: only a set-day daily resting on `ended` → `false`.
  - `it('a habit made that day is not due')`: `createdDayKey === dayKey(ended)`, the only habit → `false`.
- [ ] **Step 2: Run** `npx vitest run src/game-engine/perfectDay.spec.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `isPerfectDay`.** Due = `isDueOn(h, endedDate)` and not created on that day; dailies always, weeklies only when `dailyPeriodKey(endedDate) === weekDayKeys(endedDate).at(-1)`. Good due habits must have `lastCompletedPeriodKey === periodKeyFor(h.period, endedDate)`; `character.lastBadCheckDayKey !== dayKey`; at least one due habit (good or bad).
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Point the trial at it.** In `trials.ts`, `perfectDays` keeps its `takenDayKey`/`lastDayKey` guards and computes `perfect = isPerfectDay(event.habits, character, event.endedDate)`. Add to `trials.spec.ts`: `it('Perfect days counts a bad-habits-only day with nothing given in')`, and run the existing Perfect days tests. Expected: all PASS.
- [ ] **Step 6: Corrected entries in the popup count.** In `acknowledge()`: a good habit whose miss is flipped to "I did this" is then stamped with `lastCompletedPeriodKey: periodKeyFor(habit.period, <date of item.dayKey>)` along with the existing `lastCheckedPeriodKey`; a bad habit flipped to given-in gets `recordBadCheck(character, item.dayKey)`. Test: `it('a miss flipped to done stamps the ended period as completed')` and `it('a bad habit flipped to given in records that day\'s bad check')`.
- [ ] **Step 7: Run** `npm run test:unit`. Expected: PASS.
- [ ] **Step 8: Commit** `perfectDay.ts`, its spec, the `trials.ts` and `useMissedSkillsGate.ts` hunks: `git commit -m "Perfect day: one rule for the trial and dungeons; corrected popup entries count"`.

### Task 2: The signature system, with Toll moved onto it

**Files:**
- Create: `src/game-engine/signatures/index.ts`
- Move: `src/game-engine/toll.ts` → `src/game-engine/signatures/toll.ts`; `src/game-engine/toll.spec.ts` → `src/game-engine/signatures/toll.spec.ts` (import paths only)
- Modify: `src/game-engine/dungeons.ts:20,36,62` (imports, `signature` type), `src/game-engine/index.ts`, `src/composables/useCombatActions.ts:286,438-446,523`, `src/composables/useDailyRollover.ts:139-140`, `src/components/boss/BossPanel.vue:63-74,143`, `src/components/boss/BossSkillPopup.vue:32,61-63`, `src/components/ui/ActivityLog.vue:208-210`
- Test: `src/game-engine/signatures/index.spec.ts`

**Interfaces:**
- Produces, in `signatures/index.ts`:
  ```ts
  export type SignatureId = 'toll' | 'venom';
  export interface SignatureTile { icon: StatIconName; label: string; value: string; note?: string }
  export interface SettleInput { character: Character; boss: Boss; habits: Habit[]; endedDayKey: string; perfect: boolean; rng: Rng }
  export interface SettleEvent { kind: 'poison-tick'; who: 'hero' | 'boss'; amount: number }
  export interface SettleResult { character: Character; boss: Boss; events: SettleEvent[]; fired?: FiredBossSkill }
  export interface Signature {
    id: SignatureId;
    /** The item effect of this signature's relic (its downside is cancelled while it's worn). */
    relic: ItemEffectId;
    name: string;                      // popup / log name, e.g. 'Toll'
    icon: StatIconName;
    line: string;                      // popup + log effect text
    dealt?(character: Character, boss: Boss, habitId: string, dayKey: string): number;   // blow factor, 1 when unaffected
    taken?(character: Character, boss: Boss, habitId: string, dayKey: string): number;   // hit factor, 1 when unaffected
    afterHit?(character: Character, boss: Boss, hitDayKey: string, damage: number): Character;
    refresh?(character: Character, boss: Boss, habits: Habit[], now: Date, rng: Rng): Character; // set up today's state (Toll's mark); same object back when nothing changed
    clear?(character: Character, boss: Boss): Character; // drop state nothing sources any more (Toll's marks, Venom's poison); same object back when nothing changed
    settle?(input: SettleInput): SettleResult;
    bossTiles?(character: Character, boss: Boss, habits: Habit[], dayKey: string): SignatureTile[];
    heroTiles?(character: Character, boss: Boss): SignatureTile[];
  }
  export const SIGNATURES: readonly Signature[];
  export function signatureById(id: SignatureId): Signature;
  /** Whether this boss's slot for `id` has fired and not failed. */
  export function signatureFired(boss: Boss, id: SignatureId): boolean;
  export function dealtFactor(character: Character, boss: Boss, habitId: string, dayKey: string): number; // product over SIGNATURES
  export function takenFactor(character: Character, boss: Boss, habitId: string, dayKey: string): number;
  export function afterHeroHit(character: Character, boss: Boss, hitDayKey: string, damage: number): Character;
  export function refreshSignatures(character: Character, boss: Boss, habits: Habit[], now: Date, rng: Rng): Character; // every refresh, then clearSignatures
  export function clearSignatures(character: Character, boss: Boss): Character;
  export function settleSignatures(input: SettleInput): SettleResult; // runs each in order, threading character/boss, concatenating events; keeps the first `fired`
  export function signatureBossTiles(character: Character, boss: Boss, habits: Habit[], dayKey: string): SignatureTile[];
  export function signatureHeroTiles(character: Character, boss: Boss): SignatureTile[];
  ```
  Every hook is called for every signature (relics work in normal play), so each signature checks its own `signatureFired` / `hasItemEffect` gates.
- Toll's object: `dealt`/`taken` from `markFactors`; `refresh` = `ensureMark`; `clear` = `clearMarksIfUnsourced`; `bossTiles` = today's mark (label `Toll` or the bell's name, as BossPanel does today); `line` = the current `bossSkillEffectText('toll')` string. `tollActive(boss)` becomes `signatureFired(boss, 'toll')`. `markFactors`, `ensureMark`, `markFor`, `markPool`, `clearMarksIfUnsourced`, `tollActive` stay exported so the moved spec passes unchanged.

- [ ] **Step 1: Write the failing test** `signatures/index.spec.ts`:
  - `it('dealtFactor is the Toll mark\'s 2x on the marked habit, 1 elsewhere')`.
  - `it('takenFactor is 2 under Toll and 1 with the bell worn')`.
  - `it('refreshSignatures and clearSignatures return the same character when nothing changes')` (`toBe`).
  - `it('every dungeon\'s signature is registered')`: `DUNGEONS.every((d) => signatureById(d.signature))`.
- [ ] **Step 2: Run** `npx vitest run src/game-engine/signatures`. Expected: FAIL, module not found.
- [ ] **Step 3: Move `toll.ts` and `toll.spec.ts`** with `git mv`, fix import paths, and add the Toll `Signature` object at the end of `signatures/toll.ts`.
- [ ] **Step 4: Write `signatures/index.ts`** with the interface and helpers above. `SIGNATURES = [toll]` for now.
- [ ] **Step 5: Swap the callers.** `useCombatActions`: blows use `dealtFactor`, misses use `takenFactor`, and `refreshMark` becomes `refreshSignatures` under the same name (`refreshMark` stays as the composable's exported name so callers don't change). `dungeons.ts` `outOfRun` and the next-boss step call `clearSignatures` in place of `clearMarksIfUnsourced`. `BossPanel.vue` builds its Toll tile from `signatureBossTiles`. `BossSkillPopup.vue` and `ActivityLog.vue` read name, icon and line from `signatureById` for any skill that is a signature id, with no `'toll'` case.
- [ ] **Step 6: Run** `npm run test:unit && npm run build`. Expected: PASS, including the moved `toll.spec.ts` and `dungeons.spec.ts`, unchanged.
- [ ] **Step 7: Commit** the moved files, `signatures/index.ts`, its spec, and the caller hunks: `git commit -m "Signatures: one plug-in system; Toll moves onto it unchanged"`.

### Task 3: The day-settle step

**Files:**
- Modify: `src/game-engine/types.ts` (`Character.settledDayKey?: string`), `src/composables/useCombatActions.ts:882-893` (`landDoom` → `settleDay`), `src/composables/useDailyRollover.ts:122-140`, `src/composables/useMissedSkillsGate.ts:149`, `src/composables/useQuestMissGate.ts:73`, `src/store/activityLogStore.ts` (new kind)
- Test: `src/composables/useCombatActions.spec.ts` (or the existing rollover spec; create `src/composables/settleDay.spec.ts` if neither has a Pinia harness)

**Interfaces:**
- Consumes: `isPerfectDay` (Task 1), `settleSignatures` (Task 2).
- Produces: `settleDay(todayKey?: string): void` exported from `useCombatActions()`, replacing `landDoom` at all three call sites. Log entry kind `{ kind: 'poison-tick'; who: 'hero' | 'boss'; amount: number }` in `activityLogStore.ts`.

- [ ] **Step 1: Write the failing tests:**
  - `it('settleDay lands Doom, then reports the ended day to the trials')`: Perfect days count goes up for a perfect ended day only after the missed-skills popup is acknowledged (queue a flipped miss and assert the count after `acknowledge()`).
  - `it('settleDay runs the signatures once per ended day')`: a stub signature registered for the test counts `settle` calls; calling `settleDay` twice for the same day → 1 call, and `character.settledDayKey` is the ended day.
  - `it('a fallen hero settles nothing')`: `currentHealth` 0 → no `settle` call, `settledDayKey` unchanged.
  - `it('a save with no settledDayKey settles once')`.
  - `it('a skill fired by a settle shows its popup and logs')`: the stub's `fired` → `showBossSkill` called and a `boss-skill` log entry.
- [ ] **Step 2: Run them.** Expected: FAIL (`settleDay` is not a function).
- [ ] **Step 3: Implement `settleDay`.** In this order: the existing Doom body; `reportTrial({ type: 'day-end', ... })`, moved here from `useDailyRollover` (with the same habits, quests and ended date); then, if the hero stands and `settledDayKey !== endedDayKey`, run `settleSignatures({ perfect: isPerfectDay(habits, character, endedDate), ... })`, write back character and boss, set `settledDayKey`, play a hurt for a hero tick (`playHit({ kind: 'hurt', ... })`), log each event as `poison-tick`, and route `fired` through `logBossSkill` + `showBossSkill`; last, `refreshMark()`. The ended day is the day before `todayKey`.
- [ ] **Step 4: Swap the three `landDoom()` calls** (rollover when nothing is pending, missed-skills `acknowledge`, quest-miss `acknowledge`) for `settleDay()`, and delete the rollover's own `reportTrial` day-end call.
- [ ] **Step 5: Run** `npm run test:unit`. Expected: PASS, including the existing Doom and trial tests.
- [ ] **Step 6: Commit:** `git commit -m "Day settle: Doom, trials and signatures run once the day's misses land"`.

### Task 4: Dungeon layouts as data

**Files:**
- Modify: `src/game-engine/dungeons.ts:25-71,85-98`, `src/game-engine/types.ts:444` (`DungeonId = 'crypt' | 'hollow'`)
- Test: `src/game-engine/dungeons.spec.ts`

**Interfaces:**
- Produces: `DungeonDef.signature: SignatureId`; `DungeonDef.layout: readonly (readonly Breakpoint[])[]`, which gives each slot I–VI its set-skill breakpoints after the signature's 75%. Crypt: `[[0.25],[0.25],[0.25],[0.5,0.25],[0.5,0.25],[0.5,0.25]]`. `dungeonSkills(def, slot, rng)` keeps its signature and reads `def.layout[slot]`.

- [ ] **Step 1: Write the failing test** `it('a dungeon\'s skills follow its layout')` with a test def whose layout is `[[0.25]]` for every slot: slot 4 → exactly `[0.75 signature, 0.25 set]`.
- [ ] **Step 2: Run it.** Expected: FAIL.
- [ ] **Step 3: Implement**, replacing the `slot < 3` rule with the layout. The rng calls must stay in the same order, so the Crypt's seeded tests are unchanged.
- [ ] **Step 4: Run** `npx vitest run src/game-engine/dungeons.spec.ts`. Expected: PASS, with the existing Crypt tests unchanged.
- [ ] **Step 5: Commit:** `git commit -m "Dungeons: skill layout per slot is data"`.

### Task 5: Venom

**Files:**
- Create: `src/game-engine/signatures/venom.ts`, `src/game-engine/signatures/venom.spec.ts`
- Modify: `src/game-engine/types.ts:441` (`BossSkillId` += `'venom'`; `Character.poison?: { sinceDayKey: string }`), `constants/tuning.ts:361` (`UNLOCK_INDEX.venom: Number.POSITIVE_INFINITY`; `BOSS_SKILLS.VENOM_PCT: 10`), `bossSkills.ts` (`applySkill` `'venom'` → `landed()`; `bossSkillEffectText('venom')` = the Venom line), `signatures/index.ts` (register it), `useCombatActions.ts` `landBossStrike` (call `afterHeroHit` with the hit's day: the recap's `hitCountDayKey` or today)
- Test: `venom.spec.ts`

**Interfaces:**
- Consumes: `Signature`, `signatureFired`, `SettleInput`/`SettleResult`.
- Produces: `venom: Signature`; `heroPoisoned(character: Character): boolean`.

- [ ] **Step 1: Write the failing tests** (a boss with `{ at: 0.75, skill: 'venom', spent: true, fired: true }`):
  - `it('a hit poisons once Venom has fired')`: `afterHeroHit(hero, venomBoss, 'D1', 50).poison` → `{ sinceDayKey: 'D1' }`.
  - `it('no poison before Venom fires, when it failed, or on a 0-damage hit')`.
  - `it('a second hit doesn\'t restack or move the day')`: already poisoned since D1, hit on D2 → still D1.
  - `it('the Fang worn cancels the poisoning')`: hero wearing `widows-fang` → no `poison`.
  - `it('ticks 10% of max HP at the end of the day after the hit')`: poisoned since D1; settle with ended D1 → no tick; ended D2 → `currentHealth` down by `0.1 * effectiveStat(hero, 'health')`, event `{ kind: 'poison-tick', who: 'hero', amount }`.
  - `it('never below 1 HP')`: hero at 5 HP of 1000 → 1 HP.
  - `it('a perfect day cures it without a tick')`.
  - In the composable spec: `it('a missed quest deadline poisons too')`, because `landBossStrike` is shared by misses, give-ins and quest misses.
  - `it('clear drops the poison once Venom isn\'t active')`: a road boss or the next unfired Hollow boss → `poison` gone (this covers boss death, leaving, falling and clearing, since all of them swap the boss and run `clearSignatures`).
- [ ] **Step 2: Run** `npx vitest run src/game-engine/signatures/venom.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `venom`**: `afterHit` (fired, damage > 0, Fang not worn, not already poisoned → `poison: { sinceDayKey: hitDayKey }`); `settle` (poisoned: if `perfect`, delete `poison`; else if `sinceDayKey < endedDayKey`, take `min(0.1 × max HP, currentHealth − 1)`); `clear` (drop `poison` when `!signatureFired(boss, 'venom')`); `heroTiles` (`{ icon: 'venom', label: 'Poisoned', value: '10%/day', note: 'A perfect day cures it.' }` while poisoned); `bossTiles` (`{ icon: 'venom', label: 'Venom', value: 'Active', note: <the Venom line> }` once fired); `name: 'Venom'`, `icon: 'venom'`, `relic: 'widows-fang'`.
- [ ] **Step 4: Run it**, then `npm run test:unit`. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -m "Venom: hits poison the hero, 10% a day, a perfect day cures it"`.

### Task 6: Widow's Fang

**Files:**
- Modify: `src/game-engine/items.ts:62` (`ItemEffectId` += `'widows-fang'`), `constants/itemCatalog.ts:130-131` (new relic beside the bell), `constants/tuning.ts` (`ITEM_EFFECTS.FANG_PCT: 20`), `types.ts` (`Boss.fangPoison?: { sinceDayKey: string }`), `signatures/venom.ts` (the Fang's settle and tiles live with Venom)
- Test: `src/game-engine/signatures/venom.spec.ts`

**Interfaces:**
- Consumes: `resolveBreakpoints(healthBefore, boss, character, dayKey, rng)` from `bossSkills.ts`.
- Produces: catalog item `{ id: 'widows-fang', name: "Widow's Fang", icon: 'items/vampiric-fang' (placeholder), type: 'equipment', rarity: 'relic', bonuses: [{ stat: 'trueDamage', percent: 25 }, { stat: 'health', percent: 20 }] (placeholder, the bell's budget), effect: 'widows-fang', effectText: 'A perfect day poisons the boss: 20% of its HP each day until it dies.', dungeon: true }`.

- [ ] **Step 1: Write the failing tests:**
  - `it('a perfect day with the Fang worn poisons the boss and ticks that same night')`: settle `perfect: true` → `boss.fangPoison` set, `health` down by `0.2 × maxHealth`, event `{ who: 'boss' }`.
  - `it('no Fang, no poison')`, and `it('a missed day doesn\'t poison')`.
  - `it('once poisoned it keeps ticking with the Fang off and on imperfect days')`.
  - `it('never below 1 HP, and Undying\'s floor holds')`.
  - `it('a tick that crosses a line fires that skill')`: boss at 80% with an unspent 75% slot → `fired.skill` is that slot's skill, slot `spent`/`fired`.
  - `it('a tick crossing two lines fires only the highest')`: boss at 80% with unspent slots at 0.75 and 0.65, ticked to 60% → the 0.75 slot fired, both spent.
  - `it('a new boss starts clean')`: a boss from `generateBoss` has no `fangPoison`.
  - `it('the Fang is a dungeon relic, never in the weekly stock')`: `DUNGEON_RELIC_IDS` includes it once Task 7 adds the Hollow (put this one in Task 7 if run in order).
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** in Venom's `settle`, after the hero part: if `perfect && hasItemEffect(character, 'widows-fang') && !boss.fangPoison`, set it; if `boss.fangPoison`, `ticked = { ...boss, health: max(1, health − 0.2 × maxHealth) }`, then `resolveBreakpoints(boss.health, ticked, character, endedDayKey, rng)` and return its `fired`. Add `bossTiles` `{ icon: 'venom', label: 'Poisoned', value: '20%/day', note: 'Until it dies' }` while `fangPoison` is set.
- [ ] **Step 4: Run** `npm run test:unit`. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -m "Widow's Fang: a perfect day poisons the boss, 20% a day until it dies"`.

### Task 7: The Venom Hollow entry

**Files:**
- Modify: `src/game-engine/dungeons.ts:46-71` (the entry), `src/game-engine/skins.ts:62-63` (skin), `src/components/boss/bossSprites.ts:30-45` (`ARENA_DROP` for `bosses/spider/1-6`: 8, like crypt)
- Test: `src/game-engine/dungeons.spec.ts`

**Interfaces:**
- Produces: `{ id: 'hollow', name: 'The Venom Hollow', short: 'Hollow', line: 'Something waits in the silk.', arena: 'stage/arena3', tint: <a green filter, e.g. 'hue-rotate(70deg) saturate(.6) brightness(.55)'>, bosses: spider/1–6 with the six names in order, signature: 'venom', set: ['blind', 'sunder', 'wounds'], layout: six × [0.25], relicId: 'widows-fang', epicSlot: 4, skinId: 'arena-venom-hollow' }`; skin `{ id: 'arena-venom-hollow', kind: 'arena', name: 'Venom Hollow', gems: 0, art: 'stage/arena3', dungeon: 'hollow' }` with the same placeholder comment as the Crypt's.

- [ ] **Step 1: Write the failing tests:**
  - `it('every Hollow boss has Venom at 75% and one of Blind, Sunder, Wounds at 25%')` for slots 0–5.
  - `it('the Hollow\'s bosses are the spider sprites in order')`.
  - `it('an old account with no hollow record reads as not bought')`: `dungeonBought({ dungeons: { crypt: { bought: true } } } as Account, 'hollow') === false`.
  - `it('clearing the Hollow drops the Fang and its skin')`, the same way the existing Crypt clear test does.
  - The Fang-in-`DUNGEON_RELIC_IDS` test from Task 6.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Add the entry, the skin and the `ARENA_DROP` rows.** Check that the dungeon list, enter, sheet, clear and fall screens render a second dungeon. They map over `DUNGEONS`, so it's a look, not a code change. Fix anything that assumes one dungeon.
- [ ] **Step 4: Run** `npm run test:unit && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit:** `git commit -m "The Venom Hollow: spider bosses, Venom, Widow's Fang, stand-in arena"`.

### Task 8: Screens and log

**Files:**
- Modify: `src/components/ui/statIcons.ts:107` (`venom`: lucide `Droplet`, colour `var(--icon-venom)`, a new green token added beside `--icon-violet` in every theme file under `src/assets/scss/themes/`), `src/components/boss/BossPanel.vue:130-143` (append `signatureBossTiles`), `src/composables/useHeroStats.ts` (append `signatureHeroTiles` where the hero's status tiles are built), `src/components/ui/ActivityLog.vue` (`poison-tick` entry)
- Test: `src/components/ui/ActivityLog.spec.ts`, `src/components/boss/BossPanel.spec.ts`, `src/components/character/HeroDetails.spec.ts`

**Interfaces:**
- Consumes: `signatureBossTiles`, `signatureHeroTiles` (Task 2), the `poison-tick` log kind (Task 3).

- [ ] **Step 1: Write the failing tests:**
  - ActivityLog: `{ kind: 'poison-tick', who: 'hero', amount: 120 }` renders `Poison −120 HP`; `who: 'boss'` renders `Poison: boss −120 HP` (terse, with damage colours as Doom uses).
  - BossPanel: a fired Venom boss shows a `Venom` tile; a boss with `fangPoison` shows `Poisoned · 20%/day`.
  - HeroDetails: a poisoned hero shows `Poisoned · 10%/day`.
  - BossSkillPopup: a fired `venom` shows `Venom` with `Hits poison you. A perfect day cures it.`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** with the existing tile and log-row styles. No new layout.
- [ ] **Step 4: Run** `npm run test:unit && npm run lint && npm run build`. Expected: PASS.
- [ ] **Step 5: Look at it in the browser** (dev buttons: enter the Hollow, then "Last dungeon boss (testing)"). Check the Venom popup, the Poisoned tiles, the log row and the stand-in arena at phone width.
- [ ] **Step 6: Commit:** `git commit -m "Venom and the Fang on screen: popup, tiles, log"`.

### Task 9: Wrap-up

- [ ] **Step 1:** `npm run test:unit && npm run lint && npm run build`. Expected: all PASS.
- [ ] **Step 2:** Update `docs/todo.md` with the open items from spec §6 (final names, the Hollow arena and skin art via Pixellab, the Fang's icon and stats).
- [ ] **Step 3:** Commit the todo hunk only: `git commit -m "Todo: Venom Hollow art and names"`.
