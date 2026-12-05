// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import GameToast from './GameToast.vue';

enableAutoUnmount(afterEach);

describe('GameToast', () => {
  // On phones the shell is position: fixed, its own stacking layer, so a dock
  // inside it sits under every window whatever its z-index.
  it('docks on the page body, out of the shell, with the slot inside', () => {
    const shell = document.createElement('div');
    document.body.appendChild(shell);
    mount(GameToast, { attachTo: shell, slots: { default: '<i class="strip" />' } });
    const dock = document.querySelector('.game-toast-dock');
    expect(dock?.parentElement).toBe(document.body);
    expect(dock?.querySelector('.strip')).not.toBeNull();
    shell.remove();
  });
});
