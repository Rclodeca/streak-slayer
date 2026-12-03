// Buys talent ranks: each takes one talent point and the node's gold off the
// character (talentRankGold: set by the node's height). Each buy reads the
// store afresh, so a double tap with one point buys one.

import { computed } from 'vue';
import { buyTalent, canBuyTalent, clampHealthToMax, talentPointsOf, talentRankGold } from '../game-engine';
import type { TalentId } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';

export function useTalentPurchase() {
  const characterStore = useCharacterStore();

  /** The hero's talent points to spend. */
  const points = computed(() => talentPointsOf(characterStore.character));

  /** The gold one rank of `id` costs. */
  const goldFor = (id: TalentId) => talentRankGold(id);

  function canBuy(id: TalentId): boolean {
    return canBuyTalent(characterStore.character, id);
  }

  /** Buys one rank of `id`; false (and nothing spent) if it can't be bought. Max health can change with a rank (Vigor), so health is clamped, as equipping an item does. */
  function buy(id: TalentId): boolean {
    const bought = buyTalent(characterStore.character, id);
    if (!bought) return false;
    characterStore.setCharacter(clampHealthToMax(bought));
    return true;
  }

  return { goldFor, points, canBuy, buy };
}
