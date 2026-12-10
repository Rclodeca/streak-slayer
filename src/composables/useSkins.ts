// Skins run against the stores (rules in game-engine/skins.ts): the sprite each
// hero, the home base and the arena is drawn with, and buying or wearing one
// with the account's gems. The testing backdrop toggles (debugBackdropStore)
// override the worn backdrops while set. A look bought shows on its own screen
// (LookBoughtReveal), as does one won (a dungeon's arena), there with Wear in
// place of Worn; and every look put on is queued to play in where it lives
// (useSkinUnveil) the next time that place is on screen.

import { computed, ref } from 'vue';
import { heroArt, heroClassFor, sceneArt, SKIN_CATALOG, skinSlot } from '../game-engine';
import type { HeroClass, SkinDef, SkinSlot } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useCharacterStore } from '../store/characterStore';
import { useDebugBackdropStore } from '../store/debugBackdropStore';
import { useSkinUnveilStore } from '../store/skinUnveilStore';

/** The look just bought, on its reveal screen until the player taps on. */
const bought = ref<SkinDef | null>(null);
/** The look on show was won, not bought: it isn't worn yet, and the screen offers Wear. */
const offerWear = ref(false);

export function useSkins() {
  const accountStore = useAccountStore();
  const characterStore = useCharacterStore();
  const activityLogStore = useActivityLogStore();
  const debugBackdrop = useDebugBackdropStore();
  const unveilStore = useSkinUnveilStore();

  /** The sprite path (under sprites/, no .png) a `heroClass` hero is drawn with. */
  function heroArtFor(heroClass: HeroClass): string {
    return heroArt(accountStore.account, heroClass);
  }
  const heroClass = computed(() => heroClassFor(characterStore.character));
  const heroArtNow = computed(() => heroArtFor(heroClass.value));

  const homeArt = computed(() => {
    const debug = debugBackdrop.home;
    if (debug === 'armory') return 'home/armory';
    return debug ? `stage/${debug}` : sceneArt(accountStore.account, 'home');
  });
  // The painted scene is the stage's own (StageScene draws it when the toggle picks it).
  const arenaArt = computed(() => {
    const debug = debugBackdrop.stage;
    return debug && debug !== 'painted' ? `stage/${debug}` : sceneArt(accountStore.account, 'arena');
  });

  /** The art worn in `slot` now. */
  function artIn(slot: SkinSlot): string {
    return slot === 'home' || slot === 'arena' ? sceneArt(accountStore.account, slot) : heroArt(accountStore.account, slot);
  }

  /** Queues `slot`'s new look to play in where it lives. Another class's hero look isn't seen this run, so it isn't queued. */
  function queueUnveil(slot: SkinSlot, skinId: string | null, from: string, isBought: boolean) {
    if (slot !== 'home' && slot !== 'arena' && slot !== heroClass.value) return;
    // A dungeon always draws its own arena, so a worn one has nothing to play in: it just shows back on the road.
    if (slot === 'arena' && characterStore.character.dungeonRun) {
      unveilStore.take('arena');
      return;
    }
    if (artIn(slot) !== from) unveilStore.queue(slot, { skinId, from, bought: isBought });
  }

  /** Buys a skin with gems and wears it. False (nothing spent) if it can't be bought. */
  function buy(skinId: string): boolean {
    const def = SKIN_CATALOG.find((entry) => entry.id === skinId);
    const from = def ? artIn(skinSlot(def)) : '';
    const skin = accountStore.buySkin(skinId);
    if (!skin) return false;
    activityLogStore.addEntry({ kind: 'vault-bought', name: skin.name, gems: skin.gems });
    bought.value = skin;
    queueUnveil(skinSlot(skin), skin.id, from, true);
    return true;
  }

  /** Wears an owned skin in `slot`, or the default with null. */
  function wear(slot: SkinSlot, skinId: string | null): boolean {
    const from = artIn(slot);
    if (!accountStore.wearSkin(slot, skinId)) return false;
    queueUnveil(slot, skinId, from, false);
    return true;
  }

  /** Shows a look already owned (won, as a dungeon's arena) on the reveal screen, not worn. */
  function showWon(skinId: string) {
    const skin = SKIN_CATALOG.find((entry) => entry.id === skinId);
    if (!skin) return;
    bought.value = skin;
    offerWear.value = true;
  }

  /** The won look's Wear: puts it on, to play in with its name like a bought one, and closes the screen. */
  function wearShown() {
    const skin = bought.value;
    if (skin) {
      const slot = skinSlot(skin);
      const from = artIn(slot);
      if (accountStore.wearSkin(slot, skin.id)) queueUnveil(slot, skin.id, from, true);
    }
    dismissBought();
  }

  function dismissBought() {
    bought.value = null;
    offerWear.value = false;
  }

  return { heroClass, heroArtFor, heroArt: heroArtNow, homeArt, arenaArt, buy, wear, bought, offerWear, showWon, wearShown, dismissBought };
}
