<script setup lang="ts">
import { computed } from 'vue';
import { bossAttackAnchorHealth, bossNumber, createRng, dungeonDef, makeDungeonBoss } from '../../game-engine';
import { TUNING } from '../../game-engine/constants/tuning';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';

// In a dungeon, jumps the run to its last boss (the bosses between go unpaid), to test a clear.
const characterStore = useCharacterStore();
const bossStore = useBossStore();
const last = TUNING.DUNGEONS.BOSSES - 1;
const run = computed(() => characterStore.character.dungeonRun);

function skip() {
  const current = run.value;
  if (!current) return;
  const { character } = characterStore;
  const power = current.start + last;
  const boss = makeDungeonBoss(dungeonDef(current.id), last, power, bossNumber(current.waiting) + last, createRng(), bossAttackAnchorHealth(power, character.starterStats.health, character.level), current.waiting.difficultyModifier);
  characterStore.setCharacter({ ...character, dungeonRun: { ...current, slot: last } });
  bossStore.setBoss(boss);
}
</script>

<template>
  <button v-if="run && run.slot < last" type="button" class="skip-boss" @click="skip">Last dungeon boss (testing)</button>
</template>

<style scoped>
.skip-boss {
  align-self: flex-start;
  font-size: 0.8em;
  opacity: 0.7;
  border: 1px dashed var(--border);
  background: transparent;
  color: inherit;
  padding: 0.3rem 0.6rem;
  cursor: pointer;
}

.skip-boss:hover {
  opacity: 1;
}
</style>
