// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRng, generateBoss, makePracticeDummy } from '../../game-engine';
import { useBossStore } from '../../store/bossStore';
import { useDebugTrialsBadgeStore } from '../../store/debugTrialsBadgeStore';
import { STORAGE_KEY, useFocusModeStore } from '../../store/focusModeStore';
import { useLogVisibleStore } from '../../store/logVisibleStore';
import AppMenu from './AppMenu.vue';

enableAutoUnmount(afterEach);

const drawer = () => document.body.querySelector('.menu-drawer');
const items = () => [...document.body.querySelectorAll<HTMLElement>('.menu-drawer .menu-item')];
const item = (text: string) => items().find((el) => el.textContent?.trim().startsWith(text))!;

async function openMenu(props: { trialsBadge?: boolean } = {}) {
  const wrapper = mount(AppMenu, { attachTo: document.body, props });
  await wrapper.find('.menu-button').trigger('click');
  return wrapper;
}

describe('AppMenu', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });

  it('opens a drawer with the account row on top, and no High Scores, dev entry or theme picker', async () => {
    await openMenu();
    expect(drawer()?.getAttribute('aria-label')).toBe('Menu');
    expect(drawer()?.querySelector('.acct-row')?.textContent).toContain('Account Lv. 1');
    const text = drawer()?.textContent ?? '';
    expect(text).not.toContain('High Scores');
    expect(text).not.toContain('Dev');
    expect(text).not.toContain('Theme');
    expect(item('Settings')).toBeTruthy();
  });

  it('asks for How to play, and closes the menu', async () => {
    const wrapper = await openMenu();
    item('How to play').click();
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('how-to-play')).toHaveLength(1);
    expect(drawer()).toBeNull();
  });

  it('lists what to do, then today, then help and setup', async () => {
    useBossStore().setBoss(generateBoss(23, createRng(5)));
    const names = () => items().map((el) => el.textContent!.replace(/\d+/g, '').trim());
    const wide = await openMenu();
    expect(names()).toEqual(['Achievements', 'Dungeons', 'Gem shop', 'Undo check', 'How to play', 'Settings']);
    expect(document.body.querySelectorAll('.menu-drawer .items')).toHaveLength(3);
    wide.unmount();

    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    await openMenu();
    expect(names()).toEqual(['Achievements', 'Dungeons', 'Gem shop', 'Game log', 'Undo check', 'How to play', 'Settings']);
    vi.unstubAllGlobals();
  });

  it('keeps Focus mode and Show game log in Settings, as switches that stay put when flipped', async () => {
    const wrapper = await openMenu();
    expect(items().some((el) => /Focus mode|Show game log/.test(el.textContent ?? ''))).toBe(false);
    item('Settings').click();
    await wrapper.vm.$nextTick();
    const sw = (name: string) => [...document.body.querySelectorAll<HTMLElement>('.settings-page [role=switch]')].find((el) => el.textContent?.includes(name))!;
    expect(sw('Focus mode').textContent).toContain('A slim stage, more room for your lists');
    expect(sw('Focus mode').getAttribute('aria-checked')).toBe('false');
    sw('Focus mode').click();
    await wrapper.vm.$nextTick();
    expect(useFocusModeStore().on).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).toBe('on');
    expect(sw('Focus mode').getAttribute('aria-checked')).toBe('true');
    expect(sw('Show game log').textContent).toContain('The game log in the side column');
    sw('Show game log').click();
    await wrapper.vm.$nextTick();
    expect(useLogVisibleStore().on).toBe(true);
    expect(document.body.querySelector('.menu-page .settings-page')).not.toBeNull();
  });

  it('always offers Achievements, and wears their badge on the button only when the stage has no Achievements button', async () => {
    useDebugTrialsBadgeStore().set(3, null);
    const without = await openMenu();
    expect(without.find('.trials-count').exists()).toBe(false);
    expect(item('Achievements').querySelector('.count')?.textContent).toBe('3');
    without.unmount();

    const wrapper = await openMenu({ trialsBadge: true });
    expect(wrapper.find('.menu-button .trials-count').text()).toBe('3');
    item('Achievements').click();
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('trials')).toHaveLength(1);
    expect(drawer()).toBeNull();
  });

  it('offers the Dungeons, but not while the Practice Dummy stands', async () => {
    useBossStore().setBoss(makePracticeDummy());
    const dummy = await openMenu();
    expect(items().some((el) => el.textContent?.includes('Dungeons'))).toBe(false);
    dummy.unmount();

    useBossStore().setBoss(generateBoss(23, createRng(5)));
    const wrapper = await openMenu();
    item('Dungeons').click();
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('dungeons')).toHaveLength(1);
    expect(drawer()).toBeNull();
  });

  it('opens the game log in its popup on a phone, with no Show game log in Settings', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    const wrapper = await openMenu();
    item('Settings').click();
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('.settings-page')?.textContent).not.toContain('Show game log');
    (document.body.querySelector('.menu-page button.page-back') as HTMLElement).click();
    await wrapper.vm.$nextTick();
    item('Game log').click();
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('log')).toHaveLength(1);
    expect(drawer()).toBeNull();
    vi.unstubAllGlobals();
  });

  it('always lists the Gem shop, and asks for it', async () => {
    const wrapper = await openMenu();
    item('Gem shop').click();
    await wrapper.vm.$nextTick();
    expect(wrapper.emitted('gem-shop')).toHaveLength(1);
    expect(drawer()).toBeNull();
  });

  it('lights the three places to go, each in its own colour, and leaves the rest silver', async () => {
    useBossStore().setBoss(generateBoss(23, createRng(5)));
    await openMenu();
    const lit = items().filter((el) => el.classList.contains('lit')).map((el) => el.textContent!.replace(/\d+/g, '').trim());
    expect(lit).toEqual(['Achievements', 'Dungeons', 'Gem shop']);
    expect(item('Achievements').classList.contains('k-gold')).toBe(true);
    expect(item('Dungeons').classList.contains('k-torch')).toBe(true);
    expect(item('Gem shop').classList.contains('k-gem')).toBe(true);
    expect(item('Achievements').querySelector('.lucide-trophy')).not.toBeNull();
  });

  it('greys out Undo with nothing to undo', async () => {
    await openMenu();
    expect((item('Undo') as HTMLButtonElement).disabled).toBe(true);
  });

  it('closes on a tap on the shade, which reaches nothing behind it', async () => {
    const wrapper = await openMenu();
    (document.body.querySelector('.menu-shade') as HTMLElement).click();
    await wrapper.vm.$nextTick();
    expect(drawer()).toBeNull();
  });

  it('opens the Account page from the account row, and goes back to the menu', async () => {
    const wrapper = await openMenu();
    (drawer()!.querySelector('.acct-row') as HTMLElement).click();
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('.menu-page .account-page')).not.toBeNull();
    (document.body.querySelector('.menu-page button.page-back') as HTMLElement).click();
    await wrapper.vm.$nextTick();
    expect(document.body.querySelector('.menu-page')).toBeNull();
    expect(drawer()).not.toBeNull();
  });

  it('opens Settings with Export and Import', async () => {
    const wrapper = await openMenu();
    item('Settings').click();
    await wrapper.vm.$nextTick();
    const page = document.body.querySelector('.menu-page .settings-page')!;
    expect(page.textContent).toContain('Save your run to a file');
    expect(page.textContent).toContain('Load a run from a file');
  });

  it('closes everything on Escape, and opens on the menu again', async () => {
    const wrapper = await openMenu();
    item('Settings').click();
    await wrapper.vm.$nextTick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await wrapper.vm.$nextTick();
    expect(drawer()).toBeNull();
    expect(document.body.querySelector('.menu-page')).toBeNull();
    await wrapper.find('.menu-button').trigger('click');
    expect(drawer()).not.toBeNull();
    expect(document.body.querySelector('.menu-page')).toBeNull();
  });
});
