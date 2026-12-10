// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDungeonKeys, bossGold, createRng, dungeonKeys, generateBoss } from '../../game-engine';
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

  it('is a tall sheet on a phone and a centred window on wider screens', async () => {
    await open();
    expect(document.body.querySelector('.modal-content')?.classList.contains('sheet')).toBe(false);
    document.body.innerHTML = '';
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    mount(DungeonsModal, { props: { modelValue: true } });
    await nextTick();
    expect(document.body.querySelector('.modal-content')?.classList.contains('tall')).toBe(true);
    vi.unstubAllGlobals();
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
    expect(text('.dcard .tag')).toBe('1 or 200');
    await pickCrypt();
    expect(text('.dungeon-enter .acts button')).toBe('Enter 200');
    (document.body.querySelector('.dungeon-enter .acts button') as HTMLElement).click();
    await nextTick();
    expect(useAccountStore().account.gems).toBe(50);
    expect(useBossStore().boss.dungeon).toEqual({ id: 'crypt', slot: 0 });
    expect(wrapper.emitted('entered')?.[0]).toEqual(['crypt']);
  });

  it('the sheet head shows the keys held, 0 too, and an unbought door offers a key or gems', async () => {
    await open();
    expect(text('.dungeon-keys')).toBe('0');
    expect(document.body.querySelector('.dungeon-keys')?.classList.contains('empty')).toBe(true);
    useAccountStore().setAccount(addDungeonKeys(useAccountStore().account, 2));
    await nextTick();
    expect(text('.dungeon-keys')).toBe('2');
    expect(document.body.querySelector('.dungeon-keys')?.classList.contains('empty')).toBe(false);
    expect(text('.dcard .tag')).toBe('1 or 200');
  });

  it('holding a key, an unbought door shows the keys and Enter spends one, not gems', async () => {
    useAccountStore().setAccount(addDungeonKeys(useAccountStore().account, 1));
    const wrapper = await open();
    await pickCrypt();
    expect(text('.dungeon-enter .dungeon-keys')).toBe('1');
    expect(text('.dungeon-enter .acts button')).toBe('Enter 1');
    expect(document.body.querySelector('.dungeon-enter .acts .key-fee')).not.toBeNull();
    (document.body.querySelector('.dungeon-enter .acts button') as HTMLElement).click();
    await nextTick();
    expect(dungeonKeys(useAccountStore().account)).toBe(0);
    expect(useAccountStore().account.gems).toBe(250);
    expect(useBossStore().boss.dungeon).toEqual({ id: 'crypt', slot: 0 });
    expect(wrapper.emitted('entered')?.[0]).toEqual(['crypt']);
  });

  it('with no key the door still shows the keys, at 0, beside the gems held, and Enter costs gems', async () => {
    await open();
    await pickCrypt();
    expect(text('.dungeon-enter .dungeon-keys:not(.gems)')).toBe('0');
    expect(document.body.querySelector('.dungeon-enter .dungeon-keys.gems')).not.toBeNull();
    expect(text('.dungeon-enter .acts button')).toBe('Enter 200');
  });

  it('a bought dungeon shows Enter', async () => {
    await open({ bought: true });
    // The Crypt's card (first): the Hollow below it is still unbought and shows its price.
    expect(document.body.querySelector('.dcard:first-child .tag')).toBeNull();
    await pickCrypt();
    expect(text('.dungeon-enter .acts button')).toBe('Enter');
    expect(document.body.querySelector('.dungeon-enter .dungeon-keys')).toBeNull();
  });

  it('a bought, uncleared doorway shows the best so far where the price sits', async () => {
    await open({ bought: true, beaten: [0, 1] });
    expect(text('.dcard .foot .st')).toBe('Best 2/6');
  });

  it('bought with no boss beaten reads Best 0/6', async () => {
    await open({ bought: true });
    expect(text('.dcard .foot .st')).toBe('Best 0/6');
  });

  it("a cleared dungeon's doorway shows ✓ Cleared where the price sits", async () => {
    await open({ bought: true, beaten: [0, 1, 2, 3, 4, 5], cleared: true });
    expect(text('.dcard .foot .st')).toBe('Cleared');
  });

  it('a cleared dungeon’s title card carries a Cleared plate and the button reads Enter again', async () => {
    const wrapper = await open({ bought: true, beaten: [0, 1, 2, 3, 4, 5], cleared: true });
    await pickCrypt();
    expect(text('.dungeon-enter .seal')).toBe('Cleared');
    expect(text('.dungeon-enter .acts button')).toBe('Enter again');
    (document.body.querySelector('.dungeon-enter .acts button') as HTMLElement).click();
    await nextTick();
    expect(wrapper.emitted('entered')?.[0]).toEqual(['crypt']);
  });

  it('an uncleared title card has no Cleared plate', async () => {
    await open({ bought: true, beaten: [0, 1] });
    await pickCrypt();
    expect(document.body.querySelector('.dungeon-enter .seal')).toBeNull();
    expect(text('.dungeon-enter .acts button')).toBe('Enter');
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
    expect(text('.clear-rewards .show .rn')).toBe("Wraith's Knell");
    const rows = all('.clear-rewards .ar .t');
    const total = [0, 1, 2, 3, 4, 5].reduce((sum, i) => sum + 2 * bossGold(23 + i), 0);
    expect(rows).toEqual(['Guaranteed Epic', 'Exclusive Arena Skin', `${total.toLocaleString('en-US')} Gold`]);
  });

  it('an unseen boss reads ???', async () => {
    await open({ bought: true, beaten: [0, 1] });
    await pickCrypt();
    expect(all('.dungeon-enter .lr .ln')).toEqual(['Hollow Reaper', 'Bell Wraith', '???', '???', '???', '???']);
  });
});
