<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ChevronsDown, Gem } from 'lucide-vue-next';
import { deathToll, dungeonDef, formatCompact, ITEM_CATALOG, REVIVE_GEMS, reviveState } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useDeathScreen } from '../../composables/useDeathScreen';
import { useMissedSkillsGate } from '../../composables/useMissedSkillsGate';
import { useQuestMissGate } from '../../composables/useQuestMissGate';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import TrialsModal from '../quests/TrialsModal.vue';
import StatIcon from '../ui/StatIcon.vue';
import { baseSpriteUrl } from '../ui/spriteUrl';
import DungeonLedger from './DungeonLedger.vue';

// A fall inside a dungeon (docs/mockups/dungeons-2.html), in the death screen's
// place: "Fallen" on the dungeon's title card, the ledger with the boss that
// won lit red, the death screen's "You'll lose" card, then Revive and keep
// everything (stays in the dungeon) or Continue (the setback, then the road
// boss as it was; see resolveDungeonDeath). Short of gems the revive key stays
// dimmed, with the death screen's Get gems link above it. Waits, as the death screen does,
// for the day's misses and quests to land first.
const { isDead, revealed } = useDeathScreen();
const { hasPending: habitMissPending } = useMissedSkillsGate();
const { hasPending: questMissPending } = useQuestMissGate();
const { restart, revive } = useCombatActions();
const characterStore = useCharacterStore();
const accountStore = useAccountStore();

const run = computed(() => characterStore.character.dungeonRun);
const def = computed(() => (run.value ? dungeonDef(run.value.id) : null));
const shown = computed(() => !!def.value && isDead.value && revealed.value && !habitMissPending.value && !questMissPending.value);
const keeper = computed(() => (def.value && run.value ? def.value.bosses[run.value.slot].name : ''));
const toll = computed(() => deathToll(characterStore.character));
const revival = computed(() => reviveState(characterStore.character, accountStore.account.gems));
const fallItem = computed(() => {
  const id = characterStore.character.fallItemId;
  return id && characterStore.character.equippedItemIds.includes(id) ? ITEM_CATALOG.find((item) => item.id === id) : undefined;
});
const skinOwned = computed(() => !!def.value && (accountStore.account.ownedSkinIds ?? []).includes(def.value.skinId));
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const showGems = ref(false);
watch(shown, () => (showGems.value = false));
</script>

<template>
  <Teleport to="body">
    <div v-if="shown && def && run" class="dungeon-scr dungeon-fall" role="dialog" aria-label="Fallen">
      <div class="card-t">
        <div class="rule"><i /></div>
        <h2 class="big ash">Fallen</h2>
        <div class="rule"><i /></div>
        <p class="dn-line">{{ keeper }} keeps {{ def.name.replace(/^The /, 'the ') }}.</p>
      </div>
      <DungeonLedger :def="def" ctx="fall" :current="run.slot" :start="run.start" :first-beaten="run.beatenBefore ?? []" :skin-owned="skinOwned" />
      <section v-if="fallItem || toll.levels || toll.gold" class="card cost">
        <p class="cost-label">You'll lose</p>
        <div v-if="fallItem" class="drop" :style="{ '--rarity': `var(--rarity-${fallItem.rarity})` }">
          <span class="drop-frame"><img :src="baseSpriteUrl(fallItem.icon)" alt="" /></span>
          <span class="drop-text">
            <small class="drop-rarity">{{ capital(fallItem.rarity) }}</small>
            <strong class="drop-name">{{ fallItem.name }}</strong>
            <span class="drop-tag">Dropped</span>
          </span>
        </div>
        <ul v-if="toll.levels || toll.gold" class="losses">
          <li v-if="toll.levels"><ChevronsDown :size="16" />−{{ toll.levels }} level{{ toll.levels === 1 ? '' : 's' }}</li>
          <li v-if="toll.gold"><StatIcon name="gold" :size="15" />−{{ formatCompact(toll.gold) }} gold</li>
        </ul>
      </section>
      <div class="acts">
        <button v-if="revival === 'short'" type="button" class="gems-link" @click="showGems = true">Get gems</button>
        <button type="button" class="dungeon-buy" :disabled="revival !== 'buy'" @click="revive()">
          Revive and keep everything<span v-if="revival === 'short'" class="sr-only">, not enough gems</span> <span class="fee"><Gem :size="14" />{{ REVIVE_GEMS }}</span>
        </button>
        <button type="button" class="dungeon-stone" @click="restart()">Continue</button>
      </div>
    </div>
    <TrialsModal v-if="shown" v-model="showGems" over />
  </Teleport>
</template>
