// @vitest-environment jsdom

import { createPinia, setActivePinia } from 'pinia';
import { effectScope, nextTick } from 'vue';
import type { EffectScope } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SKIN_CATALOG, createCharacter, createRng } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useCharacterStore } from '../store/characterStore';
import { useSkinUnveilStore } from '../store/skinUnveilStore';
import { useSkins } from './useSkins';
import { useSkinUnveil } from './useSkinUnveil';

describe('useSkinUnveil', () => {
  const arenaSkin = SKIN_CATALOG.find((skin) => skin.kind === 'arena')!;
  const homeSkin = SKIN_CATALOG.find((skin) => skin.kind === 'home')!;

  // Each test's places watch in a scope of their own, stopped after it, and its looks finish playing.
  let scope: EffectScope;
  beforeEach(() => {
    vi.useFakeTimers();
    scope = effectScope();
    localStorage.clear();
    setActivePinia(createPinia());
    useCharacterStore().setCharacter(createCharacter(createRng(1), 'cleric'));
    useAccountStore().account.gems = 500;
  });
  afterEach(() => {
    scope.stop();
    useSkins().dismissBought();
    vi.runAllTimers();
    vi.useRealTimers();
  });
  const watch = (unveil: ReturnType<typeof useSkinUnveil>, slots: ('arena' | 'home')[]) => scope.run(() => unveil.watchPlace(() => slots));

  it('waits out the reveal screen, then plays the look once where its place is on screen', async () => {
    const skins = useSkins();
    const unveil = useSkinUnveil();
    skins.buy(arenaSkin.id);
    watch(unveil, ['arena']);
    await nextTick();
    expect(unveil.active.value.arena).toBeUndefined();
    skins.dismissBought();
    await nextTick();
    expect(unveil.active.value.arena).toMatchObject({ from: 'stage/arena6b', name: arenaSkin.name });
    expect(useSkinUnveilStore().pending.arena).toBeUndefined();
  });

  it('leaves a look for a place not on screen, and plays a look worn with no name', async () => {
    const skins = useSkins();
    const unveil = useSkinUnveil();
    skins.buy(homeSkin.id);
    skins.dismissBought();
    watch(unveil, ['arena']);
    await nextTick();
    expect(useSkinUnveilStore().pending.home).toBeDefined();
    skins.wear('home', null);
    watch(unveil, ['home']);
    await nextTick();
    expect(unveil.active.value.home).toMatchObject({ from: homeSkin.art, name: null });
  });

  it('drops a look taken off before its place came up', async () => {
    const skins = useSkins();
    skins.buy(arenaSkin.id);
    skins.dismissBought();
    useAccountStore().wearSkin('arena', null);
    const unveil = useSkinUnveil();
    watch(unveil, ['arena']);
    await nextTick();
    expect(unveil.active.value.arena).toBeUndefined();
    expect(useSkinUnveilStore().pending.arena).toBeUndefined();
  });
});
