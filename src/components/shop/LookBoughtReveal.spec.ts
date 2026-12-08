// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSkins } from '../../composables/useSkins';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import LookBoughtReveal from './LookBoughtReveal.vue';

enableAutoUnmount(afterEach);

const CRYPT = 'arena-drowned-crypt';
const buttons = () => [...document.body.querySelectorAll('.bought-reveal button')].map((b) => b.textContent!.trim());

describe('LookBoughtReveal', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    useCharacterStore().setCharacter({ ...useCharacterStore().character, heroPending: false });
    useAccountStore().account.ownedSkinIds = [CRYPT];
  });

  afterEach(() => useSkins().dismissBought());

  it('a won look offers Wear and Onward, not Worn; Wear puts it on', async () => {
    useSkins().showWon(CRYPT);
    mount(LookBoughtReveal);
    await nextTick();
    expect(document.body.querySelector('.bought-reveal .worn')).toBeNull();
    expect(buttons()).toEqual(['Wear', 'Onward']);
    (document.body.querySelector('.bought-reveal .wear') as HTMLElement).click();
    await nextTick();
    expect(useAccountStore().account.wornSkins?.arena).toBe(CRYPT);
    expect(document.body.querySelector('.bought-reveal')).toBeNull();
  });

  it("a won look's Onward leaves it unworn", async () => {
    useSkins().showWon(CRYPT);
    mount(LookBoughtReveal);
    await nextTick();
    (document.body.querySelector('.bought-reveal .onward') as HTMLElement).click();
    await nextTick();
    expect(useAccountStore().account.wornSkins?.arena).toBeUndefined();
    expect(document.body.querySelector('.bought-reveal')).toBeNull();
  });
});
