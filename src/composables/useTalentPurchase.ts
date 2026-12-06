// Buys talent ranks: each takes one talent point (a rune) and the node's gold
// off the character (talentRankGold: set by the node's height). Each buy reads
// the store afresh, so a double tap with one point buys one. A buy lowers the
// runes seen with it (useRuneNews), so the next rune still lights the tab. It
// notes the nodes a buy opens and a node's last rank (useTalentFx) for the tree to play.

import { computed } from 'vue';
import { buyTalent, canBuyTalent, clampHealthToMax, isTalentUnlocked, TALENT_DEFS, talentMaxRank, talentPointsOf, talentRank, talentRankGold } from '../game-engine';
import type { Character, TalentId } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';
import { useTalentSeenStore } from '../store/talentSeenStore';
import { useTalentFx } from './useTalentFx';

const lockedIn = (character: Character) => TALENT_DEFS.filter((def) => !isTalentUnlocked(character, def.id)).map((def) => def.id);

export function useTalentPurchase() {
  const characterStore = useCharacterStore();
  const seenStore = useTalentSeenStore();
  const fx = useTalentFx();

  /** The hero's talent points to spend. */
  const points = computed(() => talentPointsOf(characterStore.character));

  /** The gold one rank of `id` costs. */
  const goldFor = (id: TalentId) => talentRankGold(id);

  function canBuy(id: TalentId): boolean {
    return canBuyTalent(characterStore.character, id);
  }

  /** Buys one rank of `id`; false (and nothing spent) if it can't be bought. Max health can change with a rank (Vigor), so health is clamped, as equipping an item does. */
  function buy(id: TalentId): boolean {
    const before = characterStore.character;
    const bought = buyTalent(before, id);
    if (!bought) return false;
    characterStore.setCharacter(clampHealthToMax(bought));
    seenStore.see(Math.min(seenStore.runes, talentPointsOf(bought)));
    fx.noteOpened(lockedIn(before).filter((locked) => isTalentUnlocked(bought, locked)));
    const def = TALENT_DEFS.find((entry) => entry.id === id)!;
    if (talentRank(bought, id) >= talentMaxRank(bought, def)) fx.noteMastered(id);
    return true;
  }

  return { goldFor, points, canBuy, buy };
}
