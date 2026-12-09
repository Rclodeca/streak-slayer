<script setup lang="ts">
import { computed, ref } from 'vue';
import { ChevronLeft, Download, Focus, PanelRight, Upload } from 'lucide-vue-next';
import { usePhoneLayout } from '../../composables/usePhoneLayout';
import { exportSaveFile } from '../../composables/useSaveFileTransfer';
import { useToast } from '../../composables/useToast';
import { useFocusModeStore } from '../../store/focusModeStore';
import { useLogVisibleStore } from '../../store/logVisibleStore';
import { applySaveFile, readSaveFile } from '../../store/saveFile';
import type { SaveFile, SaveFileSummary } from '../../store/saveFile';
import Modal from '../ui/Modal.vue';

// The menu's Settings page (docs/mockups/menu-order.html): the display switches,
// then the save's export and import. Focus mode slims the stage; Show game log
// (wider screens only, since a phone opens the log from the menu) puts the log in
// the side column. Flipping one keeps the page open. Export hands the file to the
// share sheet; import reads a picked file and asks before replacing the run, then
// reloads so every store rehydrates from it.
const emit = defineEmits<{ back: [] }>();

const focusMode = useFocusModeStore();
const logVisible = useLogVisibleStore();
const isPhone = usePhoneLayout();

const toast = useToast();

function showToast(title: string, bad = false) {
  toast.show({ icon: 'save', title, tone: bad ? 'var(--damage-color)' : 'var(--brass-solid)' });
}

async function exportSave() {
  if (await exportSaveFile()) showToast('Save exported');
}

const fileInput = ref<HTMLInputElement | null>(null);
const pending = ref<{ file: SaveFile; summary: SaveFileSummary } | null>(null);

function pickImport() {
  if (!fileInput.value) return;
  fileInput.value.value = ''; // so picking the same file again still fires change
  fileInput.value.click();
}

async function onFilePicked() {
  const picked = fileInput.value?.files?.[0];
  if (!picked) return;
  const result = readSaveFile(await picked.text());
  if (result) pending.value = result;
  else showToast('Not a save file', true);
}

const pendingWho = computed(() => {
  const summary = pending.value?.summary;
  if (!summary) return '';
  const rest = `at Boss ${summary.bossIndex}`;
  return summary.heroName ? `${summary.heroName}, level ${summary.level}, ${rest}` : `Level ${summary.level}, ${rest}`;
});

const pendingDate = computed(() => {
  const exportedAt = pending.value?.summary.exportedAt;
  return exportedAt ? new Date(exportedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
});

function replaceRun() {
  if (!pending.value) return;
  applySaveFile(pending.value.file);
  window.location.reload();
}
</script>

<template>
  <div class="settings-page">
    <div class="pagebar">
      <button type="button" class="page-back" aria-label="Back" @click="emit('back')"><ChevronLeft :size="22" /></button>
      <h2 class="title">Settings</h2>
      <span />
    </div>
    <h3 class="group">Display</h3>
    <div class="settings">
      <button type="button" class="setting" role="switch" :aria-checked="focusMode.on" @click="focusMode.setOn(!focusMode.on)">
        <span class="sock"><Focus :size="20" /></span>
        <span><span class="t">Focus mode</span><span class="d">A slim stage, more room for your lists</span></span>
        <span class="switch" :class="{ on: focusMode.on }" />
      </button>
      <button v-if="!isPhone" type="button" class="setting" role="switch" :aria-checked="logVisible.on" @click="logVisible.setOn(!logVisible.on)">
        <span class="sock"><PanelRight :size="20" /></span>
        <span><span class="t">Show game log</span><span class="d">The game log in the side column</span></span>
        <span class="switch" :class="{ on: logVisible.on }" />
      </button>
    </div>
    <h3 class="group">Save</h3>
    <div class="settings">
      <button type="button" class="setting" @click="exportSave">
        <span class="sock"><Upload :size="20" /></span>
        <span><span class="t">Export</span><span class="d">Save your run to a file</span></span>
      </button>
      <button type="button" class="setting" @click="pickImport">
        <span class="sock"><Download :size="20" /></span>
        <span><span class="t">Import</span><span class="d">Load a run from a file</span></span>
      </button>
    </div>
    <input ref="fileInput" type="file" class="file-input" tabindex="-1" aria-hidden="true" @change="onFilePicked" />

    <Modal :model-value="pending !== null" title="Replace run?" max-width="380px" @update:model-value="pending = null">
      <p class="import-who">{{ pendingWho }}</p>
      <p class="import-note">Exported {{ pendingDate }}. Your current run and high scores are replaced.</p>
      <div class="import-actions">
        <button type="button" class="cancel-button" @click="pending = null">Cancel</button>
        <button type="button" class="ok-button" @click="replaceRun">Replace</button>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
/* Night in every theme, like the drawer it opens from. */
.settings-page {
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

.group {
  margin: 0;
  font: 600 11px var(--heading);
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: #d2bb85;
}

.settings + .group {
  margin-top: 10px;
}

.settings {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.setting {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 60px;
  padding: 8px 12px 8px 8px;
  border: 0;
  color: #f4f4fa;
  background: #2d2c50;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #4d4c7e,
    inset -2px -3px 0 #191a28;
  text-align: left;
}

.sock {
  flex: none;
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  color: #dfe0f0;
  background: #0a0c12;
  clip-path: var(--px2, none);
  box-shadow:
    inset 2px 2px 0 #3a3a62,
    inset -2px -2px 0 #2a2a44;
}

.t,
.d {
  display: block;
}

.t {
  font: 700 16px var(--sans);
}

.d {
  font: 500 13px var(--sans);
  color: #8384a0;
}

.file-input {
  display: none;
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

.import-who {
  margin: 0 0 0.4rem;
  color: var(--text-h);
  font-weight: 600;
  text-align: center;
}

.import-note {
  margin: 0;
  color: var(--text);
  font-size: 0.85rem;
  text-align: center;
}

.import-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.6rem;
  margin-top: 1.1rem;
}

.import-actions button {
  min-height: 44px;
}

.import-actions .ok-button {
  background: color-mix(in srgb, var(--damage-color) 18%, transparent);
  border-color: color-mix(in srgb, var(--damage-color) 50%, transparent);
  color: var(--text-h);
  font-weight: 600;
}
</style>
