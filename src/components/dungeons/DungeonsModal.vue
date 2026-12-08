<script setup lang="ts">
import { computed, ref } from 'vue';
import { Check, ChevronLeft, Gem, Lock } from 'lucide-vue-next';
import { DUNGEON_GEMS, DUNGEONS, dungeonBought, ITEM_CATALOG } from '../../game-engine';
import type { DungeonDef, DungeonId } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useToast } from '../../composables/useToast';
import Modal from '../ui/Modal.vue';
import { baseSpriteUrl } from '../ui/spriteUrl';
import ClearRewards from './ClearRewards.vue';
import DungeonLedger from './DungeonLedger.vue';
import { goldThrough } from './dungeonGold';

// The castle button's dungeons (docs/mockups/dungeons-2.html): the doorway
// list (A), then a dungeon's title card (C) with its ledger, Clear rewards and
// Enter. An unbought dungeon's Enter carries its gem price: one tap buys it for
// good and goes in. `entered` fires once the run has begun (the shell plays
// the title-card fade).
defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; entered: [id: DungeonId] }>();

const accountStore = useAccountStore();
const bossStore = useBossStore();
const { enterDungeon } = useCombatActions();
const toast = useToast();

const picked = ref<DungeonDef | null>(null);

const progress = (def: DungeonDef) => accountStore.account.dungeons?.[def.id] ?? {};
const stateOf = (def: DungeonDef) => (progress(def).cleared ? 'cleared' : dungeonBought(accountStore.account, def.id) ? 'open' : 'buy');

// The preview is priced from the road boss now: boss I at its power, each next one a step on.
const start = computed(() => bossStore.boss.index);
const firstBeaten = computed(() => (picked.value ? (progress(picked.value).beaten ?? []) : []));
const skinOwned = computed(() => !!picked.value && (accountStore.account.ownedSkinIds ?? []).includes(picked.value.skinId));

function close() {
  picked.value = null;
  emit('update:modelValue', false);
}

function enter() {
  const def = picked.value;
  if (!def) return;
  if (!enterDungeon(def.id)) {
    toast.show({ icon: 'gems', title: 'Not enough gems', text: `${DUNGEON_GEMS} to open`, tone: 'var(--icon-gem)' });
    return;
  }
  close();
  emit('entered', def.id);
}

const relicOf = (def: DungeonDef) => ITEM_CATALOG.find((item) => item.id === def.relicId)!;

// The title card's name over two lines: "The" on its own, as on the mock.
const titleLines = (name: string) => name.replace(/^The /, 'The\n').split('\n');
</script>

<template>
  <Modal :model-value="modelValue && !picked" title="Dungeons" sheet tall @update:model-value="(open) => !open && close()">
    <div class="dungeon-list">
      <div v-for="def in DUNGEONS" :key="def.id" class="card dcard" :class="stateOf(def)" role="button" tabindex="0" @click="picked = def" @keydown.enter="picked = def">
        <span class="door"><img :class="{ sil: stateOf(def) !== 'cleared' }" :src="baseSpriteUrl(def.bosses[def.bosses.length - 1].sprite)" alt="" /></span>
        <div class="mid">
          <span class="nm2">{{ def.name }}</span>
          <span class="line">{{ def.line }}</span>
          <div class="foot">
            <span class="mini-relic"><img :src="baseSpriteUrl(relicOf(def).icon)" alt="" />{{ relicOf(def).name }}</span>
            <span v-if="stateOf(def) === 'cleared'" class="st"><Check :size="13" :stroke-width="3" />Cleared</span>
            <span v-else-if="stateOf(def) === 'buy'" class="tag"><Gem :size="13" class="gem" />{{ DUNGEON_GEMS }}</span>
          </div>
        </div>
      </div>
      <div class="card dcard locked" aria-disabled="true">
        <span class="door"><span class="lk"><Lock :size="18" /></span></span>
        <div class="mid">
          <span class="nm2">More to come</span>
          <span class="line">Other doors are still sealed.</span>
        </div>
      </div>
    </div>
  </Modal>

  <Teleport to="body">
    <div v-if="modelValue && picked" class="dungeon-scr dungeon-enter" role="dialog" :aria-label="picked.name">
      <button type="button" class="x back" aria-label="Back" @click="picked = null"><ChevronLeft :size="22" /></button>
      <div class="card-t">
        <div class="rule"><i /></div>
        <h2 class="big"><template v-for="(line, i) in titleLines(picked.name)" :key="i"><br v-if="i > 0" />{{ line }}</template></h2>
        <div class="rule"><i /></div>
        <p class="dn-line">{{ picked.line }}</p>
      </div>
      <DungeonLedger :def="picked" ctx="preview" :current="0" :start="start" :first-beaten="firstBeaten" :skin-owned="skinOwned" />
      <ClearRewards
        :def="picked"
        mode="preview"
        :earned="0"
        :total="goldThrough(start, picked.bosses.length, firstBeaten)"
        :skin-owned="skinOwned"
        :epic-taken="firstBeaten.includes(picked.epicSlot)"
      />
      <div class="acts">
        <button v-if="stateOf(picked) === 'buy'" type="button" class="dungeon-buy" @click="enter">Enter <span class="fee"><Gem :size="14" />{{ DUNGEON_GEMS }}</span></button>
        <button v-else type="button" class="primary-button" @click="enter">Enter</button>
      </div>
    </div>
  </Teleport>
</template>
