# Popup kinds — which shape a screen takes

Agreed 2026-12-09, while ordering the menu (`docs/mockups/menu-order.html`, `docs/mockups/dungeons-window.html`). Use this when adding any popup or page.

1. **Full screen:** a big moment, or a page you go into and come back out of.
   - Moments: death, dungeon clear and fall, title cards, the new-hero pick, a dungeon's entry page.
   - Pages: Account and Settings, which slide over the menu and go back to it. On wider screens they are a 420px right-side panel.
2. **Tall sheet (drag down):** a place with a list to browse, closing back to the game.
   - Examples: Challenges, Dungeons, the Game log, the Gem shop (when built), More heroes.
   - `<Modal :sheet="isPhone" tall>`.
3. **Fit sheet:** one thing to act on, only as tall as it needs, with its buttons at the foot.
   - Examples: a shop item, a skin, the dungeon run's sheet, and the buy pickers (Streak freeze, Reroll / Overdrive / Enchant, a talent's Learn), since 2026-12-10.
   - `<Modal sheet fit hide-close>`: no ×; the buy key over a stone Cancel, full width.
   - Rule of thumb: you opened it to do one thing → fit sheet. The game opened it to tell or ask you something → centred window (4).
4. **Centred window:** the game speaking to you, or a quick read.
   - News, rewards and confirms: Level up, the daily purse, unlocks, Boss skill, every upgrade's result (Rerolled, Overdrive, Item slots, Enchanted). Big news is closed with its own button (`:dismissible="false"`), never dragged away, and that button reads Onward.
   - Every "are you sure?" is `ConfirmPopup.vue` (since 2026-12-10): the question as its title, a line under it, Cancel and the crimson action side by side, no ×. Delete task, Delete habit, Leave the dungeon, Prestige from a dungeon, Replace run.
   - Quick reads: How to play, the boss, hero, talent and task details.
5. **Toast:** the result of something you did that needs no decision.
   - Example: Undo check ("Check undone").
6. **Wider screens:** a sheet that holds a list (2) becomes a centred window there, since dragging a sheet down isn't natural with a mouse. Gate it on `usePhoneLayout()`, as TrialsModal and the dungeon popups do.
   - Fit sheets (3) may stay sheets there; today the shop item and the skin do.
   - More heroes is a list sheet that is still a sheet on wider screens. Bring it in line when it's next touched.

**How to play** stays a centred window while it is six lines and a "To battle" button. If it grows into a guide with sections, it becomes a tall sheet.
