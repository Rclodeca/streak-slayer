<script setup lang="ts">
import { DUNGEONS } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';

// Wipes every dungeon's beaten and cleared marks (bought stays), and takes back
// its relic and arena skin, to test a first clear again.
const accountStore = useAccountStore();
const characterStore = useCharacterStore();

function reset() {
  const { account } = accountStore;
  const skinIds = DUNGEONS.map((def) => def.skinId);
  const relicIds = DUNGEONS.map((def) => def.relicId);
  const dungeons = Object.fromEntries(Object.entries(account.dungeons ?? {}).map(([id, progress]) => [id, { ...(progress?.bought && { bought: true as const }) }]));
  const wornSkins = Object.fromEntries(Object.entries(account.wornSkins ?? {}).filter(([, id]) => !skinIds.includes(id!)));
  accountStore.setAccount({ ...account, dungeons, ownedSkinIds: (account.ownedSkinIds ?? []).filter((id) => !skinIds.includes(id)), wornSkins });
  relicIds.forEach((id) => characterStore.discardItem(id));
  const { character } = characterStore;
  characterStore.setCharacter({ ...character, earnedRelicIds: character.earnedRelicIds?.filter((id) => !relicIds.includes(id)) });
}
</script>

<template>
  <button type="button" class="reset-dungeons" @click="reset">Reset dungeons (testing)</button>
</template>

<style scoped>
.reset-dungeons {
  align-self: flex-start;
  font-size: 0.8em;
  opacity: 0.7;
  border: 1px dashed var(--border);
  background: transparent;
  color: inherit;
  padding: 0.3rem 0.6rem;
  cursor: pointer;
}

.reset-dungeons:hover {
  opacity: 1;
}
</style>
