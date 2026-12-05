# Item sale: every item that leaves the hero sells at 20%

Short design. Mock: `docs/mockups/pixel-sell.html` (option C, picked and approved 2026-12-03).

## Intent

An item that leaves the hero should pay for it. A worn item swapped out already sells for `sellPrice(rarity)` (20% of the shop price, economy stage 1, `6230926`). Dropping a boss drop you don't want pays nothing today (`dismiss()` calls `discardItem`). Make it sell too, and redesign the drop popup so the choice reads as "sell one to make room".

## Goals

- Boss drop, every slot full: sell any worn item to wear the new one, or drop the new one. Either way the item that leaves sells.
- Shop purchase, every slot full: the shop item sheet confirms (Buy), then the replace screen asks which worn item to sell. Cancel on the replace screen cancels the whole purchase: nothing is paid, nothing sells.
- The sale price is visible before you choose: under every socket, and on the Sell and Drop buttons.

## Non-goals

- Open slot: a boss drop still auto-equips, a purchase still pays and wears at once. Nothing sells, no popup change.
- No inventory or pack (see memory: no item pack).
- The debug `DropItemButton` keeps `discardItem` (a dev tool, pays nothing).
- The economy sim still counts an unworn drop as selling for nothing. Left alone; re-run it separately if wanted.

## Approaches considered

Three layouts were mocked: A (price on each Swap button, today's list), B (the new item as a fifth row, pick one to sell), C (socket grid with a detail card). C was picked: it fits up to 8 slots without a long scroll and keeps "sell the new item" as its own button.

## Design

**Engine / store:** no change. `sellItem(character, itemId)` already removes an owned item and pays `sellPrice`. A boss drop is already owned (unequipped) when the popup shows, so it can be sold the same way.

**`useItemDropQueue`:**
- `dismiss()` on a boss drop that wasn't equipped: `sellItem(front.id)` instead of `discardItem`. Offers are unchanged (cancel pays and sells nothing).
- `replace(oldItemId)` is unchanged: pays the offer if any, sells the old item, equips the new one.

**`ItemDropPopup` (replace screen, every slot full):**
- Title "Item found!" for a boss drop, "Make room" for a shop offer. A boss drop is still not dismissible by backdrop; an offer is (closing = Cancel).
- Compact item card for the new item (shop offer shows its price chip), then the label "Sell one to make room".
- Worn items as a 4-column grid of sockets (art 64px in a 72px socket, as the rest of the app), each with its sale price underneath. One socket is always selected; tapping another selects it. Enchanted sockets keep their glow.
- A sunken detail card under the grid for the selected item: name, rarity, bonuses (enchanted values doubled as today), effect text. No sale line (the price is on the socket and the button).
- Buttons, full item names, never abbreviated:
  - Boss drop: `Sell <selected> +N` (calls `replace`) and `Drop <new item> +N` (calls `dismiss`).
  - Shop offer: `Sell <selected> +N` (calls `replace`, which pays) and `Cancel` (calls `dismiss`).
- An auto-equipped drop keeps its "Equipped / Nice!" popup unchanged.
- Pixel-cut look from the mock (Socket frames, lifted cards, sunken wells, lipped buttons), built in the theme layer where the current popup's look lives.

**Shop item sheet (`ShopItemCard`):** unchanged. It is the confirmation screen: Buy with the price, Cancel. With a slot open Buy pays and wears at once; with every slot full it queues the offer and the replace screen opens.

## Constraints

Mobile first: tap targets of at least 44px, safe areas respected, nothing behind hover. Bundled art only. Persistence stays behind the store layer (no new persistence).

## Left to the builder

Which socket is selected first (my call: the worn item with the lowest sale price, so the default is the cheapest loss). Exact wording of the empty/edge cases. Test layout.

## Revision 2026-12-04: option B (docs/mockups/pixel-sell-b.html), picked by the user

The replace screen was too tall to fit a phone without scrolling, so it is now "five sockets, one panel, one button":

- The new item is the first socket, marked **New**; the worn items follow (5 across, rack-size sockets). Every socket shows its sale price; on a purchase the new item's socket shows the price being paid.
- Label: "Drop one to make room". One panel below shows the picked item (name, rarity, bonuses, effect). The first pick is the item that sells for least: for a boss drop among all five (the new item wins a tie, since dropping it loses nothing), for a purchase among the worn ones only (buying was already chosen).
- One CTA in the footer follows the pick: **Drop <full name> +N** for any worn item (sells it, wears the new item) and for the new boss drop (sells it); on a purchase, picking the new item turns it into **Don't buy**. There is no second button.
- A purchase's screen is titled "Make room" and has an X that cancels the purchase, as the backdrop does. A boss drop has neither (still no way out without choosing).
- The compact new-item row and the "Sell …" wording are gone. The engine, the queue and the shop sheet are unchanged.
