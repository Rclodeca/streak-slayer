<script setup lang="ts">
import { computed } from 'vue';
import { characterGold, talentMaxRank, talentRank } from '../../game-engine';
import type { TalentDef } from '../../game-engine';
import { useTalentPurchase } from '../../composables/useTalentPurchase';
import { useCharacterStore } from '../../store/characterStore';
import Modal from '../ui/Modal.vue';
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

function learn() {
  if (props.def) purchase.buy(props.def.id);
}
</script>

<template>
  <Modal :model-value="def !== null" title="Talent" max-width="360px" @update:model-value="emit('close')">
    <div v-if="def && look" class="talent-popup">
      <div class="nhead n" :class="state">
        <span class="sock" :style="{ '--c': look.color }"><component :is="look.icon" :size="28" aria-hidden="true" /></span>
        <div class="rt">
          <span class="nm">{{ def.name }}</span>
          <span class="pips" aria-hidden="true"><i v-for="n in max" :key="n" class="pip" :class="{ lit: n <= rank }" /></span>
        </div>
      </div>
      <p class="desc">{{ talentDescription(def) }}</p>
      <div class="plates">
        <div class="plate now">
          <small>Now · {{ rank }}/{{ max }}</small>
          <span>{{ talentAmount(def, rank) }}</span>
        </div>
        <div class="plate next" :class="{ done: full }">
          <small>Next · {{ Math.min(rank + 1, max) }}/{{ max }}</small>
          <span>{{ full ? '—' : talentAmount(def, rank + 1) }}</span>
        </div>
      </div>
      <p v-if="!full" class="have">
        <small>You have</small>
        <span :aria-label="`${gold} gold`"><StatIcon name="gold" :size="14" />{{ gold.toLocaleString('en-US') }}</span>
        <span :aria-label="`${purchase.points.value} runes`"><StatIcon name="runes" :size="14" />{{ purchase.points.value }}</span>
      </p>
      <button type="button" class="learn shop-buy" :class="{ spent: full }" :disabled="!canLearn" @click="learn">
        <template v-if="full">Full</template>
        <template v-else>
          <span class="verb">Learn</span>
          <span class="price gold" :class="{ short: shortGold }" :aria-label="`${price} gold`"><StatIcon name="gold" :size="13" />{{ price.toLocaleString('en-US') }}</span>
          <span class="sep" aria-hidden="true" />
          <span class="price runes" :class="{ short: shortRune }" aria-label="1 rune"><StatIcon name="runes" :size="13" />1</span>
        </template>
      </button>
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

.have {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  margin: -4px 0 12px;
}

.have span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
</style>
