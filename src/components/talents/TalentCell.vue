<script setup lang="ts">
import { Lock } from 'lucide-vue-next';
import { talentRankGold } from '../../game-engine';
import type { TalentDef } from '../../game-engine';
import PixelBurst from '../ui/PixelBurst.vue';
import { TALENT_LOOK } from './talentDisplay';
import type { TalentState } from './talentDisplay';

// One node on the tree: its socket, name, a rank's gold and a pip a rank. The whole cell is the
// tap target (TalentSection opens the node's popup). `fx` plays what a buy set off
// (TalentTree; docs/mockups/spend-feedback-2.html): its last rank (Mastered: the pips run
// full, the socket flares brass over rays, rings go out and MASTERED rises under it), or
// the light from the node that opened it arriving (opening: it pops open).
defineProps<{ def: TalentDef; state: TalentState; rank: number; max: number; place: 'lft' | 'mid' | 'rgt'; fx?: 'mastered' | 'opening' | null }>();
defineEmits<{ pick: [] }>();
</script>

<template>
  <div class="cell n" :class="[state, place, { main: place === 'mid', top: def.kind === 'top' }]">
    <button type="button" class="node" :class="fx" :data-talent="def.id" :aria-label="`${def.name}, ${rank} of ${max}`" @click="$emit('pick')">
      <span class="sock-wrap">
        <span v-if="fx === 'mastered'" class="rays" aria-hidden="true" />
        <span class="sock" :style="{ '--c': TALENT_LOOK[def.id].color }">
          <component :is="TALENT_LOOK[def.id].icon" aria-hidden="true" />
          <Lock v-if="state === 'locked'" :size="11" class="lk" aria-hidden="true" />
        </span>
        <template v-if="fx === 'mastered'">
          <span class="ring" aria-hidden="true" />
          <span class="ring late" aria-hidden="true" />
          <PixelBurst color="var(--brass)" :count="18" :spread="64" />
        </template>
        <PixelBurst v-else-if="fx === 'opening'" color="var(--moon-solid)" :count="12" :spread="40" />
      </span>
      <span class="nm">{{ def.name }}</span>
      <span class="cost">{{ talentRankGold(def.id).toLocaleString('en-US') }}</span>
      <span class="pips" aria-hidden="true"><i v-for="n in max" :key="n" class="pip" :class="{ lit: n <= rank }" :style="{ '--i': n }" /></span>
      <span v-if="fx === 'mastered'" class="mastered-label">Mastered</span>
    </button>
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.cell {
  position: relative;
  z-index: 1;
  grid-row: 1;
  display: flex;
  justify-content: center;
  min-width: 0;
}

.cell.lft {
  grid-column: 1;
}

.cell.mid {
  grid-column: 2;
}

.cell.rgt {
  grid-column: 3;
}

.node {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-width: 44px;
  min-height: 44px;
  padding: 6px 2px;
  text-align: center;
  background: none;
  border: 0;
  color: inherit;
  cursor: pointer;
}

.node {
  position: relative;
}

.sock-wrap {
  position: relative;
  display: grid;
  place-items: center;
}

.sock {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: 44px;
  height: 44px;
  color: var(--c);
}

.cell.main .sock {
  width: 52px;
  height: 52px;
}

.cell.top .sock {
  width: 52px;
  height: 52px;
}

.lk {
  position: absolute;
  right: 2px;
  bottom: 2px;
}

/* Its last rank (Mastered): the pips run full, the socket flares over brass rays,
   two rings go out and the word rises under the node, then fades. */
.rays {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 200px;
  height: 200px;
  margin: -100px 0 0 -100px;
  pointer-events: none;
  background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--brass) 70%, transparent) 0 8deg, transparent 8deg 30deg);
  -webkit-mask: radial-gradient(circle, #000 15%, transparent 65%);
  mask: radial-gradient(circle, #000 15%, transparent 65%);
  opacity: 0;
  animation: rays 1.6s 0.35s forwards;
}

.ring {
  position: absolute;
  inset: 0;
  border: 3px solid var(--brass);
  pointer-events: none;
  opacity: 0;
  animation: ring 0.8s 0.35s forwards;
}

.ring.late {
  animation-delay: 0.52s;
}

.mastered .sock {
  animation: flare 0.6s 0.35s;
}

.mastered .pip {
  animation: pip-in 0.3s calc(var(--i) * 0.07s) cubic-bezier(0.2, 1.8, 0.5, 1);
}

.mastered-label {
  position: absolute;
  top: 100%;
  left: 50%;
  z-index: 2;
  padding: 0 4px;
  white-space: nowrap;
  font: 700 0.5625rem 'Cinzel', serif;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--brass);
  background: var(--bg);
  transform: translateX(-50%);
  animation:
    label-in 0.4s 0.5s both,
    label-out 0.5s 2.1s forwards;
}

/* The light from the node that opened it arrives: it pops open. */
.opening .sock {
  animation: unlock 0.5s cubic-bezier(0.2, 1.8, 0.5, 1);
}

@keyframes rays {
  0% {
    opacity: 0;
    transform: rotate(0) scale(0.5);
  }
  20% {
    opacity: 0.9;
  }
  100% {
    opacity: 0;
    transform: rotate(50deg) scale(1.2);
  }
}

@keyframes ring {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
    transform: scale(2.4);
  }
}

@keyframes flare {
  30% {
    filter: brightness(2.6);
    transform: scale(1.14);
  }
}

@keyframes pip-in {
  from {
    transform: scale(2.4);
    filter: brightness(2.5);
  }
}

@keyframes label-in {
  from {
    opacity: 0;
    transform: translate(-50%, 6px);
  }
}

@keyframes label-out {
  to {
    opacity: 0;
  }
}

@keyframes unlock {
  from {
    transform: scale(0.8);
    filter: brightness(2);
  }
}

@media (prefers-reduced-motion: reduce) {
  .rays,
  .ring {
    display: none;
  }

  .mastered .sock,
  .mastered .pip,
  .opening .sock {
    animation: none;
  }

  .mastered-label {
    animation: label-out 0.5s 2.1s forwards;
  }
}

/* The names and pips sit on the page colour, so the trunk passes behind them. */
.nm,
.cost,
.pips {
  position: relative;
}

.pips {
  display: inline-flex;
  gap: 3px;
}

.pip {
  width: 6px;
  height: 6px;
}
</style>
