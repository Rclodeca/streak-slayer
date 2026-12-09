<script setup lang="ts">
import { computed, ref } from 'vue';
import { LogOut } from 'lucide-vue-next';
import { dungeonDef } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { usePhoneLayout } from '../../composables/usePhoneLayout';
import { useTitleCard } from '../../composables/useTitleCard';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import Modal from '../ui/Modal.vue';
import ClearRewards from './ClearRewards.vue';
import DungeonLedger from './DungeonLedger.vue';
import { goldThrough } from './dungeonGold';

// Inside a dungeon, the lit castle's sheet (docs/mockups/dungeons-2.html): the
// ledger (where you are, what's beaten), Clear rewards with the gold counting
// up, and Leave the dungeon, which asks first. Leaving fades out to the road.
defineProps<{ modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>();

const characterStore = useCharacterStore();
// A sheet on a phone, a centred window on wider screens.
const isPhone = usePhoneLayout();
const accountStore = useAccountStore();
const { leaveDungeon } = useCombatActions();
const titleCard = useTitleCard();

const run = computed(() => characterStore.character.dungeonRun);
const def = computed(() => (run.value ? dungeonDef(run.value.id) : null));
const beatenBefore = computed(() => run.value?.beatenBefore ?? []);
const skinOwned = computed(() => !!def.value && (accountStore.account.ownedSkinIds ?? []).includes(def.value.skinId));
const confirming = ref(false);

function close() {
  confirming.value = false;
  emit('update:modelValue', false);
}

// Out at once, under the fade (as entering is): a tap while it plays can't land inside the run.
function leave() {
  close();
  leaveDungeon();
  titleCard.play('The road');
}
</script>

<template>
  <Modal v-if="run && def" :model-value="modelValue" :title="def.name" :sheet="isPhone" fit tall max-width="460px" @update:model-value="(open) => !open && close()">
    <div class="dungeon-sheet">
      <p class="sheet-count">{{ run.slot + 1 }}/{{ def.bosses.length }}</p>
      <DungeonLedger :def="def" ctx="sheet" :current="run.slot" :start="run.start" :first-beaten="beatenBefore" :skin-owned="skinOwned" />
      <ClearRewards
        :def="def"
        mode="live"
        :earned="goldThrough(run.start, run.slot, beatenBefore)"
        :total="goldThrough(run.start, def.bosses.length, beatenBefore)"
        :skin-owned="skinOwned"
        :epic-taken="beatenBefore.includes(def.epicSlot)"
      />
    </div>
    <template #footer>
      <button type="button" class="dungeon-stone dungeon-leave" @click="confirming = true"><LogOut :size="16" />Leave the dungeon</button>
    </template>
  </Modal>
  <Teleport to="body">
    <template v-if="confirming && def">
      <div class="dungeon-veil" @click="confirming = false" />
      <div class="dungeon-dialog" role="alertdialog" :aria-label="`Leave ${def.name.replace(/^The /, 'the ')}?`">
        <h3>Leave {{ def.name.replace(/^The /, 'the ') }}?</h3>
        <p>You can come back any time, but you'll start over.</p>
        <div class="two">
          <button type="button" class="dungeon-stone" @click="confirming = false">Stay</button>
          <button type="button" class="dungeon-crimson" @click="leave">Leave</button>
        </div>
      </div>
    </template>
  </Teleport>
</template>
