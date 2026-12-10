# Todo

High-level list of major work. Ongoing refinement and game balance not listed.

## Rough order (2026-11-19)
1. ~~Decide monetization model + check Apple/Google payment rules~~ done 2026-11-19, see docs/ideas/2026-11-13-shop-economy.md §2
2. Dungeons system + relic rework, then dungeons catalog (biggest gameplay piece, no server needed)
3. Hero unlock decision (own todo, below), then unlockable heroes + skins
4. Rough Capacitor shell on a real phone + local notifications (catch WebView/safe-area/perf issues early)
5. Backend: accounts + cloud save, then server, then analytics + crash reporting
6. Payments infra + purchase flow UI (after accounts)
7. Pre-launch polish: art review + hooded figure, sounds, haptics, graphs, light mode decision
8. Release: app icon/store art, privacy policy, listings, age rating, betas, trademark check
- After launch: widgets, data export, social, live events, accessibility/localization, music if added

Open call: move backend ahead of dungeons if outside testers need cross-device saves soon.

## Content
- Skins: build more, set prices, the mythic skin, gold-bought skins
- Dungeons system (and relic rework to match)
- Dungeons catalog
- Dungeons, the Drowned Crypt (design docs/superpowers/specs/2026-12-07-dungeons-design.md):
  - Boss art done 2026-12-08: all six are `crypt/1-6` (old wraith art I-III and VI, `2026-12-08-more-wraiths` 02 and 14 for IV-V, drawn flipped); the liches took over the road's wraith family, the dark wizards are the arcane family; bosses renamed to fit: Hollow Reaper, Bell Wraith, Sunken Warden, Tide Reaper, Ghostfire Regent, The Drowned King
  - ~~Finalize the Crypt relic~~ done 2026-12-09: Wraith's Knell (id `drowned-bell`), 25% all damage, 20% health, 150 magic resist, lilac ghost-fire bell icon
  - Name the Toll skill (placeholder)
  - The Crypt's arena art and its arena skin
  - Built 2026-12-07 (37c4fbf..). Still open: a way in on wider screens and the Focus strip (the castle only shows in the phone's corner strip), and the Focus strip shows no "Crypt n/6" marker
  - The won arena skin uses the same placeholder art as Mossy Hall (stage/arena3) until the Crypt arena is made
- Dungeons, the Venom Hollow (spec docs/superpowers/specs/2026-12-08-venom-hollow-design.md, plan docs/superpowers/plans/2026-12-09-venom-hollow.md), built 2026-12-09 on the signature system (src/game-engine/signatures/):
  - Final names: Venom, the six bosses (Thornback ... The Red Widow), the line
  - The Hollow's arena art and its arena skin (Pixellab, 216 x 116, shown and approved before any paid run); today a green-tinted stage/arena3
  - ~~The relic's name, icon and stats~~ done 2026-12-09: Red Widow's Heart (id `widows-fang`), 25% health, 200 armor, 15% true damage, red-gem spider pendant icon
  - The spider sprites `public/sprites/bosses/spider/1-6` must be committed before this ships
- Hero unlock decision (deferred 2026-11-19): is Ranger free, unlocked by play, or paid; which couple of heroes are sold; what unique gameplay each has
- Unlockable heroes: build, after the decision
- Original art pass: mostly done, needs a review
- Hooded death figure: needs work and a review
- App icon and store art

## Monetization
- ~~Overall model~~ decided 2026-11-19: one-time dungeon + character packs, gems on sale from launch day, no ads, web version retired (shop-economy §2, with the store rules)
- Purchase flow UI
- Gem purchase page (not built): once it exists, link the + on the phone purse to it. The death screen's purse + is a dead button until then (its "Get gems" link opens the Challenges)
- Payments infra: Apple In-App Purchase + Google Play Billing only, gems tracked on the server, Restore Purchases button (shop-economy §2 store rules)
- Pro mode: parked until after launch, only if the game does well
- Skin packs (one-time, real money): maybe, after launch

## Backend
- Accounts and cloud save: login, saves synced across devices, move existing localStorage saves onto the server (do first; payments and social build on it; needed at launch since gems sell from day one)
- Server to support infra
- Analytics
- Crash and error reporting

## Mobile release
- Capacitor app
- Retire the web version (GitHub Pages) when the app ships
- Tablet view: design and refine
- Notifications
- Haptics
- App store release work: privacy policy and terms, store listings and screenshots, age rating, TestFlight / Play beta, real-device testing incl. a mid-range Android

## Features
- Habit tracking graphs/charts
- Sounds
- Music (maybe, undecided)
- Possible light mode
- Home screen widgets
- Player data export, backup, reset
- Anytime habits (maybe): check off for a reward whenever, never required daily or weekly, so no boss hit on a miss; reward small and capped, like tasks
- Rank progress rework: built 2026-12-01 (daily ranks at 3/10/20/30/50/100/200/300, ranks are checkpoints, a hidden rank progress loses 25% on a miss). Still open: run `npm run sim` and retune boss HP, since every rank now comes sooner

- UI consistency pass (2026-12-10): most fixed; what's left (price fonts, dungeon purse, locked-section looks, tiny text in fixed spots...) in docs/superpowers/specs/2026-12-10-ui-consistency-remaining.md

## Ideas (later)
- Friends and social
- Live events or seasons
- Accessibility (screen readers, reduced motion) and localization
- Marketing: landing page, trademark check on "StreakSlayer"
