// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bossGold } from '../../game-engine';
import { useCombatActions } from '../../composables/useCombatActions';
import { useTitleCard } from '../../composables/useTitleCard';
import DungeonClear from './DungeonClear.vue';

enableAutoUnmount(afterEach);

const text = (sel: string) => document.body.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();

describe('DungeonClear', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    vi.useFakeTimers();
  });

  afterEach(() => {
    useCombatActions().pendingClear.value = null;
    useTitleCard().clear();
    vi.useRealTimers();
  });

  it('pendingClear shows Dungeon cleared with the ledger, rewards won and Return', async () => {
    mount(DungeonClear);
    await nextTick();
    expect(document.body.querySelector('.dungeon-clear')).toBeNull();
    useCombatActions().pendingClear.value = { id: 'crypt', start: 23, beatenBefore: [0] };
    await nextTick();
    expect(text('.dungeon-clear .big')).toBe('Dungeon cleared');
    expect(text('.dungeon-clear .dn-line')).toBe('The Drowned Crypt');
    expect(document.body.querySelectorAll('.dungeon-clear .lr.slain')).toHaveLength(6);
    const total = bossGold(23) + [1, 2, 3, 4, 5].reduce((sum, i) => sum + 2 * bossGold(23 + i), 0);
    expect(text('.dungeon-clear .clear-rewards .ar:last-child .t')).toBe(`${total.toLocaleString('en-US')} Gold`);
    expect(text('.dungeon-clear .acts .primary-button')).toBe('Return');
  });

  it('Return clears pendingClear and plays the fade', async () => {
    mount(DungeonClear);
    useCombatActions().pendingClear.value = { id: 'crypt', start: 23, beatenBefore: [] };
    await nextTick();
    (document.body.querySelector('.dungeon-clear .primary-button') as HTMLElement).click();
    await nextTick();
    expect(useCombatActions().pendingClear.value).toBeNull();
    expect(useTitleCard().card.value?.title).toBe('The road');
  });
});
