import { computed, ref, watch } from 'vue';
import { wornSkin } from '../game-engine';
import type { SkinSlot } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useSkinUnveilStore } from '../store/skinUnveilStore';
import type { PendingUnveil } from '../store/skinUnveilStore';
import { useModalPriority } from './useModalPriority';
import { useSkins } from './useSkins';

/** A look playing in: the art it replaced, and a bought one's name for the pennant. */
export interface Unveil {
  from: string;
  name: string | null;
  key: number;
}

/** How long a look takes to play in, the pennant's stay included. */
export const UNVEIL_MS = 2800;

const active = ref<Partial<Record<SkinSlot, Unveil>>>({});
let count = 0;

/**
 * A look put on (useSkins) plays in where it lives the first time that place is
 * on screen (docs/mockups/spend-feedback.html, 1B and 5A): a backdrop wipes over
 * the one it replaced, a hero bursts into dust and pops back in the new look, and
 * a bought one hangs its name up in a pennant. An arena plays on the stage, a home
 * base on the Hero tab, a hero look on whichever comes first. The places
 * (HomeBase, FightStage) call `watchPlace` with the slots they show while
 * they're on screen; they and the art in them read `active`. It waits out the
 * look's reveal screen and any popup above the shop's. A look taken off again
 * before its place came up is dropped.
 */
export function useSkinUnveil() {
  const store = useSkinUnveilStore();
  const accountStore = useAccountStore();
  const { bought } = useSkins();
  const { shopPopupClear } = useModalPriority();

  function play(slot: SkinSlot, unveil: PendingUnveil) {
    const worn = wornSkin(accountStore.account, slot);
    if ((worn?.id ?? null) !== unveil.skinId) return;
    const key = ++count;
    active.value = { ...active.value, [slot]: { from: unveil.from, name: unveil.bought ? (worn?.name ?? null) : null, key } };
    setTimeout(() => {
      if (active.value[slot]?.key !== key) return;
      const { [slot]: _done, ...rest } = active.value;
      active.value = rest;
    }, UNVEIL_MS);
  }

  /** Plays the looks waiting in `slots` as soon as nothing covers the place. */
  function watchPlace(slots: () => SkinSlot[]) {
    watch(
      [slots, () => store.pending, () => bought.value === null && shopPopupClear.value],
      ([list, , ready]) => {
        if (!ready) return;
        for (const slot of list) {
          const unveil = store.take(slot);
          if (unveil) play(slot, unveil);
        }
      },
      { immediate: true },
    );
  }

  /** The name a bought look in one of `slots` hangs up while it plays, newest first. */
  function pennantFor(slots: () => SkinSlot[]) {
    return computed(() => {
      const playing = slots()
        .map((slot) => active.value[slot])
        .filter((unveil): unveil is Unveil => !!unveil?.name);
      return playing.sort((a, b) => b.key - a.key)[0] ?? null;
    });
  }

  return { active, watchPlace, pennantFor };
}
