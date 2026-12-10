// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bossGold, createRng, generateBoss } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useTitleCard } from '../../composables/useTitleCard';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import DungeonSheet from './DungeonSheet.vue';

enableAutoUnmount(afterEach);

const text = (sel: string) => document.body.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
const click = async (sel: string) => {
  (document.body.querySelector(sel) as HTMLElement).click();
  await nextTick();
};

describe('DungeonSheet', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.useFakeTimers();
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, heroPending: false, level: 22 });
    useBossStore().setBoss(generateBoss(23, createRng(5)));
    useAccountStore().addGems(250 - useAccountStore().account.gems);
    useCombatActions().enterDungeon('crypt');
    // Two bosses down this run, both first kills.
    const run = characterStore.character.dungeonRun!;
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: { ...run, slot: 2 } });
    useAccountStore().setAccount({ ...useAccountStore().account, dungeons: { crypt: { bought: true, beaten: [0, 1] } } });
  });

  afterEach(() => {
    useTitleCard().clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('the sheet shows the ledger, live rewards counting gold, and Leave the dungeon', async () => {
    mount(DungeonSheet, { props: { modelValue: true } });
    await nextTick();
    expect(document.body.querySelectorAll('.dungeon-sheet .lr.slain')).toHaveLength(2);
    expect(document.body.querySelector('.dungeon-sheet .lr.now .ln')?.textContent).toBe('Sunken Warden');
    const earned = 2 * bossGold(23) + 2 * bossGold(24);
    const total = earned + [2, 3, 4, 5].reduce((sum, i) => sum + 2 * bossGold(23 + i), 0);
    expect(text('.dungeon-sheet .clear-rewards .ar:last-child .t')).toBe(`${earned.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} Gold`);
    expect(text('.dungeon-leave')).toBe('Leave the dungeon');
  });

  it('is a centred window on wider screens', async () => {
    mount(DungeonSheet, { props: { modelValue: true } });
    await nextTick();
    expect(document.body.querySelector('.modal-content')?.classList.contains('sheet')).toBe(false);
    expect(text('.modal-footer .dungeon-leave')).toBe('Leave the dungeon');
  });

  it('on a phone the sheet is only as tall as what it holds, up to the tall height so it never scrolls, with Leave pinned at its foot', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    mount(DungeonSheet, { props: { modelValue: true } });
    await nextTick();
    expect(document.body.querySelector('.modal-content')?.classList.contains('fit')).toBe(true);
    expect(document.body.querySelector('.modal-content')?.classList.contains('tall')).toBe(true);
    expect(text('.modal-footer .dungeon-leave')).toBe('Leave the dungeon');
  });

  it('Leave asks first with the exact copy, and Leave returns to the road', async () => {
    const wrapper = mount(DungeonSheet, { props: { modelValue: true } });
    await nextTick();
    await click('.dungeon-leave');
    const confirm = document.body.querySelector('.confirm-body')!.closest('.modal-backdrop')!;
    expect(confirm.querySelector('h3')?.textContent?.trim()).toBe('Leave the Drowned Crypt?');
    expect(text('.confirm-body p')).toBe("You can come back any time, but you'll start over.");
    expect([...document.body.querySelectorAll('.confirm-body button')].map((b) => b.textContent?.trim())).toEqual(['Cancel', 'Leave']);
    await click('.confirm-body .confirm-action');
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([false]);
    expect(useTitleCard().card.value?.title).toBe('The road');
    // Out at once, under the fade: a tap while it plays can't land inside the run.
    expect(useCharacterStore().character.dungeonRun).toBeUndefined();
    expect(useBossStore().boss.dungeon).toBeUndefined();
  });

  it('Cancel keeps the run', async () => {
    mount(DungeonSheet, { props: { modelValue: true } });
    await nextTick();
    await click('.dungeon-leave');
    await click('.confirm-body .cancel-button');
    expect(document.body.querySelector('.confirm-body')).toBeNull();
    expect(useCharacterStore().character.dungeonRun?.slot).toBe(2);
  });
});
