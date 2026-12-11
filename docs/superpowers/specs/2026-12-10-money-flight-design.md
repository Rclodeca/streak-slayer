# Money flight: one feel for every spend and gain

Picked 2026-12-10 from `docs/mockups/money-feel.html` (option A, "coins travel").

## Why

Buying or earning gold and gems often went unnoticed. The purse counts in the top-left
corner, often under a popup's dimming, while your eyes are on the button you pressed.
A rare buy closes its sheet and opens the reveal in the same instant, so the count runs
where it can't be seen. Only dungeon entry had a flying gem, so money felt different in
one place from everywhere else.

## Goals

- Every spend links the tap to the purse: coins or gems lift out of the purse and arc into
  the button you pressed, which flashes and sparks.
- Every gain comes from its source: coins burst out of the falling boss, the Claim button,
  the Gold Pouch button or the Scrap key, and stream into the purse, which hops as each lands.
- It works over the main screen, sheets, windows and full screens alike.
- What follows waits for the money to land: a spending popup holds until the coins land and
  then closes. Reveals, toasts, Item found, the level up and the Daily update open after.
- One shared animation, which replaces the dungeon's own gem and key flight.

## Non-goals

- Desktop (no purse plate there): money changes as today. A target is to be settled later.
- The Focus strip and the Hero tab (no purse plate): as today.
- Death toll, prestige, level gems, dungeon-fall revive: as today (no button or plate to fly between).
- Haptics: later, with the native app.

## Anti-goals

- A popup that closes before the money lands, or a reveal opening over it.
- A buy paid twice by tapping again mid-flight.
- Lag on mid-range Android: a handful of small icons moved with transforms only.

## Design

- **One module, `useMoneyFlight`.** It draws the icons on its own layer on `body` (z 1250:
  above every popup and full screen, below the toasts at 1300).
  - `pay(kind, amount, apply)`: the purse shows the price taken at once. The icons fly
    purse → the button just tapped, and `apply` (the store write) runs as they land. It
    resolves after a short beat, and the caller closes its popup then. A second pay while
    one is flying is ignored.
  - `gain(kind, amount, { from, delayMs })`: called right after the store write. The purse
    holds the old number until the first icon lands, then counts up. Icons burst from
    `from` (an element, or the button just tapped).
  - `moneyMoving`: true while anything flies. The queued popups (useModalPriority,
    ItemDropPopup) wait on it, as they wait on the kill animation.
  - No purse in view, no element to fly from or to, or reduced motion: `apply` runs at
    once and nothing flies.
- **The purse.** StagePurse teleports to `body`, so its lift really sits above the dimming.
  Today it is trapped under the phone shell's fixed layer and dims under every sheet.
  It shows the flight's numbers (store value plus pending), registers its gold and gem
  icons as the target, and sits at z 1240 while money moves. GainPopup reads the same
  numbers, so the strip shows when the coins land.
- **Boss kill:** the gold flies out of the boss figure as it falls (the hit's landing time
  + the struck beat + about 300ms).
- **Dungeon entry:** `enterPaid` uses `pay` from the dungeon screen's own gem or key count
  into Enter. The key turn goes; a key flies like a gem.

## Approaches considered

- A, coins travel (picked): links the tap to the purse in any popup, and makes the dungeon fly the rule.
- B, a number rising at the tap: the lightest, but nothing links it to the purse.
- C, the purse swells and hangs a tag: the user disliked it.
- D, A plus C's tag: the busiest.

## Wired moments (phone)

Spends: item sheet Buy, Make room buy / slot unlock, Restock, potions, Streak Freeze,
item slot, Reroll / Overdrive / Enchant, look buy, talent rank, dungeon entry, revive.
Gains: boss kill gold, Gold Pouch (gems out, gold in), trial Claim, daily purse Claim,
Make room and drop Scrap.

## Left to the builder

Icon counts (5 coins or 3 gems on a spend, 6 coins or 3 gems on a gain), timings
(about 0.6s a flight, 60–80ms apart), the spark burst, and the exact lift numbers.
