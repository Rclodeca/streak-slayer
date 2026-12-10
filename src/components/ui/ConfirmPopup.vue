<script setup lang="ts">
import Modal from './Modal.vue';

// Every "are you sure?" (docs/mockups/ui-consistency.html, 3A): a small centred
// window, the question as its title, a line under it, then Cancel and the
// action side by side, the action crimson. A tap outside cancels too. Above
// whatever opened it (`over`). `tone` is a class on the body (a prestige
// rank's colours); the `action` slot swaps in a key of its own (Prestige's).
defineProps<{ modelValue: boolean; title: string; action?: string; tone?: string }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; confirm: [] }>();
</script>

<template>
  <Modal :model-value="modelValue" :title="title" over hide-close max-width="360px" @update:model-value="emit('update:modelValue', $event)">
    <div class="confirm-body" :class="tone">
      <slot />
      <div class="confirm-acts">
        <button type="button" class="cancel-button" @click="emit('update:modelValue', false)">Cancel</button>
        <slot name="action">
          <button type="button" class="confirm-action" @click="emit('confirm')">{{ action }}</button>
        </slot>
      </div>
    </div>
  </Modal>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.confirm-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  text-align: center;
}

.confirm-body :slotted(p) {
  margin: 0;
}

.confirm-acts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 4px;
}

.confirm-acts > :deep(*) {
  min-height: 48px;
}
</style>
