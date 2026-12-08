<script setup lang="ts">
import { computed } from 'vue';
import { Coins, Shirt, Sword } from 'lucide-vue-next';
import { describeItemBonusParts, ITEM_CATALOG } from '../../game-engine';
import type { DungeonDef } from '../../game-engine';
import ItemSparks from '../ui/ItemSparks.vue';
import { baseSpriteUrl } from '../ui/spriteUrl';

// What clearing a dungeon pays, relic first (docs/mockups/dungeons-2.html): the
// relic drawn the way the shop draws one, then the guaranteed epic, the arena
// skin (its art kept hidden; "Owned" once won) and the six bosses' gold. Inside
// a run (`live`) the gold counts up: earned / total.
// Boss V's epic drops once per account: after that its row is dimmed.
const props = defineProps<{ def: DungeonDef; mode: 'preview' | 'live' | 'won'; earned: number; total: number; skinOwned: boolean; epicTaken?: boolean }>();

const relic = computed(() => ITEM_CATALOG.find((item) => item.id === props.def.relicId)!);
const fmt = (n: number) => n.toLocaleString('en-US');
// The relic's stats alone (its effect has its own line), as the mock: "+25% health · +20% healing".
const stats = computed(() => describeItemBonusParts(relic.value).map((part) => `${part.text} ${part.label.toLowerCase()}`).join(' · '));
</script>

<template>
  <div class="label grp">Clear rewards</div>
  <div class="card also clear-rewards">
    <div class="show">
      <span class="big-ic sock relic"><ItemSparks rarity="relic" :seed="1" /><img :src="baseSpriteUrl(relic.icon)" alt="" /></span>
      <div>
        <span class="rar">Relic</span>
        <div class="rn">{{ relic.name }}</div>
        <div class="rs">{{ stats }}</div>
        <div class="rf">{{ relic.effectText }}</div>
      </div>
    </div>
    <div class="ar" :class="{ owned: epicTaken }"><span class="ic sock epic"><Sword :size="20" /></span><span class="t">Guaranteed Epic</span></div>
    <div class="ar" :class="{ owned: skinOwned }">
      <span class="ic skin"><Shirt :size="20" /></span><span class="t">Exclusive Arena Skin</span><span v-if="skinOwned" class="st dim">Owned</span>
    </div>
    <div class="ar">
      <span class="ic gold"><Coins :size="22" /></span>
      <span v-if="mode === 'live'" class="t">{{ fmt(earned) }} <span class="of">/ {{ fmt(total) }}</span> Gold</span>
      <span v-else class="t">{{ fmt(total) }} Gold</span>
    </div>
  </div>
</template>
