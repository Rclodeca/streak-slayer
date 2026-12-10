<script setup lang="ts">
import { KeyRound } from 'lucide-vue-next';
import { useDungeonKeys } from '../../composables/useDungeonKeys';
import { useBodyScrollLock } from '../../composables/useBodyScrollLock';
import { useModalPriority } from '../../composables/useModalPriority';

// A dungeon key just given, on its own screen as a won relic is
// (ItemBoughtReveal; docs/mockups/dungeon-keys.html, 3): the key in a socket
// over rays, what it does and where it came from, until the player taps
// anywhere. Mounted once in AppShell.
const { won, dismissKey } = useDungeonKeys();
const { keyRevealVisible } = useModalPriority();
useBodyScrollLock(() => keyRevealVisible.value && !!won.value);
</script>

<template>
  <Teleport to="body">
    <div v-if="keyRevealVisible && won" class="key-reveal" role="dialog" aria-modal="true" aria-label="Dungeon Key won" @click="dismissKey">
      <span class="rays" aria-hidden="true" />
      <span class="kicker">Key won</span>
      <span class="socket"><KeyRound :size="64" :stroke-width="2" aria-hidden="true" /></span>
      <strong class="name">Dungeon Key</strong>
      <span class="line">Opens any door, for good.</span>
      <span v-if="won.from" class="from">{{ won.from }}</span>
      <button type="button" class="onward primary-button" @click.stop="dismissKey">Onward</button>
    </div>
  </Teleport>
</template>

<style scoped>
.key-reveal {
  --key: #e9c46a;
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: env(safe-area-inset-top, 0px) 16px env(safe-area-inset-bottom, 0px);
  overflow: hidden;
  background: rgba(2, 3, 6, 0.86);
  text-align: center;
  animation: fade-in 0.2s;
}

.rays {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 560px;
  height: 560px;
  margin: -320px 0 0 -280px;
  opacity: 0.55;
  background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--key) 60%, transparent) 0 6deg, transparent 6deg 22.5deg);
  -webkit-mask: radial-gradient(circle, #000 10%, transparent 60%);
  mask: radial-gradient(circle, #000 10%, transparent 60%);
  animation: spin 14s linear infinite;
  pointer-events: none;
}

.kicker {
  position: relative;
  font: 700 0.6875rem var(--heading);
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--key);
  animation: rise 0.4s 0.35s both;
}

.socket {
  position: relative;
  width: 140px;
  height: 140px;
  display: grid;
  place-items: center;
  color: var(--key);
  clip-path: var(--px3);
  background: radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--key) 45%, #0a0a14) 0, #07070e 82%);
  box-shadow:
    inset 0 0 0 2px color-mix(in srgb, var(--key) 82%, #000),
    inset 4px 4px 0 rgba(0, 0, 0, 0.5),
    inset -4px -4px 0 color-mix(in srgb, var(--key) 52%, #000);
  animation: drop 0.5s cubic-bezier(0.2, 1.6, 0.5, 1) both;
}

.socket svg {
  filter: drop-shadow(0 0 8px color-mix(in srgb, var(--key) 60%, transparent));
}

.name {
  position: relative;
  margin-top: 8px;
  font: 700 1.375rem var(--serif);
  color: var(--text-h);
  animation: rise 0.4s 0.25s both;
}

.line {
  position: relative;
  font: 500 0.9375rem var(--serif);
  color: var(--text);
  animation: rise 0.4s 0.3s both;
}

.from {
  position: relative;
  margin-top: 4px;
  font: 700 0.8125rem var(--sans);
  color: var(--text);
  opacity: 0.75;
  animation: rise 0.4s 0.45s both;
}

.onward {
  position: relative;
  width: 200px;
  min-height: 48px;
  margin-top: 18px;
  animation: rise 0.4s 0.6s both;
}

@keyframes fade-in {
  from {
    opacity: 0;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes drop {
  from {
    transform: translateY(-60px) scale(0.6);
    opacity: 0;
  }
}

@keyframes rise {
  from {
    transform: translateY(8px);
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .key-reveal,
  .rays,
  .kicker,
  .socket,
  .name,
  .line,
  .from,
  .onward {
    animation: none;
  }
}
</style>
