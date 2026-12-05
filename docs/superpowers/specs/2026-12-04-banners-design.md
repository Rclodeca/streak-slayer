# Banners: one system

Picked 2026-12-04 from `docs/mockups/banners-review.html`.

## Why

Banners had four looks (gain strip, foot card, a top revive notice, the menu's save note), some gains showed twice, they went too fast, and both foot banners sat under every popup window, so a claimed challenge paid out behind the Challenges window.

## Goals

- **Small strip** (GainPopup): EXP, gold, gems only. Icon then number; EXP uses its Sparkles icon, not the word. Gains within 400ms join one strip (as today). Up **3s** (was 1.9s).
- **Full-width card** (GameToast): potions, Streak Freeze, Overdrive, Item slots, revive, save export/import. Up **4.5s** (was 2.8s). A new card **queues** behind the one up instead of replacing it.
- **Never twice**: task done, challenge claimed and Gold Pouch show the strip only (their cards go).
- **On top of everything**: both show over any open window, the death screen included. Neither takes a tap.
- Both up at once: the strip sits just above the card.

## Non-goals

- No change to which popups are windows (level-up, item drop, purse stay windows).

## Approaches

- **A. Show on top of windows** (picked): banners never take a tap, and a claim's payout is seen as it happens.
- B. Hold until the window closes: keeps windows clean but loses the tie between a claim and its payout.

## How

- One fixed dock (GameToast's), teleported to the body (the phone shell is position: fixed, its own layer) above Modal's highest layer (1200): a column with the strip over the card. GainPopup moves out of TabBar into it and now shows on desktop too, since the doubled cards it replaces showed there.
- `useToast` keeps a queue; `dismiss()` clears it all (tests use it to reset).
- Revive calls `useToast().show` with the health icon ("Revived", "Half health"); ReviveNotice and useReviveNotice go.
- AppMenu's save note uses the card ("Save exported" / "Not a save file"); a card's text line becomes optional.
- useQuestDone goes; the debug "quest complete" preview goes with it.
