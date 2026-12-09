<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { BookOpen, Castle, ChevronRight, Focus, Gem, Gift, Menu, ScrollText, Settings, Undo2, X } from 'lucide-vue-next';
import { prestigeMark, prestigeRank } from '../../game-engine';
import { useHeroStats } from '../../composables/useHeroStats';
import { usePhoneLayout } from '../../composables/usePhoneLayout';
import { useSkins } from '../../composables/useSkins';
import { useToast } from '../../composables/useToast';
import { useTrialsBadge } from '../../composables/useTrialsBadge';
import { useUndoCheck } from '../../composables/useUndoCheck';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import { useFocusModeStore } from '../../store/focusModeStore';
import { useHighScoreStore } from '../../store/highScoreStore';
import { useLogVisibleStore } from '../../store/logVisibleStore';
import AccountPage from './AccountPage.vue';
import { accountLevel, tierStyle } from './accountSummary';
import HeroInRoom from './HeroInRoom.vue';
import SettingsPage from './SettingsPage.vue';

// The menu (docs/mockups/account-prototype.html): the hamburger opens a drawer
// from the right, over a shade that takes any tap outside it and closes it (so
// what was under it does nothing). On top, the account row, dyed by prestige,
// opens the Account page; then Undo, the log, the Gem shop (where gems and packs
// will be bought; until it's built it opens the Challenges), Challenges, the
// Dungeons (not while the Practice Dummy stands), How to play, Focus
// mode and Settings, which opens the save's export and import. On a phone, Log
// opens the log in a popup; wider screens keep it in the side column, and Show
// log turns it on or off there. The two switches (Focus mode, Show log) keep the
// drawer open, so the change can be seen and flipped back; anything else, the
// X, the shade or Escape closes it. Challenges and Dungeons are also buttons on
// the stage where there's room; where the stage has no Challenges button (Focus
// mode on a phone, and wider screens) the hamburger wears their badge
// (trialsBadge), so the count never shows twice.
// The drawer is teleported to <body>: the button rides inside the pinned stage,
// whose layer would cut it off.
defineProps<{ trialsBadge?: boolean }>();
const emit = defineEmits<{ 'how-to-play': []; log: []; trials: []; 'gem-shop': []; dungeons: [] }>();

const { claimCount, newTrial } = useTrialsBadge();

const focusMode = useFocusModeStore();
const logVisible = useLogVisibleStore();
const isPhone = usePhoneLayout();
const accountStore = useAccountStore();
const bossStore = useBossStore();
const characterStore = useCharacterStore();
const highScoreStore = useHighScoreStore();
const { heroName } = useHeroStats();
const skins = useSkins();

const open = ref(false);
// The page opened over the drawer, if any; the menu always opens on the drawer.
const page = ref<null | 'account' | 'settings'>(null);

const rank = computed(() => prestigeRank(accountStore.account));
const mark = computed(() => prestigeMark(rank.value));
const level = computed(() => accountLevel(highScoreStore.topRuns, characterStore.character.level));

function toggle() {
  page.value = null;
  open.value = !open.value;
}

function close() {
  open.value = false;
  page.value = null;
}

// Greyed out when there's nothing to undo (see useUndoCheck for when that is).
const { canUndo, undo } = useUndoCheck();
const toast = useToast();

// The foot card says it was taken back (docs/mockups/spend-feedback-2.html, 4).
function undoCheck() {
  close();
  const name = undo();
  if (name) toast.show({ icon: 'reflect', title: name, text: 'Check undone', tone: 'var(--icon-steel)' });
}

function ask(event: 'how-to-play' | 'log' | 'trials' | 'gem-shop' | 'dungeons') {
  close();
  if (event === 'how-to-play') emit('how-to-play');
  else if (event === 'log') emit('log');
  else if (event === 'gem-shop') emit('gem-shop');
  else if (event === 'dungeons') emit('dungeons');
  else emit('trials');
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') close();
}

onMounted(() => document.addEventListener('keydown', closeOnEscape));
onBeforeUnmount(() => document.removeEventListener('keydown', closeOnEscape));
</script>

<template>
  <div class="app-menu">
    <button type="button" class="menu-button" aria-label="Menu" aria-haspopup="dialog" :aria-expanded="open" @click="toggle">
      <Menu class="icon-rim" :size="22" :stroke-width="4.5" aria-hidden="true" />
      <Menu :size="22" />
      <template v-if="trialsBadge">
        <span v-if="claimCount" class="trials-count"><span>{{ claimCount }}</span></span>
        <span v-else-if="newTrial" class="trials-pip" aria-hidden="true" />
      </template>
    </button>
    <Teleport to="body">
      <Transition name="menu-shade">
        <div v-if="open" class="menu-shade" @click="close" />
      </Transition>
      <Transition name="menu-slide">
        <div v-if="open" class="menu-drawer" role="dialog" aria-label="Menu">
          <div class="drawer-top">
            <h2 class="title">Menu</h2>
            <button type="button" class="close" aria-label="Close" @click="close"><X :size="20" /></button>
          </div>
          <button type="button" class="acct-row" :style="tierStyle(rank)" @click="page = 'account'">
            <HeroInRoom size="row" :hero-art="skins.heroArt.value" :room-art="skins.homeArt.value" />
            <span class="who">
              <span class="line1">
                <span class="name">{{ heroName }}</span>
                <span v-if="mark" class="ptag"><span class="pnum">{{ mark.numeral }}</span>{{ mark.title }}</span>
              </span>
              <span class="lvl">Account Lv. {{ level }}</span>
            </span>
            <ChevronRight class="end" :size="20" />
          </button>
          <div class="items">
            <button type="button" class="menu-item" :disabled="!canUndo()" @click="undoCheck"><span class="sock"><Undo2 :size="18" /></span>Undo</button>
            <button v-if="isPhone" type="button" class="menu-item" @click="ask('log')"><span class="sock"><ScrollText :size="18" /></span>Log</button>
            <button type="button" class="menu-item" @click="ask('gem-shop')"><span class="sock"><Gem :size="18" /></span>Gem shop</button>
            <button type="button" class="menu-item" @click="ask('trials')">
              <span class="sock"><Gift :size="18" /></span>Challenges
              <span v-if="claimCount" class="count">{{ claimCount }}</span>
              <span v-else-if="newTrial" class="count pip" aria-label="New" />
            </button>
            <button v-if="!bossStore.boss.dummy" type="button" class="menu-item" @click="ask('dungeons')"><span class="sock"><Castle :size="18" /></span>Dungeons</button>
            <button type="button" class="menu-item" @click="ask('how-to-play')"><span class="sock"><BookOpen :size="18" /></span>How to play</button>
            <button type="button" class="menu-item" role="switch" :aria-checked="focusMode.on" @click="focusMode.setOn(!focusMode.on)">
              <span class="sock"><Focus :size="18" /></span>Focus mode<span class="switch" :class="{ on: focusMode.on }" />
            </button>
            <button v-if="!isPhone" type="button" class="menu-item" role="switch" :aria-checked="logVisible.on" @click="logVisible.setOn(!logVisible.on)">
              <span class="sock"><ScrollText :size="18" /></span>Show log<span class="switch" :class="{ on: logVisible.on }" />
            </button>
            <button type="button" class="menu-item" @click="page = 'settings'">
              <span class="sock"><Settings :size="18" /></span>Settings<ChevronRight class="end" :size="18" />
            </button>
          </div>
        </div>
      </Transition>
      <Transition name="menu-slide">
        <div v-if="open && page" class="menu-page">
          <AccountPage v-if="page === 'account'" @back="page = null" />
          <SettingsPage v-else @back="page = null" />
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.app-menu {
  position: relative;
}

.menu-button {
  position: relative;
  display: grid;
  place-items: center;
  padding: 0.35em 0.55em;
}

/* Night in every theme, like the stage it opens over: fixed Midnight values.
   Under the popups (Modal, 1000), so the import's Replace run? shows over it. */
.menu-shade {
  position: fixed;
  inset: 0;
  z-index: 900;
  background: rgba(4, 4, 10, 0.66);
}

.menu-drawer,
.menu-page {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 901;
  box-sizing: border-box;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  color: #d3d4e4;
  font-family: var(--sans);
  text-align: left;
}

.menu-drawer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: min(340px, calc(100vw - 44px));
  padding: calc(44px + env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px)) calc(24px + env(safe-area-inset-bottom, 0px)) 15px;
  background: #232337;
  box-shadow:
    inset 3px 0 0 #373857,
    -6px 0 0 rgba(0, 0, 0, 0.35);
}

/* Account and Settings slide in over the drawer: the whole screen on a phone,
   a wider panel at the right elsewhere. */
.menu-page {
  z-index: 902;
  width: min(100%, 420px);
  padding: calc(44px + env(safe-area-inset-top, 0px)) max(14px, env(safe-area-inset-right, 0px)) calc(24px + env(safe-area-inset-bottom, 0px)) max(14px, env(safe-area-inset-left, 0px));
  background: #11121b;
  box-shadow: -6px 0 0 rgba(0, 0, 0, 0.35);
}

@media (max-width: 820px) {
  .menu-page {
    width: 100%;
  }
}

.menu-drawer::-webkit-scrollbar,
.menu-page::-webkit-scrollbar {
  display: none;
}

.menu-slide-enter-active,
.menu-slide-leave-active {
  transition: transform 0.28s ease;
}

.menu-slide-enter-from,
.menu-slide-leave-to {
  transform: translateX(105%);
}

.menu-shade-enter-active,
.menu-shade-leave-active {
  transition: opacity 0.28s;
}

.menu-shade-enter-from,
.menu-shade-leave-to {
  opacity: 0;
}

.drawer-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 6px;
}

.title {
  margin: 0;
  font: 700 13px var(--heading);
  letter-spacing: 0.26em;
  text-transform: uppercase;
  color: #d2bb85;
}

.close,
.menu-item {
  border: 0;
  color: #f4f4fa;
  background: #2d2c50;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #4d4c7e,
    inset -2px -3px 0 #191a28;
}

.close {
  width: 44px;
  height: 44px;
  min-height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
  color: #dfe0f0;
}

/* The account row: the hero in their home base on a strip of the banner's dye. */
.acct-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 76px;
  margin-bottom: 6px;
  padding: 3px 10px 3px 3px;
  border: 0;
  text-align: left;
  color: inherit;
  background: linear-gradient(100deg, color-mix(in srgb, var(--c) 30%, #1c1c30), #1c1c30 80%);
  clip-path: var(--px3, none);
  box-shadow:
    inset 3px 3px 0 color-mix(in srgb, var(--c) 45%, #1c1c30),
    inset -3px -4px 0 #12121e;
}

.who {
  min-width: 0;
}

.line1 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}

.name {
  font: 700 19px/1.1 var(--serif);
  color: #f4f4fa;
}

.ptag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: 700 12px var(--sans);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--c);
}

.pnum {
  display: inline-grid;
  place-items: center;
  min-width: 24px;
  height: 20px;
  padding: 0 4px;
  color: #fff;
  background: #0a0c12;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 var(--c),
    inset -2px -2px 0 var(--d);
  font: 700 11px var(--heading);
  letter-spacing: 0.04em;
  text-shadow: 0 0 6px var(--c);
}

.lvl {
  display: block;
  margin-top: 4px;
  font: 700 13px var(--sans);
  color: #d8b46a;
  white-space: nowrap;
}

.end {
  flex: none;
  margin-left: auto;
  color: #8384a0;
}

.items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.menu-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  padding: 0 12px 0 8px;
  font: 700 16px var(--sans);
  text-align: left;
}

.menu-item:disabled {
  cursor: default;
  color: #686877;
  background: #24233d;
  box-shadow:
    inset 2px 2px 0 #34345a,
    inset -2px -3px 0 #191a28;
}

.sock {
  flex: none;
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  color: #dfe0f0;
  background: #0a0c12;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #3a3a62,
    inset -2px -2px 0 #2a2a44;
}

.menu-item:disabled .sock {
  color: #686877;
}

/* What waits to be claimed, on the coin. */
.count {
  min-width: 22px;
  height: 22px;
  margin-left: auto;
  padding: 0 6px;
  display: grid;
  place-items: center;
  color: #1a1408;
  background: #f0c64e;
  clip-path: var(--px2, none);
  font: 700 13px var(--sans);
}

.count.pip {
  min-width: 10px;
  width: 10px;
  height: 10px;
  padding: 0;
}

.switch {
  position: relative;
  flex: none;
  width: 44px;
  height: 24px;
  margin-left: auto;
  background: #0a0c12;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #08080e,
    inset -2px -2px 0 #2c2c47;
}

.switch::after {
  content: '';
  position: absolute;
  top: 4px;
  left: 4px;
  width: 16px;
  height: 16px;
  background: #686877;
  clip-path: var(--px2, none);
  transition: left 0.15s;
}

.switch.on {
  background: #233a64;
}

.switch.on::after {
  left: 24px;
  background: #dfe0f0;
}
</style>
