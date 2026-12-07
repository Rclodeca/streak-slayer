// @vitest-environment jsdom
//
// Needs a real localStorage, matching the convention used by
// `store/themeStore.spec.ts`.

import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEY, useHintStore } from './hintStore';

describe('hintStore', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('a brand-new player starts with every hint unseen, and that sticks', () => {
    useHintStore().settle(false, false);
    expect(useHintStore().seen).toEqual({ checkGood: false, checkBad: false, addTask: false });

    // Reloading once they've added habits and opened Tasks doesn't count them as an old player.
    setActivePinia(createPinia());
    useHintStore().settle(true, true);
    expect(useHintStore().seen).toEqual({ checkGood: false, checkBad: false, addTask: false });
  });

  it('a player who had habits before hints existed never sees them', () => {
    useHintStore().settle(true, false);
    expect(useHintStore().seen).toEqual({ checkGood: true, checkBad: true, addTask: false });
  });

  it('hints stored before the Tasks hint count it seen only when Tasks is already open', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ checkGood: true, checkBad: false }));
    useHintStore().settle(true, true);
    expect(useHintStore().seen).toEqual({ checkGood: true, checkBad: false, addTask: true });

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ checkGood: true, checkBad: true }));
    setActivePinia(createPinia());
    useHintStore().settle(true, false);
    expect(useHintStore().seen.addTask).toBe(false);
    // Settled once: opening Tasks later doesn't skip it.
    setActivePinia(createPinia());
    useHintStore().settle(true, true);
    expect(useHintStore().seen.addTask).toBe(false);
  });

  it('markSeen persists', () => {
    useHintStore().settle(false, false);
    useHintStore().markSeen('checkBad');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual({ checkGood: false, checkBad: true, addTask: false });
  });
});
