<script setup lang="ts">
import { TITLE_CARD_MS, useTitleCard } from '../../composables/useTitleCard';

// The fade into and out of a dungeon (see useTitleCard), over everything.
const { card } = useTitleCard();
</script>

<template>
  <Teleport to="body">
    <div v-if="card" :key="card.key" class="title-card-fade" :style="{ '--dur': `${TITLE_CARD_MS}ms` }" aria-live="polite">
      <span class="bg" />
      <div class="in">
        <div class="rule"><i /></div>
        <div class="big">{{ card.title }}</div>
        <div class="rule"><i /></div>
        <small v-if="card.sub">{{ card.sub }}</small>
      </div>
    </div>
  </Teleport>
</template>
