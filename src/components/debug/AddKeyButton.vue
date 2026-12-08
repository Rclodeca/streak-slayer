<script setup lang="ts">
import { useDungeonKeys } from '../../composables/useDungeonKeys';

// Gives one dungeon key, with its Key won screen, to test the key path.
const { giveKey } = useDungeonKeys();
</script>

<template>
  <button type="button" class="add-key" @click="giveKey()">+1 key (testing)</button>
</template>

<style scoped>
.add-key {
  align-self: flex-start;
  font-size: 0.8em;
  opacity: 0.7;
  border: 1px dashed var(--border);
  background: transparent;
  color: inherit;
  padding: 0.3rem 0.6rem;
  cursor: pointer;
}

.add-key:hover {
  opacity: 1;
}
</style>
