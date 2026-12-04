import { computed, watch } from 'vue';
import { talentPointsOf, talentsOpen } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';
import { useTabStore } from '../store/tabStore';
import { useTalentSeenStore } from '../store/talentSeenStore';

/**
 * Whether a rune came since the player last looked at Talents: the Talents tab
 * wears a dot until they do, bought or not. `watchTalentsView` clears it while
 * the tab is open (also as runes come in or are spent there).
 */
export function useRuneNews() {
  const characterStore = useCharacterStore();
  const seenStore = useTalentSeenStore();
  const runes = computed(() => talentPointsOf(characterStore.character));
  const isNew = computed(() => talentsOpen(characterStore.character) && runes.value > seenStore.runes);

  function watchTalentsView() {
    const tabStore = useTabStore();
    watch(
      [() => tabStore.tab, runes],
      ([tab]) => {
        if (tab === 'talents') seenStore.see(runes.value);
      },
      { immediate: true },
    );
  }

  return { isNew, watchTalentsView };
}
