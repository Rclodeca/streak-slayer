# UI consistency pass: what's left

2026-12-10. An app-wide audit looked for UI patterns done two ways. Most of it was fixed that day (below). This file lists what is still open, so a later session can pick it up. Line numbers were right on 2026-12-10; check them before editing.

## Done on 2026-12-10 (for reference)
- One word per job: Onward closes every reveal, Cancel (not Stay), Delete (not Remove), Sold, Worn, "Item slots", sentence-case titles with no "!".
- Can't afford: every spend key sinks (`sunk-key` mixin, ashen.scss) and is dead; no "Not enough" toast or words; one red `#b65a50`; no shortfall line.
- Upgrade results: all four in a centred window (ServiceDonePopup / EnchantReveal), no toasts. Overdrive reads "X can now be used up to 3 times per day/week".
- A gem flies into dungeon Enter as a key does; the door shows gems beside the keys.
- Buy pickers (Freeze, Reroll/Overdrive/Enchant, talent) are fit sheets with a stone Cancel. Fit sheets grow to just under the top before they scroll.
- Every "are you sure?" is `ConfirmPopup.vue`: Cancel and the crimson action side by side.
- Dungeon list cards are lifted cards. 44px taps for the popup × and the small keys. New hero screen clears the notch. Drawer badge red. Game log empty state in the sunk well.
- Rules written down: docs/superpowers/specs/2026-12-09-popup-kinds.md.
- Decided not to change: the miss popups' Take the blow stays at the end of the list (not pinned); the hooded scene needs no top inset (only art there); the Prestige ladder keeps "N more" (progress, not a buy key); the death loss card keeps its brighter red (it means "lost").

## Still open

### Needs a design call (mock first)
- **Purse on the dungeon entry and fall screens.** Both spend gems but don't show the purse. The phone purse hangs top-left, where the Back button sits; the keys/gems chips sit top-right. (DungeonsModal.vue entry screen, DungeonFall.vue.)
- **Price and count fonts.** House rule is `name-serif` 700. Outliers: the daily purse's gold total in Cinzel (DailyPursePopup.vue), Make room's `.room-cost`, talent `.cost`, `.prestige-price`, the `brass-count` chips on the Shop/Talents headers, Account chips, the dungeon key counts (sans, 800).
- **Phone Talents header** is a plain Cinzel h2 (`.talent-title`, TalentSection.vue), where every other section uses the SectionTitle banner. It may be deliberate (room for the runes in the purse).
- **Two locked-section looks:** SealedNotice (blurred rows under a lock: Tasks, Wardrobe) vs a lock icon with "Reach level" text (TalentSection, ShopSection).
- **× plus Cancel together:** SkinPopup, ItemDropPopup, PrestigePopup still show both. SkinPopup also switches Cancel/Close by state.

### Done in round 2 (2026-12-10)
- Buy-key words: a word only for a state with no buy behind it (Sold, Owned, Worn, Full, Nd left, Level N). "Can't use it now" shows the greyed price (potions, and now Reroll/Overdrive/Enchant with no habits or nothing worn). A Gold Pouch bought today reads Sold, not Tomorrow.
- The gate-broken tests are fixed (setups open the gates; CharacterPanel.spec had stale Sunder text). Suite green.
- Death screen keys on the mixins: Revive is `midnight-key` (sunk when short), Continue is `stone-button`, both 48px (ashen.scss, after `.prestige-confirm`).
- Reveals (item, look, key) at z-index 1100 and lock body scroll (`useBodyScrollLock(open)` in useBodyScrollLock.ts). The dungeon clear screen closes before they show, and Make room follows Onward, so the layering holds.
- 11px floor (`$caps-xs`, 0.7rem) for the reveal rarity lines, the item New tag, the pin strip (now min-width, so it can grow), the talent Mastered label and the look pennant. Font names in those files are `var(--heading)` / `var(--serif)` / `var(--sans)`.
- HP is compact everywhere: the Health Potion toast now uses `formatCompact` like its own line and Level up. Currency chips stay compact (fixed plate); full balances stay `toLocaleString`.

### Straightforward
- **Still under 11px, in fixed-size spots** (left on purpose for now, needs a look on a phone): the stage bar's boss/level numbers and HP label (10.5px, 9.5px; ashen.scss ~980–1040), the skills' next-day line (0.625rem, ~1761), the red count badges (0.65rem, ~2280, ~2325), Account page's 8.5px label (AccountPage.vue ~359).
- **Rarity label font:** Cinzel caps in `.shop-item-row .shop-rarity` and the two reveals; everywhere else it's `true-sans` in the rarity colour.
- **Crimson has no mixin:** written out in ashen.scss (`.ok-button`, `.confirm-remove-button, .confirm-action`). The silver free key is repainted by hand for Trials Claim and Wear; the silver opt-out has two class names (`.boon`, `.redeemed`).
- **ItemDropPopup's purchase offer** lays out Cancel | Buy side by side at 44px with a coin key, where ShopItemCard stacks a midnight Buy over Cancel. useShop.ts only offers this when every slot is full, so it may rarely show.
- **Small labels:** an item buy's toast text is just "Bought". In ClearRewards.vue the taken epic has only an `.owned` class, while the skin row says "Owned".
- **Other bits:** AppMenu's close is a lucide `<X>` where popups use the text ×. The back chevron is 24px on TalentSection (22px elsewhere). Dead `max-width` props on SkinPopup and ShopItemCard (sheets ignore it). maxWidth values are scattered (360–640) for similar windows.
- **Night colours copied by hand:** AppMenu.vue, AccountPage.vue, SettingsPage.vue and dungeons.scss's `--dg-*` copy Midnight hex values instead of using the night scope list in light.scss (~154). A bigger refactor.
- **Known from earlier:** More heroes (ShopVault) and the Game log are sheets on wider screens too; the popup rule says list sheets become centred windows there.
