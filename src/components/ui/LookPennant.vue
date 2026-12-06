<script setup lang="ts">
// A bought look's name, hung over its place while it plays in (useSkinUnveil;
// docs/mockups/spend-feedback.html, 1B): "New look" and the name on a dark
// pennant that drops in at the top, stays a moment and fades. The holder
// positions it and remounts it per look.
defineProps<{ name: string }>();
</script>

<template>
  <div class="look-pennant" role="status"><small>New look</small><b>{{ name }}</b></div>
</template>

<style scoped>
.look-pennant {
  position: absolute;
  left: 50%;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 6px 18px 10px;
  background: #141925;
  clip-path: polygon(0 0, 100% 0, 100% 80%, 50% 100%, 0 80%);
  box-shadow: inset 0 2px 0 color-mix(in srgb, var(--icon-gem) 70%, #000);
  transform: translateX(-50%);
  pointer-events: none;
  animation:
    pennant-in 0.35s cubic-bezier(0.2, 1.6, 0.5, 1) both,
    pennant-out 0.4s 2.3s forwards;
}

.look-pennant small {
  font: 700 0.5625rem 'Cinzel', serif;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: var(--icon-gem);
}

.look-pennant b {
  font: 700 0.9375rem 'Alegreya', serif;
  color: #f0f3f7;
  white-space: nowrap;
}

@keyframes pennant-in {
  from {
    opacity: 0;
    transform: translate(-50%, -14px);
  }
}

@keyframes pennant-out {
  to {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .look-pennant {
    animation: pennant-out 0.4s 2.3s forwards;
  }
}
</style>
