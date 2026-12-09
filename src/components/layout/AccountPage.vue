<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronLeft, Flame } from 'lucide-vue-next';
import { prestigeMark, prestigeRank } from '../../game-engine';
import type { HeroClass } from '../../game-engine';
import { useHeroStats } from '../../composables/useHeroStats';
import { useSkins } from '../../composables/useSkins';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useHabitStore } from '../../store/habitStore';
import { useHighScoreStore } from '../../store/highScoreStore';
import { rankNumeral } from '../habits/habitDisplay';
import RankPips from '../habits/RankPips.vue';
import { baseSpriteUrl } from '../ui/spriteUrl';
import { accountLevel, pastHeroes, prestigeTier, tierStyle, topHabits } from './accountSummary';
import HeroInRoom from './HeroInRoom.vue';

// The menu's Account page (docs/mockups/account-prototype.html): a banner dyed by
// the account's prestige holding the hero in their home base, their name, the
// prestige and the Account level; the three highest-ranked habits; and the past
// heroes on a ledge of five pedestals, 0 to IV, each the prestige that hero
// played at (so the hero now is never on it). Tapping one shows who they were.
const emit = defineEmits<{ back: [] }>();

const accountStore = useAccountStore();
const characterStore = useCharacterStore();
const habitStore = useHabitStore();
const highScoreStore = useHighScoreStore();
const { heroName } = useHeroStats();
const skins = useSkins();

const rank = computed(() => prestigeRank(accountStore.account));
const mark = computed(() => prestigeMark(rank.value));
const level = computed(() => accountLevel(highScoreStore.topRuns, characterStore.character.level));
const habits = computed(() => topHabits(habitStore.habits));
const heroes = computed(() => pastHeroes(highScoreStore.topRuns));

// The class names the game shows (the cleric is shown as a Mage).
const CLASS_NAME: Record<HeroClass, string> = { warrior: 'Warrior', cleric: 'Mage', ranger: 'Ranger' };
const PEDESTAL_NUMERALS = ['0', 'I', 'II', 'III', 'IV'];
// The last hero to stand is picked to start.
const pickedIndex = ref(heroes.value.reduce((last, hero, index) => (hero ? index : last), -1));
const picked = computed(() => heroes.value[pickedIndex.value] ?? null);
</script>

<template>
  <div class="account-page" :class="`tier-${prestigeTier(rank)}`" :style="tierStyle(rank)">
    <div class="pagebar">
      <button type="button" class="page-back" aria-label="Back" @click="emit('back')"><ChevronLeft :size="22" /></button>
      <h2 class="title">Account</h2>
      <span />
    </div>

    <div class="pennant-wrap">
      <span class="pole" />
      <div class="pennant">
        <HeroInRoom size="banner" :hero-art="skins.heroArt.value" :room-art="skins.homeArt.value" />
        <span class="nm">{{ heroName }}</span>
        <span v-if="mark" class="prest"><span class="pplate">{{ mark.numeral }}</span>{{ mark.title }}</span>
        <span class="acct-lvl"><b>{{ level }}</b><span>Account level</span></span>
      </div>
    </div>

    <template v-if="habits.length">
      <h3 class="group">Top habits</h3>
      <div class="top-habits">
        <div v-for="habit in habits" :key="habit.id" class="sk">
          <span class="rk" :class="{ iron: (habit.rank ?? 0) <= 3 }"><small>Rank</small><b>{{ rankNumeral(habit.rank ?? 0) }}</b></span>
          <div class="who">
            <div class="nm">{{ habit.name }}</div>
            <RankPips :rank="habit.rank ?? 0" />
          </div>
          <span class="st"><span><Flame :size="14" />{{ habit.streakCount }}</span><small>streak</small></span>
        </div>
      </div>
    </template>

    <h3 class="group">Past heroes</h3>
    <div class="ledge">
      <template v-for="(hero, index) in heroes" :key="index">
        <button
          v-if="hero"
          type="button"
          class="spot"
          :class="{ sel: index === pickedIndex }"
          :style="tierStyle(index)"
          :aria-label="`${CLASS_NAME[hero.heroClass]}, played at prestige ${PEDESTAL_NUMERALS[index]}`"
          :aria-pressed="index === pickedIndex"
          @click="pickedIndex = index"
        >
          <span class="pplate">{{ PEDESTAL_NUMERALS[index] }}</span>
          <img :src="baseSpriteUrl(`player/${hero.heroClass}`)" alt="" />
          <span class="ped" />
        </button>
        <div v-else class="spot empty">
          <span class="lock">{{ PEDESTAL_NUMERALS[index] }}</span>
          <span class="ped" />
        </div>
      </template>
    </div>
    <div v-if="picked" class="detail" :style="tierStyle(picked.pedestal)">
      <span class="nm">{{ picked.name }} · {{ CLASS_NAME[picked.heroClass] }}</span>
      <span class="prest"><span class="pplate">{{ PEDESTAL_NUMERALS[picked.pedestal] }}</span>{{ prestigeMark(picked.pedestal)?.title }}</span>
      <span class="meta">Level <b>{{ picked.level }}</b> · Boss <b>{{ picked.bossIndex }}</b> · <b>{{ picked.daysLived }}</b> days</span>
    </div>
  </div>
</template>

<style scoped>
/* Night in every theme, like the stage's plates: fixed Midnight values. --c and --d
   are the prestige colour and its dark (tierStyle). */
.account-page {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #d3d4e4;
  font-family: var(--sans);
}

.pagebar {
  display: grid;
  grid-template-columns: 44px 1fr 44px;
  align-items: center;
  margin-bottom: 6px;
}

.title {
  margin: 0;
  text-align: center;
  font: 700 13px var(--heading);
  letter-spacing: 0.26em;
  text-transform: uppercase;
  color: #d2bb85;
}

.page-back {
  width: 44px;
  height: 44px;
  min-height: 44px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 0;
  color: #dfe0f0;
  background: #2d2c50;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #4d4c7e,
    inset -2px -3px 0 #191a28;
}

/* The banner: a pennant on a brass pole, dyed by the prestige. */
.pennant-wrap {
  position: relative;
  display: flex;
  justify-content: center;
  margin: 4px 0 2px;
}

.pole {
  position: absolute;
  top: 0;
  left: 50%;
  z-index: 2;
  width: 220px;
  height: 8px;
  margin-left: -110px;
  background: linear-gradient(#8a7444, #4a3c1e);
  clip-path: var(--px2, none);
}

.pennant {
  position: relative;
  width: 200px;
  padding: 18px 0 44px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  background: linear-gradient(color-mix(in srgb, var(--c) 34%, #1c1c30), color-mix(in srgb, var(--c) 18%, #141424));
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% calc(100% - 28px), 0 100%);
  box-shadow:
    inset 4px 0 0 color-mix(in srgb, var(--c) 45%, #1c1c30),
    inset -4px 0 0 color-mix(in srgb, var(--c) 10%, #0c0c16);
}

.pennant .nm {
  font: 700 20px/1 var(--serif);
  color: #fff;
}

.pennant .prest {
  color: color-mix(in srgb, var(--c) 45%, #fff);
}

.prest {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font: 700 12px var(--sans);
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--c);
}

.pplate {
  display: inline-grid;
  place-items: center;
  min-width: 30px;
  height: 26px;
  padding: 0 5px;
  color: #fff;
  background: radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--c) 40%, #0a0c12), #0a0c12 75%);
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 var(--c),
    inset -2px -2px 0 var(--d);
  font: 700 13px var(--heading);
  letter-spacing: 0;
  text-shadow: 0 0 8px var(--c);
}

.acct-lvl {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin-top: 2px;
}

.acct-lvl b {
  font: 700 30px/1 var(--heading);
  color: #fff4dc;
  text-shadow:
    0 2px 0 #3a2a10,
    0 0 12px rgba(216, 180, 106, 0.4);
}

.acct-lvl span {
  font: 700 10px var(--sans);
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: #e8d3a0;
}

.group {
  margin: 4px 0 0;
  font: 600 11px var(--heading);
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: #d2bb85;
}

/* Top habits: sunken rows, the rank on a plate that says Rank. */
.top-habits {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sk {
  display: grid;
  grid-template-columns: 42px 1fr auto;
  gap: 9px;
  align-items: center;
  padding: 6px 9px 6px 6px;
  background: #202030;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #0f1018,
    inset -2px -2px 0 #2c2c47;
}

.rk {
  width: 42px;
  height: 34px;
  display: grid;
  place-items: center;
  align-content: center;
  gap: 1px;
  color: #fff4dc;
  background: linear-gradient(#5c4a26, #3a2e16);
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #b89a5a,
    inset -2px -2px 0 #2a200e;
  text-shadow: 0 1px 0 #000;
}

.rk small {
  font: 700 7.5px/1 var(--sans);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: #e8d3a0;
  text-shadow: none;
}

.rk b {
  font: 700 13px/1 var(--heading);
}

.rk.iron {
  color: #dfe0f0;
  background: linear-gradient(#4a4b62, #2d2e40);
  box-shadow:
    inset 2px 2px 0 #8a8ba6,
    inset -2px -2px 0 #1a1b28;
}

.rk.iron small {
  color: #b9bbd2;
}

.who {
  min-width: 0;
}

.sk .nm {
  font: 700 14.5px var(--serif);
  color: #f4f4fa;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.st {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font: 700 14px var(--sans);
  color: #f4f4fa;
}

.st > span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.st svg {
  color: #f08a3c;
}

.st small {
  font: 500 11px var(--sans);
  color: #8384a0;
}

/* Past heroes: a dark ledge of five pedestals. */
.ledge {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  align-items: end;
  height: 108px;
  padding: 0 4px;
  background: linear-gradient(#141420, #0e0e18);
  clip-path: var(--px3, none);
  box-shadow:
    inset 3px 3px 0 #23233a,
    inset -3px -3px 0 #08080e;
}

.spot {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
  min-height: 44px;
  margin: 0;
  padding: 0 0 8px;
  border: 0;
  background: none;
  box-shadow: none;
  clip-path: none;
  font: inherit;
}

button.spot {
  cursor: pointer;
}

.spot > * {
  position: relative;
  z-index: 1;
}

.spot .pplate {
  position: absolute;
  top: 8px;
  height: 22px;
  min-width: 28px;
  font-size: 11px;
}

.spot img {
  width: 64px;
  margin-bottom: -8px;
  image-rendering: pixelated;
  filter: drop-shadow(0 0 3px rgba(0, 0, 0, 0.9));
}

.ped {
  width: 52px;
  height: 14px;
  background: linear-gradient(#55566f, #33344a);
  clip-path: var(--px2, none);
  box-shadow:
    inset 0 3px 0 #77788f,
    inset 0 -3px 0 #1d1e2c;
}

.spot.sel::before {
  content: '';
  position: absolute;
  z-index: 0;
  left: 4px;
  right: 4px;
  bottom: 2px;
  top: 34px;
  background: radial-gradient(ellipse 60% 50% at 50% 80%, color-mix(in srgb, var(--c) 35%, transparent), transparent 70%);
}

.spot.sel .ped {
  box-shadow:
    inset 0 3px 0 color-mix(in srgb, var(--c) 70%, #fff),
    inset 0 -3px 0 #1d1e2c;
}

.spot.empty .ped {
  opacity: 0.3;
}

.spot .lock {
  position: absolute;
  top: 8px;
  font: 700 11px var(--heading);
  color: #3a3a52;
}

.detail {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  gap: 2px 10px;
  padding: 8px 12px;
  background: #202030;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #0f1018,
    inset -2px -2px 0 #2c2c47;
}

.detail .nm {
  font: 700 15px var(--serif);
  color: #f4f4fa;
}

.detail .pplate {
  height: 22px;
  min-width: 28px;
  font-size: 11px;
}

.meta {
  font-size: 12.5px;
  color: #8384a0;
  white-space: nowrap;
}

.meta b {
  color: #f4f4fa;
  font-weight: 700;
}
</style>
