<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { characterGold, talentMaxRank, talentRank } from '../../game-engine';
import type { TalentDef } from '../../game-engine';
import { pay } from '../../composables/useMoneyFlight';
import { useTalentPurchase } from '../../composables/useTalentPurchase';
import { useCharacterStore } from '../../store/characterStore';
import Modal from '../ui/Modal.vue';
import PixelBurst from '../ui/PixelBurst.vue';
import StatIcon from '../ui/StatIcon.vue';
import { TALENT_LOOK, talentAmount, talentDescription, talentState } from './talentDisplay';

// A node's popup (docs/mockups/pixel-talents.html, "Tap a node"): what it does,
// what the rank in hand gives and what the next would. A bought rank can't be
// taken back, so Learn, with the next rank's price on it, is the confirm: the
// tap on the node, then this one. It stays up so the next rank is one more tap,
// and greys out when it can't be bought, red on whichever price is short.
// The key is the Shop's buy key (docs/mockups/talent-learn.html), so a price
// reads the same everywhere: the gold, then the rune (docs/mockups/
// talent-points.html, Runes · Quiet), with what the hero holds over it.
// A rank landing flares the socket, slams its pip in and rolls the numbers over
// (docs/mockups/spend-feedback.html, 2A); the last rank closes the popup instead,
// and the tree shows the node Mastered (TalentTree).
const props = defineProps<{ def: TalentDef | null }>();
const emit = defineEmits<{ close: [] }>();
const characterStore = useCharacterStore();
const purchase = useTalentPurchase();

const rank = computed(() => (props.def ? talentRank(characterStore.character, props.def.id) : 0));
const look = computed(() => (props.def ? TALENT_LOOK[props.def.id] : null));
const max = computed(() => (props.def ? talentMaxRank(characterStore.character, props.def) : 0));
const full = computed(() => !!props.def && rank.value >= max.value);
const state = computed(() => (props.def ? talentState(characterStore.character, props.def) : 'open'));
const canLearn = computed(() => !!props.def && purchase.canBuy(props.def.id));
const gold = computed(() => characterGold(characterStore.character));
// A rank's gold; it also takes one rune.
const price = computed(() => (props.def ? purchase.goldFor(props.def.id) : 0));
// Open and not full, so only what the hero holds stands in the way.
const open = computed(() => !full.value && state.value !== 'locked');
const shortGold = computed(() => open.value && gold.value < price.value);
const shortRune = computed(() => open.value && purchase.points.value < 1);

// Bumped per rank learned, to replay the flare.
const learned = ref(0);
watch(
  () => props.def?.id,
  () => (learned.value = 0),
);
// The gold flies into Learn before it is paid (useMoneyFlight), then the rank flares.
function learn() {
  const def = props.def;
  if (!def) return;
  void pay('gold', price.value, () => purchase.buy(def.id)).then((bought) => {
    if (!bought) return;
    if (full.value) emit('close');
    else learned.value++;
  });
}
</script>

<template>
  <Modal :model-value="def !== null" purse sheet fit hide-close title="Talent" max-width="360px" @update:model-value="emit('close')">
    <div v-if="def && look" class="talent-popup">
      <div class="nhead n" :class="state">
        <span class="sock-wrap">
          <span :key="learned" class="sock" :class="{ flare: learned }" :style="{ '--c': look.color }"><component :is="look.icon" :size="28" aria-hidden="true" /></span>
          <PixelBurst v-if="learned" :key="learned" :color="look.color" :count="16" :spread="56" />
        </span>
        <div class="rt">
          <span class="nm">{{ def.name }}</span>
          <span class="pips" aria-hidden="true"><i v-for="n in max" :key="`${n}-${n === rank ? learned : 0}`" class="pip" :class="{ lit: n <= rank, new: learned && n === rank }" /></span>
        </div>
      </div>
      <p class="desc">{{ talentDescription(def) }}</p>
      <div class="plates">
        <div class="plate now">
          <small>Now · {{ rank }}/{{ max }}</small>
          <span :key="rank" :class="{ roll: learned }">{{ talentAmount(def, rank) }}</span>
        </div>
        <div class="plate next" :class="{ done: full }">
          <small>Next · {{ Math.min(rank + 1, max) }}/{{ max }}</small>
          <span :key="rank" :class="{ roll: learned }">{{ full ? '—' : talentAmount(def, rank + 1) }}</span>
        </div>
      </div>
      <button type="button" class="learn shop-buy" :class="{ spent: full }" :disabled="!canLearn" @click="learn">
        <template v-if="full">Full</template>
        <template v-else>
          <span class="verb">Learn</span>
          <span class="price gold" :class="{ short: shortGold }" :aria-label="`${price} gold`"><StatIcon name="gold" :size="13" />{{ price.toLocaleString('en-US') }}</span>
          <span class="sep" aria-hidden="true" />
          <span class="price runes" :class="{ short: shortRune }" aria-label="1 rune"><StatIcon name="runes" :size="13" />1</span>
        </template>
      </button>
      <button type="button" class="cancel-button picker-cancel" @click="emit('close')">{{ learned || full ? 'Close' : 'Cancel' }}</button>
    </div>
  </Modal>
</template>

<style scoped>
.nhead {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.sock {
  display: grid;
  place-items: center;
  flex: none;
  width: 60px;
  height: 60px;
  color: var(--c);
}

.sock-wrap {
  position: relative;
  flex: none;
}

/* A rank landing (2A): the socket flares, its pip slams in, the numbers roll over. */
.sock.flare {
  animation: flare 0.55s;
}

.pip.new {
  animation: pip-in 0.4s cubic-bezier(0.2, 1.8, 0.5, 1);
}

.plate .roll {
  display: inline-block;
  animation: roll 0.4s 0.1s both;
}

@keyframes flare {
  30% {
    filter: brightness(2.2);
    transform: scale(1.1);
  }
}

@keyframes pip-in {
  from {
    transform: scale(2.2);
    filter: brightness(2);
  }
}

@keyframes roll {
  from {
    opacity: 0;
    transform: translateY(-8px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .sock.flare,
  .pip.new,
  .plate .roll {
    animation: none;
  }
}

.rt {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pips {
  display: inline-flex;
  gap: 3px;
}

.pip {
  width: 6px;
  height: 6px;
  border: 1.5px solid var(--brass);
}

.pip.lit {
  background: var(--brass);
}

.desc {
  margin: 0 0 14px;
}

.plates {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-bottom: 16px;
}

.plate {
  padding: 8px 10px;
}

.plate small {
  display: block;
  margin-bottom: 2px;
}

.learn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
}

.price {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sep {
  width: 1px;
  height: 18px;
  background: currentColor;
  opacity: 0.35;
}

/* Cancel under the buy key, in stone, as the shop item's sheet. */
.picker-cancel {
  display: block;
  width: 100%;
  min-height: 44px;
  margin-top: 8px;
}
</style>
