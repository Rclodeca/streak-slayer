<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { Check, ChevronLeft, Gem, KeyRound, Lock, RotateCcw } from 'lucide-vue-next';
import { DUNGEON_GEMS, DUNGEONS, dungeonBought, dungeonKeys, ITEM_CATALOG } from '../../game-engine';
import type { DungeonDef, DungeonId } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { usePhoneLayout } from '../../composables/usePhoneLayout';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import Modal from '../ui/Modal.vue';
import { baseSpriteUrl } from '../ui/spriteUrl';
import ClearRewards from './ClearRewards.vue';
import DungeonLedger from './DungeonLedger.vue';
import { goldThrough } from './dungeonGold';

// The castle button's dungeons (docs/mockups/dungeons-2.html): the doorway
// list (A), then a dungeon's title card (C) with its ledger, Clear rewards and
// Enter. An unbought dungeon's Enter carries its price: one tap opens it for
// good and goes in, with a held key if there is one (docs/mockups/dungeon-keys.html),
// else gems. The keys held show in the list's head and on an unbought door,
// where a key spent flies from them into Enter and turns; with no key the door
// shows the gems held, and one flies into Enter's price the same way
// (docs/mockups/ui-consistency.html, 1A). `entered` fires once
// the run has begun (the shell plays the title-card fade). A bought dungeon not
// yet cleared shows its best so far (docs/mockups/dungeon-list-states.html, A):
// runs always start at boss I, so the bosses ever beaten are the furthest it got.
// A cleared dungeon's title card carries a brass Cleared plate and "Enter again"
// (docs/mockups/dungeon-cleared-enter.html, A).
defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; entered: [id: DungeonId] }>();

const accountStore = useAccountStore();
const bossStore = useBossStore();
const { enterDungeon } = useCombatActions();
// A tall sheet on a phone, a centred window on wider screens (as the Challenges).
const isPhone = usePhoneLayout();

const picked = ref<DungeonDef | null>(null);
const keys = computed(() => dungeonKeys(accountStore.account));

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

// A key (or a gem) on its way from what's held into Enter: the count shows the
// price taken, Enter's slot waits empty, then a flash and sparks as it lands.
const flying = ref<{ left: number; top: number; size: number; gem: boolean } | null>(null);
const sparks = ref<{ left: number; top: number } | null>(null);
const keysEl = ref<HTMLElement | null>(null);
const gemsEl = ref<HTMLElement | null>(null);
const slotEl = ref<HTMLElement | null>(null);
const flyEl = ref<HTMLElement | null>(null);
const enterEl = ref<HTMLElement | null>(null);
const shownKeys = computed(() => keys.value - (flying.value ? 1 : 0));
const shownGems = computed(() => accountStore.account.gems - (flying.value?.gem ? DUNGEON_GEMS : 0));
// Short of gems (and no key): Enter is sunk and dead, its price red, as every buy key. No toast.
const gemsShort = computed(() => accountStore.account.gems < DUNGEON_GEMS);
const withKey = computed(() => !!picked.value && stateOf(picked.value) === 'buy' && keys.value > 0);
const SPARKS = Array.from({ length: 8 }, (_, i) => ({ x: Math.cos((i / 8) * Math.PI * 2) * 28, y: Math.sin((i / 8) * Math.PI * 2) * 22 }));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function enterPaid() {
  if (flying.value) return;
  const gem = !withKey.value;
  const from = (gem ? gemsEl : keysEl).value?.querySelector('svg')?.getBoundingClientRect();
  const to = slotEl.value?.querySelector('svg')?.getBoundingClientRect();
  const still = typeof Element.prototype.animate !== 'function' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!from || !to || still) return enter();
  flying.value = { left: from.left, top: from.top, size: from.width, gem };
  await nextTick();
  const el = flyEl.value!;
  const dx = to.left - from.left + (to.width - from.width) / 2;
  const dy = to.top - from.top + (to.height - from.height) / 2;
  const end = to.width / from.width;
  // Lifts out of what's held, arcs down into Enter's slot; a key turns in it, a gem just lands.
  await el.animate([{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-10px) scale(1.7) rotate(-15deg)' }], { duration: 260, easing: 'ease-out', fill: 'forwards' }).finished;
  await el.animate(
    [
      { transform: 'translate(0, -10px) scale(1.7) rotate(-15deg)' },
      { transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 70}px) scale(2) rotate(-40deg)`, offset: 0.4 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end}) rotate(0deg)` },
    ],
    { duration: 720, easing: 'cubic-bezier(.45,0,.35,1)', fill: 'forwards' },
  ).finished;
  if (!gem) await el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${end}) rotate(0deg)` }, { transform: `translate(${dx}px, ${dy}px) scale(${end * 1.25}) rotate(90deg)` }], { duration: 220, easing: 'ease-in', fill: 'forwards' }).finished;
  enterEl.value?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.9)' }, { filter: 'brightness(1)' }], { duration: 360 });
  sparks.value = { left: to.left + to.width / 2, top: to.top + to.height / 2 };
  await wait(380);
  flying.value = null;
  sparks.value = null;
  enter();
}

function enter() {
  const def = picked.value;
  if (!def) return;
  if (!enterDungeon(def.id)) return;
  close();
  emit('entered', def.id);
}

const relicOf = (def: DungeonDef) => ITEM_CATALOG.find((item) => item.id === def.relicId)!;

// The title card's name over two lines: "The" on its own, as on the mock.
const titleLines = (name: string) => name.replace(/^The /, 'The\n').split('\n');
</script>

<template>
  <Modal :model-value="modelValue && !picked" title="Dungeons" :sheet="isPhone" tall purse max-width="460px" @update:model-value="(open) => !open && close()">
    <template #header-actions>
      <span class="dungeon-keys" :class="{ empty: !keys }" :aria-label="`${keys} keys`"><KeyRound :size="14" aria-hidden="true" />{{ keys }}</span>
    </template>
    <div class="dungeon-list">
      <div v-for="def in DUNGEONS" :key="def.id" class="card dcard" :class="stateOf(def)" role="button" tabindex="0" @click="picked = def" @keydown.enter="picked = def">
        <span class="door"><img :class="{ sil: stateOf(def) !== 'cleared' }" :src="baseSpriteUrl(def.bosses[def.bosses.length - 1].sprite)" alt="" /></span>
        <div class="mid">
          <span class="nm2">{{ def.name }}</span>
          <span class="line">{{ def.line }}</span>
          <div class="foot">
            <span class="mini-relic"><img :src="baseSpriteUrl(relicOf(def).icon)" alt="" />{{ relicOf(def).name }}</span>
            <span v-if="stateOf(def) === 'cleared'" class="st"><Check :size="13" :stroke-width="3" />Cleared</span>
            <span v-else-if="stateOf(def) === 'open'" class="st dim">Best <b>{{ (progress(def).beaten ?? []).length }}/{{ def.bosses.length }}</b></span>
            <span v-else-if="stateOf(def) === 'buy'" class="tag"><KeyRound :size="13" class="key" />1<i> or </i><Gem :size="13" class="gem" />{{ DUNGEON_GEMS }}</span>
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
      <span v-if="stateOf(picked) === 'buy'" class="dungeon-held">
        <span v-if="!withKey" ref="gemsEl" class="dungeon-keys gems" :aria-label="`${shownGems} gems`"><Gem :size="14" aria-hidden="true" />{{ shownGems.toLocaleString('en-US') }}</span>
        <span ref="keysEl" class="dungeon-keys" :class="{ empty: !shownKeys }" :aria-label="`${shownKeys} keys`"><KeyRound :size="14" aria-hidden="true" />{{ shownKeys }}</span>
      </span>
      <div class="card-t">
        <div class="rule"><i /></div>
        <h2 class="big"><template v-for="(line, i) in titleLines(picked.name)" :key="i"><br v-if="i > 0" />{{ line }}</template></h2>
        <div class="rule"><i /></div>
        <p class="dn-line">{{ picked.line }}</p>
        <span v-if="stateOf(picked) === 'cleared'" class="seal"><Check :size="14" :stroke-width="3" aria-hidden="true" />Cleared</span>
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
        <button v-if="withKey" ref="enterEl" type="button" class="dungeon-buy" @click="enterPaid">
          Enter <span ref="slotEl" class="fee key-fee" :class="{ waiting: flying }"><KeyRound :size="14" />1</span>
        </button>
        <button v-else-if="stateOf(picked) === 'buy'" ref="enterEl" type="button" class="dungeon-buy" :class="{ short: gemsShort }" :disabled="gemsShort" @click="enterPaid">
          Enter <span ref="slotEl" class="fee" :class="{ waiting: flying }"><Gem :size="14" />{{ DUNGEON_GEMS }}</span>
        </button>
        <button v-else-if="stateOf(picked) === 'cleared'" type="button" class="primary-button dungeon-again" @click="enter"><RotateCcw :size="16" aria-hidden="true" />Enter again</button>
        <button v-else type="button" class="primary-button" @click="enter">Enter</button>
      </div>
      <span v-if="flying" ref="flyEl" class="key-fly" :class="{ gem: flying.gem }" :style="{ left: `${flying.left}px`, top: `${flying.top}px`, width: `${flying.size}px`, height: `${flying.size}px` }" aria-hidden="true"><Gem v-if="flying.gem" :size="flying.size" /><KeyRound v-else :size="flying.size" /></span>
      <template v-if="sparks">
        <span v-for="(spark, i) in SPARKS" :key="i" class="key-spark" :style="{ left: `${sparks.left - 2}px`, top: `${sparks.top - 2}px`, '--dx': `${spark.x}px`, '--dy': `${spark.y}px` }" aria-hidden="true" />
      </template>
    </div>
  </Teleport>
</template>
