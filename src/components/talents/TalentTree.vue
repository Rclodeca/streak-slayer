<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue';
import { TALENT_DEFS, TALENT_SHOOTS, talentMaxRank, talentRanksInShoot, talentRank } from '../../game-engine';
import type { TalentDef, TalentId, TalentShoot } from '../../game-engine';
import { useTalentFx } from '../../composables/useTalentFx';
import { useCharacterStore } from '../../store/characterStore';
import { useTabStore } from '../../store/tabStore';
import TalentCell from './TalentCell.vue';
import TalentNodeModal from './TalentNodeModal.vue';
import { SHOOT_LOOK, talentState } from './talentDisplay';

// The tree itself (docs/mockups/pixel-talents.html, Plinths): the hero's tree for
// this run, one shoot at a time. The shoot's trunk grows up from its first node to
// its ★ with the offshoots to either side, turning brass up to the nodes with
// ranks. Three plinths at the foot pick the shoot, in thumb reach. It opens
// scrolled to the bottom, the first node. Tapping a node opens its popup
// (TalentNodeModal). TalentSection puts it on the page on a phone, in a modal on
// a wider screen. When the popup closes, the tree plays what its buys set off
// (useTalentFx; docs/mockups/spend-feedback-2.html): a node's last rank shows it
// Mastered, then a light runs along the trunk or branch from the node that opened
// each new node, which stays drawn locked until the light reaches it and it pops open.
const characterStore = useCharacterStore();
const tabStore = useTabStore();
const character = computed(() => characterStore.character);

/** The shoot shown first: the one with the most ranks bought, Damage on a tie. */
function busiestShoot(): TalentShoot {
  return TALENT_SHOOTS.reduce((best, shoot) => (talentRanksInShoot(character.value, shoot) > talentRanksInShoot(character.value, best) ? shoot : best));
}
const shoot = ref<TalentShoot>(busiestShoot());
const selected = ref<TalentDef | null>(null);

const fx = useTalentFx();
/** Nodes a buy opened, drawn locked until their light arrives. */
const held = ref<TalentId[]>([]);
const masteredId = ref<TalentId | null>(null);
const opening = ref<TalentId[]>([]);
/** The trunk halves and branches the light is running along: `<node>:up`, `<node>:down`, `br:<offshoot>`. */
const flowing = ref<string[]>([]);

const stateOf = (def: TalentDef) => (fx.opened.value.includes(def.id) || held.value.includes(def.id) ? 'locked' : talentState(character.value, def));
const fxOf = (def: TalentDef) => (masteredId.value === def.id ? 'mastered' : opening.value.includes(def.id) ? 'opening' : null);

const MASTERED_MS = 1300;
const FLOW_MS = 650;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The way to `id` from the node that opened it: an offshoot's branch, or the trunk from the main node below. */
function wayTo(id: TalentId): string[] {
  const def = TALENT_DEFS.find((entry) => entry.id === id);
  if (!def) return [];
  if (def.kind === 'offshoot') return [`br:${id}`];
  const climb = TALENT_DEFS.filter((other) => other.shoot === def.shoot && other.kind === 'main').concat(TALENT_DEFS.filter((other) => other.shoot === def.shoot && other.kind === 'top'));
  const below = climb[climb.findIndex((other) => other.id === id) - 1];
  return below ? [`${below.id}:up`, `${id}:down`] : [];
}

async function playBuys() {
  const { opened, mastered } = fx.take();
  held.value = opened;
  if (mastered) {
    masteredId.value = mastered;
    setTimeout(() => masteredId.value === mastered && (masteredId.value = null), 2700);
    if (opened.length) await wait(MASTERED_MS);
  }
  if (!opened.length) return;
  flowing.value = opened.flatMap(wayTo);
  await wait(FLOW_MS);
  held.value = [];
  opening.value = opened;
  await wait(900);
  flowing.value = [];
  opening.value = [];
}
watch(selected, (now, was) => {
  if (was && !now) playBuys();
});

interface Row {
  node: TalentDef;
  /** Offshoots to the right and to the left of the trunk. */
  right?: TalentDef;
  left?: TalentDef;
  /** Whether a trunk runs on above this node (every node but the ★). */
  hasUp: boolean;
  /** The trunk's half above this node is brass when the node above has a rank; the half below when this one has. */
  litUp: boolean;
  litDown: boolean;
  /** The branches are brass once the main node they hang off has a rank. */
  litBranch: boolean;
}

/**
 * The shoot's rows from the ★ down to its first node. A lone offshoot alternates
 * sides up the trunk, starting on the right; a pair takes both sides.
 */
const rows = computed<Row[]>(() => {
  const defs = TALENT_DEFS.filter((def) => def.shoot === shoot.value);
  const climb = [...defs.filter((def) => def.kind === 'main'), ...defs.filter((def) => def.kind === 'top')];
  const ranked = (def: TalentDef) => talentRank(character.value, def.id) > 0;
  let lone = 0;
  return climb
    .map((node, i): Row => {
      const offs = defs.filter((def) => def.parent === node.id);
      let right: TalentDef | undefined = offs[0];
      let left: TalentDef | undefined = offs[1];
      if (offs.length === 1) [right, left] = lone++ % 2 === 0 ? [offs[0], undefined] : [undefined, offs[0]];
      const above = climb[i + 1];
      return { node, right, left, hasUp: above !== undefined, litUp: above !== undefined && ranked(above), litDown: ranked(node), litBranch: ranked(node) };
    })
    .reverse();
});

function pick(next: TalentShoot) {
  shoot.value = next;
}

// The tree opens at the bottom: the first node, and the plinth it grows from.
const tree = ref<HTMLElement | null>(null);
function scrollToBottom() {
  // On a phone the tree scrolls itself; in the modal, the modal's body does.
  for (const box of [tree.value, tree.value?.closest<HTMLElement>('.modal-scroll')]) if (box) box.scrollTop = box.scrollHeight;
}
onMounted(scrollToBottom);
watch([shoot, () => tabStore.tab], () => nextTick(scrollToBottom));

/** Where the brass root meets each plinth along the 366-wide drawing: a sixth, a half and five sixths across. */
const ROOT_X: Record<TalentShoot, number> = { damage: 61, tank: 183, support: 305 };
</script>

<template>
  <div class="talent-tree-view">
    <div ref="tree" class="talent-tree">
      <div class="trunk">
        <div v-for="row in rows" :key="row.node.id" class="trunk-row">
          <span v-if="row.hasUp" class="seg up" :class="{ lit: row.litUp, flow: flowing.includes(`${row.node.id}:up`) }" />
          <span class="seg down" :class="{ lit: row.litDown, flow: flowing.includes(`${row.node.id}:down`) }" />
          <template v-for="side in (['left', 'right'] as const)" :key="side">
            <template v-if="row[side]">
              <span class="br" :class="[side === 'right' ? 'r' : 'l', { lit: row.litBranch, flow: flowing.includes(`br:${row[side]!.id}`) }]" />
              <TalentCell
                :def="row[side]!"
                :state="stateOf(row[side]!)"
                :rank="talentRank(character, row[side]!.id)"
                :max="talentMaxRank(character, row[side]!)"
                :place="side === 'right' ? 'rgt' : 'lft'"
                :fx="fxOf(row[side]!)"
                @pick="selected = row[side]!"
              />
            </template>
          </template>
          <TalentCell :def="row.node" :state="stateOf(row.node)" :rank="talentRank(character, row.node.id)" :max="talentMaxRank(character, row.node)" place="mid" :fx="fxOf(row.node)" @pick="selected = row.node" />
        </div>
      </div>
    </div>

    <div class="talent-foot">
      <svg class="stand" viewBox="0 0 366 18" preserveAspectRatio="none" aria-hidden="true">
        <path :d="`M183 0 V8 H${ROOT_X[shoot]} V18`" fill="none" stroke-width="4" vector-effect="non-scaling-stroke" />
      </svg>
      <div class="plinths" role="group" aria-label="Shoots">
        <button
          v-for="id in TALENT_SHOOTS"
          :key="id"
          type="button"
          class="pl"
          :class="{ on: id === shoot }"
          :style="{ '--c': SHOOT_LOOK[id].color }"
          :aria-pressed="id === shoot"
          @click="pick(id)"
        >
          <span class="pl-name"><component :is="SHOOT_LOOK[id].icon" :size="14" aria-hidden="true" />{{ SHOOT_LOOK[id].name }}</span>
          <b>{{ talentRanksInShoot(character, id) }} spent</b>
        </button>
      </div>
    </div>
    <TalentNodeModal :def="selected" @close="selected = null" />
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.talent-tree-view {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.trunk {
  max-width: 420px;
  margin: 0 auto;
  padding: 4px 0 8px;
}

/* A node a row, the trunk behind it in two halves and any offshoots to the sides. */
.trunk-row {
  position: relative;
  display: grid;
  grid-template-columns: 1fr 96px 1fr;
}

.seg {
  position: absolute;
  left: 50%;
  z-index: 0;
  width: 4px;
  margin-left: -2px;
  height: 50%;
}

.seg.up {
  top: 0;
}

.seg.down {
  bottom: 0;
}

.br {
  position: absolute;
  top: 31px;
  z-index: 0;
  height: 3px;
}

.br.r {
  left: calc(50% + 26px);
  width: calc((100% - 96px) / 4);
}

.br.l {
  right: calc(50% + 26px);
  width: calc((100% - 96px) / 4);
}

/* The light to a node a buy opened: brass runs up the trunk (the lower node's
   upper half, then the opened one's lower half) or out along the branch, and fades. */
.seg.flow::after,
.br.flow::after {
  content: '';
  position: absolute;
  inset: 0;
  background: var(--brass);
  box-shadow: 0 0 6px var(--brass);
}

.seg.flow::after {
  transform-origin: bottom;
  animation:
    flow-y 0.3s ease-in both,
    flow-out 0.35s 0.7s forwards;
}

.seg.down.flow::after {
  animation-delay: 0.3s, 0.7s;
}

.br.flow::after {
  animation:
    flow-x 0.45s ease-in both,
    flow-out 0.35s 0.7s forwards;
}

.br.r.flow::after {
  transform-origin: left;
}

.br.l.flow::after {
  transform-origin: right;
}

@keyframes flow-y {
  from {
    transform: scaleY(0);
  }
}

@keyframes flow-x {
  from {
    transform: scaleX(0);
  }
}

@keyframes flow-out {
  to {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .seg.flow::after,
  .br.flow::after {
    animation: flow-out 0.35s 0.7s forwards;
  }
}

.talent-foot {
  position: relative;
}

.stand {
  display: block;
  width: 100%;
  height: 18px;
  overflow: visible;
}

.plinths {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  align-items: end;
}

.pl {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-height: 50px;
  padding: 0;
  border: 0;
  color: inherit;
  cursor: pointer;
}

.pl.on {
  min-height: 64px;
}

.pl-name {
  display: flex;
  align-items: center;
  gap: 5px;
}

/* Only the tree scrolls, so the plinths stay in reach: in the modal on a wide
   screen it stops at a share of the window; on a phone the banner and plinths
   stay put and it fills what they leave (AppShell hands the tab the whole box). */
.talent-tree {
  max-height: 60vh;
  overflow-y: auto;
  scrollbar-width: none;
}

@media (max-width: 820px) {
  .talent-tree {
    flex: 1;
    min-height: 0;
    max-height: none;
  }
}
</style>
