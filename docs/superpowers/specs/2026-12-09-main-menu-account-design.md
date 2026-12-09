# Main menu + Account page — short design

Picked 2026-12-09 from the clickable `docs/mockups/account-prototype.html` (commit 8b46322). Earlier rounds: `main-menu.html`, `account-page.html`, `account-page-2.html`, `past-heroes.html`.

## Intent

The cog drop-down (`AppMenu.vue`) looks like a desktop drop-down and doesn't fit the game. Replace it with a game-style menu and add an Account page that shows progress across every prestige.

## Goals

- A hamburger icon replaces the cog. It keeps the Trials badge where the stage has no Trials button.
- The menu becomes a drawer that slides in from the right. It closes with X, a tap on the shade, or Escape.
- Top of the drawer: an account row, tinted by prestige. It shows the hero whole in a slice of the home base, the name, the prestige plate and title, and "Account Lv. N" on the second line, with a chevron.
- Rows below it: Undo, Log (phone), Challenges (when the stage asks, with its count), How to play, Focus mode (a switch), Show log (wider screens, a switch), and Settings (cog, chevron).
- The Settings page has a back button and a "Save" group holding Export ("Save your run to a file") and Import ("Load a run from a file"). The existing Replace run? confirm stays.
- The Account page has a back button and:
  - A pennant dyed by the current prestige: grey at 0, blue at I–II, purple at III–IV, orange at V. It holds the hero whole in the armory slice, the name, the plate and title (none at 0), and a big number over "Account level".
  - **Top habits:** the 3 highest-ranked habits. Each row shows a "Rank VI" plate, the name, pips, and the streak with a flame and a "streak" label.
  - **Past heroes:** a ledge of 5 pedestals labelled 0, I, II, III, IV, one for each prestige a hero played at. The current hero is never on it.
    - Heroes stand in full colour.
    - Tapping one selects it and shows a detail card: "Name · Class", the plate and title in that hero's own colour, and "Level N · Boss N · N days".
    - At prestige 0 the five pedestals are empty and there is no text.
- **Account level** = the levels of the retired heroes (prestige runs) + the current hero's level. Levels lost to death don't count.
- Wording: always "Account level" / "Account Lv.", "habits", "Top habits".

## Non-goals

- No longest-ever streak section (dropped).
- No High Scores entry (being removed).
- No Theme picker (Light is parked).
- "Dev: rank progress" is removed along with its modal.

## Constraints

- Mobile first: safe-area insets on the drawer and pages, taps of at least 44px, nothing behind hover.
- Data comes through stores only.
- Pixel-cut on Midnight with fixed night colours, like the stage plates. Cinzel only for titles and group labels.

## Approaches considered

- **Where the account lives:**
  - A: a block at the top of the menu.
  - B: a row that opens its own page (**picked**).
  - C: a full-screen pause menu.
- **Account banner:**
  - Arena.
  - Home base.
  - Pennant banner (**picked**, with the hero in the armory slice).
  - Podium.
  - Record book.
- **Past heroes:**
  - A: statues on a ledge (**picked**, in full colour).
  - B: a banner hall.
  - C: a list.
  - D: swipe.

## Decided build details

- **Past heroes source:** `highScoreStore.topRuns` with `prestige` set.
  - `run.prestige` is the rank that prestige *earned*, so the hero played at `prestige - 1`. That number is the pedestal they stand on.
  - Name, class, level, boss and days come from the run (`runHero` fills in older runs).
  - The top-10 cut in `rankRuns` must never drop a prestige run, since they are the account's history.
- **Top habits:** good and bad habits alike, sorted by rank, then streak. Unranked habits (rank 0) are left out, so fewer than 3 rows can show, and with none ranked the section is hidden.

## Left to the builder (my calls)

- **Plate metal:** iron for ranks I–III, brass from IV up.
- **Focus mode and Show log:** these are switches, so the drawer stays open when you flip them. The stage reshapes behind the shade.
- **Opening a page:** Account and Settings slide over the drawer. On a phone they fill the screen; on wider screens they are a right-side panel (max 420px) with the drawer's shade behind.
- **The past heroes' art** is each class's base art, since their looks were never recorded.
- **High Scores:** the HighScorePage view and its top-bar branch in `AppShell` go, because nothing opens them any more. The component files stay for the High Scores removal to delete.
