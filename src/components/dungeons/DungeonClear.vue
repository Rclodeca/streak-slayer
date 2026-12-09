<script setup lang="ts">
import { computed } from 'vue';
import { dungeonDef } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useCelebration } from '../../composables/useCelebration';
import { useTitleCard } from '../../composables/useTitleCard';
import { useAccountStore } from '../../store/accountStore';
import ClearRewards from './ClearRewards.vue';
import DungeonLedger from './DungeonLedger.vue';
import { goldThrough } from './dungeonGold';

// The last boss of a dungeon fell (docs/mockups/dungeons-2.html): "Dungeon
// cleared" on its title card, every boss struck through, what the clear paid,
// and Return, which fades back to the road (the road boss is already on the
// stage behind this screen). It waits for the last boss's finale on the stage
// (BossPanel), then the screen goes black and it comes up.
const { pendingClear, returnFromClear } = useCombatActions();
const { finaleAhead } = useCelebration();
const accountStore = useAccountStore();
const titleCard = useTitleCard();

const cleared = computed(() => pendingClear.value);
const def = computed(() => (cleared.value ? dungeonDef(cleared.value.id) : null));
const skinOwned = computed(() => !!def.value && (accountStore.account.ownedSkinIds ?? []).includes(def.value.skinId));

function back() {
  returnFromClear();
  titleCard.play('The road');
}
</script>

<template>
  <Teleport to="body">
    <div v-if="cleared && def && !finaleAhead" class="dungeon-clear-veil" aria-hidden="true" />
    <div v-if="cleared && def && !finaleAhead" class="dungeon-scr dungeon-clear" role="dialog" aria-label="Dungeon cleared">
      <div class="card-t">
        <div class="rule"><i /></div>
        <h2 class="big brass">Dungeon <br />cleared</h2>
        <div class="rule"><i /></div>
        <p class="dn-line">{{ def.name }}</p>
      </div>
      <DungeonLedger :def="def" ctx="clear" :current="def.bosses.length" :start="cleared.start" :first-beaten="cleared.beatenBefore" :skin-owned="skinOwned" />
      <ClearRewards :def="def" mode="won" :earned="0" :total="goldThrough(cleared.start, def.bosses.length, cleared.beatenBefore)" :skin-owned="skinOwned" />
      <div class="acts">
        <button type="button" class="primary-button" @click="back">Return</button>
      </div>
    </div>
  </Teleport>
</template>
