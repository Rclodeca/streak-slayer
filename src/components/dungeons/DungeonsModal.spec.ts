// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bossGold, createRng, generateBoss } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import DungeonsModal from './DungeonsModal.vue';

enableAutoUnmount(afterEach);

const text = (sel: string) => document.body.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
const all = (sel: string) => [...document.body.querySelectorAll(sel)].map((el) => el.textContent!.replace(/\s+/g, ' ').trim());

describe('DungeonsModal', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, heroPending: false, level: 22 });
    useBossStore().setBoss(generateBoss(23, createRng(5)));
    useAccountStore().addGems(250 - useAccountStore().account.gems);
  });

  async function open(progress?: { bought?: true; beaten?: number[]; cleared?: true }) {
    if (progress) useAccountStore().setAccount({ ...useAccountStore().account, dungeons: { crypt: progress } });
    const wrapper = mount(DungeonsModal, { props: { modelValue: true } });
    await nextTick();
    return wrapper;
  }
  async function pickCrypt() {
    (document.body.querySelector('.dcard') as HTMLElement).click();
    await nextTick();
  }

  it('an unbought dungeon shows Enter ◆200 and one tap buys and enters', async () => {
    const wrapper = await open();
    expect(text('.dcard .tag')).toBe('200');
    await pickCrypt();
    expect(text('.dungeon-enter .acts button')).toBe('Enter 200');
    (document.body.querySelector('.dungeon-enter .acts button') as HTMLElement).click();
    await nextTick();
    expect(useAccountStore().account.gems).toBe(50);
    expect(useBossStore().boss.dungeon).toEqual({ id: 'crypt', slot: 0 });
    expect(wrapper.emitted('entered')?.[0]).toEqual(['crypt']);
  });

  it('a bought dungeon shows Enter', async () => {
    await open({ bought: true });
    expect(document.body.querySelector('.dcard .tag')).toBeNull();
    await pickCrypt();
    expect(text('.dungeon-enter .acts button')).toBe('Enter');
  });

  it("a cleared dungeon's doorway shows ✓ Cleared where the price sits", async () => {
    await open({ bought: true, beaten: [0, 1, 2, 3, 4, 5], cleared: true });
    expect(text('.dcard .foot .st')).toBe('Cleared');
  });

  it('the ledger shows each boss’s gold, 1x for a boss already beaten', async () => {
    await open({ bought: true, beaten: [0] });
    await pickCrypt();
    const gold = all('.dungeon-enter .lr .gp');
    expect(gold).toHaveLength(6);
    expect(gold[0]).toBe(String(bossGold(23)));
    expect(gold[1]).toBe(String(2 * bossGold(24)));
  });

  it('Clear rewards lists the relic, Guaranteed Epic, Exclusive Arena Skin and the gold total', async () => {
    await open({ bought: true });
    await pickCrypt();
    expect(text('.dungeon-enter .label.grp')).toBe('Clear rewards');
    expect(text('.clear-rewards .show .rn')).toBe('Drowned Bell');
    const rows = all('.clear-rewards .ar .t');
    const total = [0, 1, 2, 3, 4, 5].reduce((sum, i) => sum + 2 * bossGold(23 + i), 0);
    expect(rows).toEqual(['Guaranteed Epic', 'Exclusive Arena Skin', `${total.toLocaleString('en-US')} Gold`]);
  });

  it('an unseen boss reads ???', async () => {
    await open({ bought: true, beaten: [0, 1] });
    await pickCrypt();
    expect(all('.dungeon-enter .lr .ln')).toEqual(['Drowned Squire', 'Bell Wraith', '???', '???', '???', '???']);
  });
});
