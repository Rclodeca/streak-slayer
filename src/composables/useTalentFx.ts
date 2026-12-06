// What a talent buy sets off on the tree (TalentTree; docs/mockups/spend-feedback-2.html):
// a node's last rank closes its popup and the node shows itself Mastered, and the
// nodes a buy opened light up from the node that opened them once the popup
// closes. Module-scoped like the popups' state: useTalentPurchase notes them,
// the tree plays them.

import { ref } from 'vue';
import type { TalentId } from '../game-engine';

const opened = ref<TalentId[]>([]);
const mastered = ref<TalentId | null>(null);

export function useTalentFx() {
  /** Nodes a buy just opened, lit up when the popup closes. */
  function noteOpened(ids: TalentId[]) {
    if (ids.length) opened.value = [...opened.value, ...ids.filter((id) => !opened.value.includes(id))];
  }

  /** A node just took its last rank. */
  function noteMastered(id: TalentId) {
    mastered.value = id;
  }

  /** What's waiting to play, taken off. */
  function take() {
    const waiting = { opened: opened.value, mastered: mastered.value };
    opened.value = [];
    mastered.value = null;
    return waiting;
  }

  return { opened, mastered, noteOpened, noteMastered, take };
}
