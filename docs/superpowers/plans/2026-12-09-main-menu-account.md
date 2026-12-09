# Main menu + Account page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, on main, no push). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the cog drop-down with a hamburger drawer, a Settings page (Export/Import) and an Account page (banner, Top habits, Past heroes).

**Architecture:** The summary data is computed by pure helpers in `accountSummary.ts`, tested on their own. `AppMenu.vue` keeps the button and the trigger API (props/emits) and now owns a teleported drawer plus two sliding pages. `AccountPage.vue` and `SettingsPage.vue` hold the page contents. `HeroInRoom.vue` draws the hero whole in a slice of the home base, and both the account row and the banner use it.

**Tech Stack:** Vue 3 `<script setup>` + TS, Pinia, scoped CSS, lucide-vue-next, Vitest + @vue/test-utils (jsdom).

**Spec:** `docs/superpowers/specs/2026-12-09-main-menu-account-design.md` (picked mock: `docs/mockups/account-prototype.html`; copy its sizes and colours).

## Global Constraints

- Wording is exact:
  - "Account Lv. N" in the row.
  - "Account level" under the big number.
  - Group labels "Top habits", "Past heroes", "Save".
  - Rows "Export" / "Save your run to a file" and "Import" / "Load a run from a file".
  - Page titles "Menu", "Account", "Settings".
- Prestige colours (`--c` / `--d`):
  - 0: `#8384a0` / `#2c2c47`
  - rare: `#5f95e6` / `#1f3c70`
  - epic: `#b57be8` / `#4a2a70`
  - relic: `#f58a35` / `#6a3410`
- Taps are at least 44px.
- The drawer and pages pad with `env(safe-area-inset-*)`.
- Nothing sits behind hover.
- Colours are fixed night values (like `PrestigeNumeral`). Use `var(--px2)` / `var(--px3)` corners, `--heading` only for titles and group labels, `--serif` for names, and `--sans` for the rest.
- Z-order:
  - the drawer at 900, under `Modal` at 1000, so the Replace run? confirm shows over it;
  - the toast at 1300.
- Other sessions edit the repo live. Stage only this plan's files and hunks.

## Review Focus

1. **Old saves:** prestige runs without `heroName` / `heroClass` should still show via `runHero` ("Nameless", class read from stats). Test in Task 1.
2. **Many death runs:** more than 10 old death runs with high boss numbers must never push a prestige run off the board. Test in Task 1.
3. **Two runs for one pedestal** (an import or a dev prestige): the most recent `endedDayKey` wins, and the account level still counts every prestige run once. Test in Task 1.
4. **Escape on a page:** it closes everything. Back goes to the drawer. Reopening the menu starts on the drawer, not the last page. Test in Task 3.
5. **Prestige 0 with no ranked habits:** the page shows the banner and the empty ledge with no Top habits block, and nothing breaks. Test in Task 2.

---

### Task 1: Account summary helpers + keep prestige runs

**Files:**
- Create: `src/components/layout/accountSummary.ts`, `src/components/layout/accountSummary.spec.ts`
- Modify: `src/store/highScoreStore.ts` (`rankRuns`), `src/store/highScoreStore.spec.ts`

**Interfaces (produces):**
```ts
export interface PastHero { pedestal: number; name: string; heroClass: HeroClass; level: number; bossIndex: number; daysLived: number }
export function pastHeroes(runs: readonly HighScoreRun[]): (PastHero | null)[] // always length 5, index = prestige played at (run.prestige - 1)
export function accountLevel(runs: readonly HighScoreRun[], currentLevel: number): number // sum of pastHeroes levels + currentLevel
export function topHabits(habits: readonly Habit[], count?: number): Habit[] // rank > 0, by rank desc then streakCount desc, first `count` (3)
export type PrestigeTier = 'none' | 'rare' | 'epic' | 'relic'
export function prestigeTier(rank: number): PrestigeTier // prestigeMark(rank)?.rarity ?? 'none'
```

- [ ] **Step 1: Failing tests** in `accountSummary.spec.ts`:
  - `pastHeroes` puts a run with `prestige: 1` on pedestal 0 and `prestige: 3` on pedestal 2; the others are null; the length is 5.
  - Runs without `prestige` are ignored.
  - A run missing `heroName` reads "Nameless".
  - Of two runs with `prestige: 2`, the later `endedDayKey` wins.
  - `accountLevel(runs levels 31, 42, 53, current 61) === 187`, and `accountLevel([], 7) === 7`.
  - `topHabits` drops rank 0, orders rank 6 > 4 > 2, breaks ties by streak, and caps at 3.
  - `prestigeTier(0) === 'none'`, `(2) === 'rare'`, `(3) === 'epic'`, `(5) === 'relic'`.
- [ ] **Step 2:** Run `npx vitest run src/components/layout/accountSummary.spec.ts`; expect FAIL (module missing).
- [ ] **Step 3:** Implement. Use `runHero` from highScoreStore for the name and class.
- [ ] **Step 4:** Failing test in `highScoreStore.spec.ts`: add 12 death runs at boss 90+, then one prestige run at boss 20 via `recordRunEnd({... prestige: 1})`. The prestige run is still in `topRuns`.
- [ ] **Step 5:** In `rankRuns`, keep every run with `prestige` and fill the rest of `MAX_RUNS` with the best other runs. Prestige runs never count against the 10.
- [ ] **Step 6:** Run both spec files; expect PASS.
- [ ] **Step 7:** Commit "Account summary: past heroes, account level, top habits; prestige runs always kept".

### Task 2: HeroInRoom + AccountPage

**Files:**
- Create: `src/components/layout/HeroInRoom.vue`, `src/components/layout/AccountPage.vue`, `src/components/layout/AccountPage.spec.ts`

**Interfaces:**
- Consumes: Task 1 helpers, `useHeroStats().heroName` / `displayLevel`, `useSkins().heroArt` / `homeArt`, `usePrestige().mark`, `prestigeRank`, `prestigeMark`, `useHighScoreStore().topRuns`, `useHabitStore().habits`, `rankNumeral`, `RankPips`.
- Produces:
  - `<HeroInRoom :hero-art="string" :room-art="string" :size="'row' | 'banner'" />`
    - row: box 70×78, room 216px at (-73, -34), hero 64px at (3, 3);
    - banner: box 134×150, room 432px at (-149, -71), hero 128px at (3, 3);
    - rim `inset 3px 3px 0 var(--c), inset -3px -3px 0 var(--d)` drawn over the art.
  - `<AccountPage @back />` with a root `.account-page` that sets `--c` / `--d` from the current tier (class `tier-<PrestigeTier>`).

- [ ] **Step 1: Failing tests** in `AccountPage.spec.ts`. Mount with Pinia. Give the hero a name and level, and the account prestige 3 with two prestige runs (prestige 1 ranger L31, prestige 2 cleric L42).
  - The page text has "Account level", and `.acct-lvl b` reads `L + 73`.
  - `.ledge .spot` count is 5: 2 are buttons, 3 have `.empty`.
  - Tapping the second spot shows `.detail` with "· Cleric", "Level 42", and the plate numeral "I".
  - The first spot's plate reads "0", with no title in its detail.
  - Back emits `back`.
  - With prestige 0, no runs and only unranked habits: there is no `.top-habits`, there are 5 `.spot.empty`, and there is no `.detail` and no `.prest`.
  - The Top habits rows show "Rank" plus a numeral (e.g. "VI") and "streak".
- [ ] **Step 2:** Run it; expect FAIL.
- [ ] **Step 3:** Build `HeroInRoom.vue`, then `AccountPage.vue`, following the prototype markup.
  - The page bar has a 44px back button (ChevronLeft) and the title "Account".
  - The pennant is 200px wide and the pole 220px.
  - Top habits rows: the plate is `.rk.iron` for ranks I–III; the flame is lucide `Flame`.
  - The ledge is 108px tall with 5 columns. Spot buttons are `aria-label="<Class>, played at prestige <0|I..IV>"`. Each spot's plate is coloured by `prestigeTier(pedestal)` (pedestal 0 grey, showing "0").
  - The selection defaults to the last filled pedestal.
  - Past heroes use `baseSpriteUrl(\`player/${heroClass}\`)`.
- [ ] **Step 4:** Run it; expect PASS.
- [ ] **Step 5:** Commit "Account page: banner, Top habits, Past heroes ledge".

### Task 3: Drawer menu + Settings page; remove dev entry and High Scores

**Files:**
- Create: `src/components/layout/SettingsPage.vue`. It moves Export/Import, the file input and the Replace run? modal out of AppMenu unchanged.
- Modify: `src/components/layout/AppMenu.vue` (rewrite the template and style; keep the undo, log, trials, focus and log-visible logic), `src/components/layout/AppMenu.spec.ts`, `src/components/layout/AppShell.vue`, `src/components/layout/AppShell.spec.ts` (only if it references high scores)
- Delete: `src/components/layout/DevRankProgressModal.vue`, `DevRankProgressModal.spec.ts`

**Interfaces:**
- AppMenu props are unchanged (`trialsItem?: boolean`).
- Emits become `{ 'how-to-play': []; log: []; trials: [] }` ('high-scores' is removed).
- The button keeps class `.menu-button`, `aria-label="Menu"` and the trials badge markup. Its icon becomes lucide `Menu`, with its `.icon-rim` copy.
- Drawer: `.menu-drawer[role=dialog][aria-label=Menu]`, teleported to body with a `.menu-shade`. Rows are `.menu-item` buttons with a `.sock` icon socket. Switch rows are `role="switch"` with `aria-checked`.
- Page state: `page = ref<null | 'account' | 'settings'>(null)`. It resets to null on open and on close.

- [ ] **Step 1: Rewrite `AppMenu.spec.ts`** to the new behaviour:
  - Opening shows `.menu-drawer` containing "Account Lv." and no "High Scores", "Dev" or "Theme".
  - How to play emits and closes.
  - The Focus mode switch flips the store and `aria-checked`, and the drawer stays open.
  - Challenges appear only with `trialsItem`, with the count on the button, and they emit and close.
  - Show log (desktop) flips and stays open.
  - The phone Log row emits `log` and closes; there is no Show log on a phone.
  - A tap on `.menu-shade` closes, and a tap outside the drawer is swallowed.
  - The account row opens `.account-page`, and its Back returns to the drawer.
  - Settings opens a page with "Export" and "Import".
  - Escape on a page closes everything, and reopening starts on the drawer (Review Focus 4).
  - Undo is disabled when `canUndo()` is false.
- [ ] **Step 2:** Run it; expect FAIL.
- [ ] **Step 3:** Implement `SettingsPage.vue` (`@back`). Rewrite AppMenu:
  - The drawer is 304px wide (max 100vw − 44px), slides from the right (transform .28s), with padding `calc(44px + env(safe-area-inset-top))` at the top and the safe areas on the other sides. It has a "Menu" title in brass Cinzel and a 44px X.
  - The account row is tinted by tier, holding `HeroInRoom size="row"`, the name, the PrestigeNumeral-style `.pnum` + title, "Account Lv. N" in `#d8b46a`, and a ChevronRight.
  - Rows are 52px.
  - Pages are `.menu-page` panels: full screen under 820px, otherwise `right: 0; width: min(100%, 420px)`. They slide in over the drawer.
  - Keep the outside-tap capture logic. The shade counts as "outside": it closes and the tap is swallowed.
- [ ] **Step 4:** AppShell:
  - Remove `showHighScores`, the progress-bar branch, `HighScorePage`, and the `@high-scores` listeners.
  - The `fight-view` class is now always on, so keep `class="app-shell fight-view"`.
  - Delete the DevRankProgressModal files.
- [ ] **Step 5:** Run `npx vitest run src/components/layout` and `npx vue-tsc --noEmit -p tsconfig.app.json` (or the repo's `npm run typecheck` / build check); expect PASS. The two HabitList hint tests may flake; rerun them before treating a failure as real.
- [ ] **Step 6:** Run the app (`npm run dev`). Screenshot the drawer, the Account page and the Settings page at a 390px phone width and on desktop, and fix any layout slips.
- [ ] **Step 7:** Commit "Menu: hamburger drawer with Account and Settings pages; dev rank entry and High Scores removed". Stage only these files.
