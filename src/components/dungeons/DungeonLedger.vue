<script setup lang="ts">
import { computed } from 'vue';
import { Check, Coins, Shirt, Sword } from 'lucide-vue-next';
import type { DungeonDef } from '../../game-engine';
import { baseSpriteUrl } from '../ui/spriteUrl';
import { rowGold } from './dungeonGold';

// A dungeon's six bosses, one row each (docs/mockups/dungeons-2.html): numeral,
// sprite, name ("???" until seen), what boss V and VI carry, and the gold on
// the right. Lit = where you are, struck = beaten, red = where you fell.
// Inside a run (sheet, fall) the gold and rewards not won yet are dimmed.
const props = defineProps<{
  def: DungeonDef;
  ctx: 'preview' | 'sheet' | 'clear' | 'fall';
  /** The boss the run is on (0 in a preview). */
  current: number;
  /** The power index boss I is (or would be) made at. */
  start: number;
  /** The bosses beaten at least once on the account, before this run. */
  firstBeaten: readonly number[];
  /** Whether the dungeon's arena skin is owned. */
  skinOwned: boolean;
}>();

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

function state(i: number): 'now' | 'ahead' | 'slain' | 'fell' {
  if (props.ctx === 'clear') return 'slain';
  if (props.ctx === 'preview') return i === 0 ? 'now' : 'ahead';
  if (i < props.current) return 'slain';
  if (i === props.current) return props.ctx === 'fall' ? 'fell' : 'now';
  return 'ahead';
}

const rows = computed(() =>
  props.def.bosses.map((boss, i) => {
    const seen = props.ctx === 'clear' || props.firstBeaten.includes(i) || i <= (props.ctx === 'preview' ? 0 : props.current);
    return { ...boss, numeral: ROMAN[i], state: state(i), seen, gold: rowGold(props.start, i, props.firstBeaten) };
  }),
);
</script>

<template>
  <div class="dungeon-ledger" :class="{ live: ctx === 'sheet' || ctx === 'fall' }">
    <div v-for="(row, i) in rows" :key="i" class="lr" :class="row.state">
      <span class="rn">
        <Check v-if="row.state === 'slain'" :size="15" :stroke-width="3" aria-label="Beaten" />
        <template v-else>{{ row.numeral }}</template>
      </span>
      <span class="lm"><img :class="{ sil: !row.seen }" :src="baseSpriteUrl(row.sprite)" alt="" /></span>
      <span class="ln" :class="{ q: !row.seen }">{{ row.seen ? row.name : '???' }}</span>
      <span v-if="i === def.epicSlot" class="rw sock epic" title="An epic"><Sword :size="18" /></span>
      <template v-if="i === def.bosses.length - 1">
        <span class="rw skin-rw" :class="{ owned: skinOwned }" title="Arena skin"><Shirt :size="18" /></span>
        <span class="rw sock relic" title="Relic"><Sword :size="18" /></span>
      </template>
      <span class="gp">
        <span v-if="row.state === 'slain'" class="won"><Check :size="11" :stroke-width="3" /></span>
        <Coins :size="13" class="coin" />{{ row.gold.toLocaleString('en-US') }}
      </span>
    </div>
  </div>
</template>
