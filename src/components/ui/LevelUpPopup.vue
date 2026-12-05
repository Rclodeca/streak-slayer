<script setup lang="ts">
import { computed, ref } from 'vue';
import { Crown, Dices, HandCoins, ScrollText, Shirt, Sparkle, Sparkles, Store } from 'lucide-vue-next';
import type { Component } from 'vue';
import {
  effectiveStat,
  formatCompact,
  nextPrestigeRank,
  PRESTIGE_BONUS_PER_RANK,
  PRESTIGE_GEMS,
  prestigeMark,
  prestigeOpensBetween,
  prestigeRank,
  questUnlockPending,
  shopGatePending,
  TALENTS_UNLOCK_LEVEL,
  talentUnlockPending,
  UNLOCK_LEVELS,
} from '../../game-engine';
import type { UnlockId } from '../../game-engine';
import { TUNING } from '../../game-engine/constants/tuning';
import { useCenteredArt } from '../../composables/useCenteredArt';
import { useLevelUp } from '../../composables/useLevelUp';
import { useModalPriority } from '../../composables/useModalPriority';
import { useSkins } from '../../composables/useSkins';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { HERO_STAGE_CANVAS } from '../character/heroArt';
import PrestigePopup from '../talents/PrestigePopup.vue';
import { PRESTIGE_SPECIAL_LOOK } from '../talents/prestigeDisplay';
import { TALENTS_TAB_ICON } from '../talents/talentDisplay';
import Modal from './Modal.vue';
import PrestigeNumeral from './PrestigeNumeral.vue';
import StatIcon from './StatIcon.vue';
import { baseSpriteUrl } from './spriteUrl';
import type { StatIconName } from './statIcons';

// The level-up popup (docs/mockups/level-up.html, option B): the hero on the
// worn arena with the new level beside them, the five grown stats as tiles,
// the heal, and whatever the level opened (UNLOCK_LEVELS), one wide card or
// two side by side. Its Onward unlocks Quests, Talents and the Shop's gates, so
// Quests' and Talents' own popups only show for a save that reached the level
// without one of these.
// A level that reaches the next prestige bar gets its own featured card above
// the unlocks, in that rank's colour, whose Prestige opens the prestige popup.
const { current, dismiss } = useLevelUp();
const { levelUpVisible } = useModalPriority();
const characterStore = useCharacterStore();
const skins = useSkins();
const baseUrl = import.meta.env.BASE_URL;

// The arena at 2 CSS px per art pixel, as on the stage and the Hero tab.
const ART_W = 432;
const ART_H = 232;
const strip = ref<HTMLElement | null>(null);
const offset = useCenteredArt(strip, ART_W);

const STATS: { stat: 'health' | 'physicalDamage' | 'magicDamage' | 'healing' | 'trueDamage'; icon: StatIconName; label: string }[] = [
  { stat: 'health', icon: 'health', label: 'Health' },
  { stat: 'physicalDamage', icon: 'physical', label: 'Physical' },
  { stat: 'magicDamage', icon: 'magic', label: 'Magic' },
  { stat: 'healing', icon: 'healing', label: 'Healing' },
  { stat: 'trueDamage', icon: 'true', label: 'True damage' },
];

const stats = computed(() => {
  const news = current.value;
  if (!news) return [];
  const character = characterStore.character;
  return STATS.map(({ stat, icon, label }) => {
    const now = effectiveStat({ ...character, level: news.toLevel }, stat);
    const was = effectiveStat({ ...character, level: news.fromLevel }, stat);
    return { icon, label, value: formatCompact(now), gain: formatCompact(now - was) };
  });
});

interface Unlock {
  id: UnlockId;
  name: string;
  icon: Component;
  line: string;
}

const unlocks = computed<Unlock[]>(() => {
  const news = current.value;
  if (!news) return [];
  const character = characterStore.character;
  const all: Record<UnlockId, Unlock | null> = {
    quests: questUnlockPending(character) ? { id: 'quests', name: 'Tasks', icon: ScrollText, line: 'Some deeds are sworn only once.' } : null,
    talents: talentUnlockPending(character) ? { id: 'talents', name: 'Talents', icon: TALENTS_TAB_ICON, line: 'Grow stronger with every run.' } : null,
    special: news.special ? { id: 'special', name: 'Special', icon: Sparkle, line: `${news.special} now strikes ×${TUNING.SPECIAL_MULTIPLIER}.` } : null,
    ult: news.ult ? { id: 'ult', name: 'Ultimate', icon: Crown, line: `${news.ult} now strikes ×${TUNING.ULT_MULTIPLIER}.` } : null,
    shop: shopGatePending(character, 'shop') ? { id: 'shop', name: 'Shop', icon: Store, line: 'Gold finds a use.' } : null,
    services: shopGatePending(character, 'services') ? { id: 'services', name: 'Upgrades', icon: HandCoins, line: 'The shopkeeper takes work.' } : null,
    skillwork: shopGatePending(character, 'skillwork') ? { id: 'skillwork', name: 'Reroll & Overdrive', icon: Dices, line: 'Bend a skill to your will.' } : null,
    looks: shopGatePending(character, 'looks') ? { id: 'looks', name: 'Looks', icon: Shirt, line: 'Wear your victories.' } : null,
    enchant: shopGatePending(character, 'enchant') ? { id: 'enchant', name: 'Enchant', icon: Sparkles, line: 'Wake the power in your gear.' } : null,
  };
  return (Object.keys(UNLOCK_LEVELS) as UnlockId[]).flatMap((id) => all[id] ?? []);
});

// The runes the climb gave, one a level, on the heal's line (docs/mockups/
// talent-points.html, Runes · Quiet); only once the level opens Talents.
const runesGained = computed(() => {
  const news = current.value;
  return news && news.toLevel >= TALENTS_UNLOCK_LEVEL ? news.toLevel - news.fromLevel : 0;
});

const accountStore = useAccountStore();
const prestigeNews = computed(() => {
  const news = current.value;
  const rank = prestigeRank(accountStore.account);
  if (!news || !prestigeOpensBetween(news.fromLevel, news.toLevel, rank)) return null;
  const next = nextPrestigeRank(rank)!;
  return { mark: prestigeMark(next.rank)!, look: PRESTIGE_SPECIAL_LOOK[next.rank] };
});
const EMBERS = Array.from({ length: 8 }, (_, i) => ({ left: `${6 + ((i * 37) % 88)}%`, animationDuration: `${3 + (i % 4)}s`, animationDelay: `${(i * 0.6) % 3}s` }));
const prestigeOpen = ref(false);

function toPrestige() {
  onward();
  prestigeOpen.value = true;
}

function onward() {
  if (unlocks.value.some((unlock) => unlock.id === 'quests')) characterStore.unlockQuests();
  if (unlocks.value.some((unlock) => unlock.id === 'talents')) characterStore.unlockTalents();
  characterStore.unlockShopGates();
  dismiss();
}
</script>

<template>
  <Modal :model-value="levelUpVisible" :dismissible="false" max-width="420px">
    <div v-if="current" class="level-up">
      <div
        ref="strip"
        class="level-strip"
        :style="{ '--art-w': `${ART_W}px`, '--art-h': `${ART_H}px`, '--art-x': `${offset}px`, '--hero-size': `${HERO_STAGE_CANVAS}px` }"
      >
        <img class="level-arena" :src="`${baseUrl}sprites/${skins.arenaArt.value}.png`" alt="" />
        <img class="level-hero" :src="baseSpriteUrl(skins.heroArt.value)" alt="" />
        <h3 class="level-title">Level up</h3>
        <p class="level-number"><small>Level</small><b>{{ current.toLevel }}</b></p>
      </div>

      <ul class="level-stats">
        <li v-for="tile in stats" :key="tile.icon" class="level-stat" :aria-label="`${tile.label} ${tile.value}, up ${tile.gain}`">
          <StatIcon :name="tile.icon" :size="16" />
          <b>{{ tile.value }}</b>
          <span class="gain">+{{ tile.gain }}</span>
        </li>
      </ul>
      <p v-if="current.healed > 0 || runesGained > 0" class="level-heal">
        <template v-if="current.healed > 0">Healed <span class="gain">+{{ formatCompact(current.healed) }}</span></template>
        <span v-if="runesGained > 0" class="level-runes" :class="{ split: current.healed > 0 }"><StatIcon name="runes" :size="15" />+{{ runesGained }} {{ runesGained === 1 ? 'rune' : 'runes' }}</span>
      </p>

      <div v-if="prestigeNews" class="level-prestige" :class="prestigeNews.mark.rarity">
        <span class="ladder-rays" aria-hidden="true" />
        <span class="ladder-embers" aria-hidden="true"><i v-for="(style, n) in EMBERS" :key="n" :style="style" /></span>
        <div class="level-prestige-top">
          <PrestigeNumeral :mark="prestigeNews.mark" large class="ladder-plate ready" />
          <div>
            <small class="level-prestige-head">Prestige available</small>
            <p class="level-prestige-rank">{{ prestigeNews.mark.title }} {{ prestigeNews.mark.numeral }}</p>
            <p v-if="prestigeNews.look" class="level-prestige-special"><component :is="prestigeNews.look.icon" :size="15" aria-hidden="true" />{{ prestigeNews.look.name }}</p>
          </div>
        </div>
        <div class="ladder-gains">
          <span><StatIcon name="hit" :size="14" /><b>+{{ PRESTIGE_BONUS_PER_RANK.allDamage }}%</b> damage</span>
          <span><StatIcon name="health" :size="14" /><b>+{{ PRESTIGE_BONUS_PER_RANK.health }}%</b> HP</span>
          <span><StatIcon name="exp" :size="14" /><b>+{{ PRESTIGE_BONUS_PER_RANK.expGain }}%</b> EXP</span>
          <span><StatIcon name="gems" :size="14" /><b>{{ PRESTIGE_GEMS }}</b></span>
        </div>
        <button type="button" class="prestige-go" @click="toPrestige"><Crown :size="20" aria-hidden="true" />Prestige</button>
      </div>
      <ul v-if="unlocks.length" class="level-unlocks" :class="{ pair: unlocks.length > 1 }">
        <li v-for="unlock in unlocks" :key="unlock.id" class="level-unlock" :class="unlock.id">
          <span class="unlock-plate" aria-hidden="true"><component :is="unlock.icon" :size="24" :stroke-width="1.75" /></span>
          <div>
            <small class="unlock-new">New</small>
            <p class="unlock-name">{{ unlock.name }}</p>
            <p class="unlock-line">{{ unlock.line }}</p>
          </div>
        </li>
      </ul>

      <button type="button" class="onward primary-button" @click="onward">Onward</button>
    </div>
  </Modal>
  <PrestigePopup v-model="prestigeOpen" />
</template>

<style scoped>
/* The prestige card: its own wide panel above the unlocks, rays and embers behind. */
.level-prestige {
  position: relative;
  display: grid;
  gap: 10px;
  margin: 0 0 10px;
  padding: 12px;
  overflow: hidden;
}

.level-prestige > :not(.ladder-rays, .ladder-embers) {
  position: relative;
  z-index: 1;
}

.level-prestige .ladder-rays {
  position: absolute;
  top: 38px;
  left: 38px;
  width: 140px;
  height: 140px;
  margin: -70px 0 0 -70px;
  border-radius: 50%;
  pointer-events: none;
}

.level-prestige .ladder-embers {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}

.level-prestige .ladder-embers i {
  position: absolute;
  bottom: -6px;
  width: 3px;
  height: 3px;
  opacity: 0;
}

.level-prestige-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.level-prestige-top p {
  margin: 0;
}

.level-prestige-special {
  display: flex;
  align-items: center;
  gap: 5px;
}

.level-prestige .ladder-gains {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px 12px;
}

.level-prestige .ladder-gains span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.level-prestige .prestige-go {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 52px;
  border: 0;
  overflow: hidden;
  cursor: pointer;
}

/* The strip runs to the popup's edges and top: past the scroll box's padding
   (1rem 1.25rem) and the empty header's gap below it (0.75rem). */
.level-strip {
  position: relative;
  height: 150px;
  margin: calc(-1rem - 0.75rem) -1.25rem 0.75rem;
  overflow: hidden;
  background: #080811;
  border-bottom: 3px solid var(--card-lip, #0e0e19);
}

/* Bottom-aligned, so the strip shows the arena's floor and the wall above it. */
.level-arena {
  position: absolute;
  left: var(--art-x);
  bottom: 0;
  width: var(--art-w);
  height: var(--art-h);
  max-width: none;
  image-rendering: pixelated;
}

/* The base build at 2 CSS px per art pixel, as on the stage, left of middle. */
.level-hero {
  position: absolute;
  left: 18px;
  bottom: 6px;
  width: var(--hero-size);
  height: var(--hero-size);
  max-width: none;
  image-rendering: pixelated;
}

/* Night behind the text: the title and level read on any arena. */
.level-strip::after {
  content: '';
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, transparent 40%, rgba(8, 8, 17, 0.6)),
    linear-gradient(rgba(8, 8, 17, 0.55), transparent 45%);
  pointer-events: none;
}

.level-title,
.level-number {
  position: absolute;
  z-index: 1;
  margin: 0;
}

.level-title {
  top: 14px;
  left: 1.25rem;
  font-family: var(--heading);
  font-size: 0.95rem;
  font-weight: 600;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: #f4f4fa;
}

.level-number {
  right: 1.25rem;
  bottom: 14px;
  text-align: right;
  color: var(--brass, #d2bb85);
  text-shadow: 0 2px 0 #000;
}

.level-number small {
  display: block;
  font-family: var(--heading);
  font-size: 0.65rem;
  font-weight: 700;
  letter-spacing: 0.24em;
  text-transform: uppercase;
}

.level-number b {
  font-family: var(--heading);
  font-size: 2.9rem;
  line-height: 1;
}

.level-stats {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.level-stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  padding: 8px 0 7px;
  background: var(--code-bg);
  clip-path: polygon(0 2px, 2px 2px, 2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px));
  box-shadow: inset 2px 2px 0 var(--sunk-hi), inset -2px -2px 0 var(--sunk-lo);
}

.level-stat b {
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--text-h);
  font-variant-numeric: tabular-nums;
}

.gain {
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--heal-color);
  font-variant-numeric: tabular-nums;
}

.level-heal {
  margin: 8px 0 0;
  font-size: 0.85rem;
  text-align: center;
  color: var(--text);
}

.level-heal .gain {
  font-size: inherit;
}

.level-runes {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  vertical-align: bottom;
  font-weight: 700;
  color: var(--icon-rune);
}

.level-runes.split {
  margin-left: 10px;
  padding-left: 10px;
  border-left: 1px solid var(--border);
}

.level-unlocks {
  display: grid;
  gap: 8px;
  margin: 14px 0 0;
  padding: 0;
  list-style: none;
}

.level-unlocks.pair {
  grid-template-columns: 1fr 1fr;
}

/* A lifted card: the plate beside the words, or above them in a pair. */
.level-unlock {
  display: grid;
  grid-template-columns: 52px 1fr;
  gap: 12px;
  align-items: center;
  padding: 12px;
  background: var(--card);
  clip-path: polygon(0 2px, 2px 2px, 2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px));
  box-shadow: inset 2px 2px 0 var(--card-hi), inset -2px -2px 0 var(--card-lo);
}

.pair .level-unlock {
  grid-template-columns: 1fr;
  justify-items: center;
  gap: 8px;
  padding: 14px 10px 12px;
  text-align: center;
}

/* The unlock popups' silver plate, smaller: a silver rim round a sunk well. */
.unlock-plate {
  position: relative;
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  color: var(--moon, var(--accent));
}

.unlock-plate::before,
.unlock-plate::after {
  content: '';
  position: absolute;
}

.unlock-plate::before {
  inset: 0;
  background: linear-gradient(var(--button-fill), var(--button-lip));
  clip-path: polygon(0 3px, 3px 3px, 3px 0, calc(100% - 3px) 0, calc(100% - 3px) 3px, 100% 3px, 100% calc(100% - 3px), calc(100% - 3px) calc(100% - 3px), calc(100% - 3px) 100%, 3px 100%, 3px calc(100% - 3px), 0 calc(100% - 3px));
}

.unlock-plate::after {
  inset: 3px;
  background: var(--code-bg);
  clip-path: polygon(0 2px, 2px 2px, 2px 0, calc(100% - 2px) 0, calc(100% - 2px) 2px, 100% 2px, 100% calc(100% - 2px), calc(100% - 2px) calc(100% - 2px), calc(100% - 2px) 100%, 2px 100%, 2px calc(100% - 2px), 0 calc(100% - 2px));
  box-shadow: inset 2px 2px 0 var(--sunk-hi), inset -2px -2px 0 var(--sunk-lo);
}

.unlock-plate svg {
  position: relative;
  z-index: 1;
}

.special .unlock-plate {
  color: var(--icon-gold);
}

.ult .unlock-plate {
  color: var(--icon-violet);
}

.unlock-new {
  display: block;
  font-family: var(--heading);
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--brass);
}

.unlock-name,
.unlock-line {
  margin: 0;
}

.unlock-name {
  font-family: var(--serif);
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--text-h);
}

.unlock-line {
  font-size: 0.85rem;
  color: var(--text);
}

.onward {
  display: block;
  width: 100%;
  margin-top: 16px;
  padding: 0.8rem 1.2rem;
}
</style>
