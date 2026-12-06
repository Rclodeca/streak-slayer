import { computed, watch } from 'vue';
import { useCharacterStore } from '../store/characterStore';
import { useItemNewsStore } from '../store/itemNewsStore';
import { useTabStore } from '../store/tabStore';

/**
 * The items gained (bought, dropped, swapped in) since the player last left the
 * Hero tab: the tab wears a dot until they look, the tab opens on the newest,
 * and each wears a New tag while they're there. Only items still worn count.
 * `watchHeroView` clears them as the player leaves the tab.
 */
export function useItemNews() {
  const characterStore = useCharacterStore();
  const newsStore = useItemNewsStore();
  const tabStore = useTabStore();
  const newIds = computed(() => newsStore.ids.filter((id) => characterStore.character.equippedItemIds.includes(id)));
  const latest = computed(() => newIds.value[newIds.value.length - 1] ?? null);
  // No dot while the Hero tab is up: the player is already looking.
  const isNew = computed(() => newIds.value.length > 0 && tabStore.tab !== 'hero');

  function watchHeroView() {
    watch(
      () => tabStore.tab,
      (tab, was) => {
        if (was === 'hero' && tab !== 'hero') newsStore.clear();
      },
    );
  }

  return { newIds, latest, isNew, watchHeroView };
}
