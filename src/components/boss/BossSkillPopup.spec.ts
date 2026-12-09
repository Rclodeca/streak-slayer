// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useBossSkillCard } from '../../composables/useBossSkillCard';
import BossSkillPopup from './BossSkillPopup.vue';

enableAutoUnmount(afterEach);

describe('BossSkillPopup', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    setActivePinia(createPinia());
  });

  afterEach(() => useBossSkillCard().clear());

  it('a fired Venom shows its name and line, from the registry', async () => {
    mount(BossSkillPopup);
    useBossSkillCard().showBossSkill({ skill: 'venom', outcome: 'landed' });
    await nextTick();
    expect(document.body.querySelector('.skill-name')?.textContent).toBe('Venom');
    expect(document.body.querySelector('.skill-line')?.textContent).toBe('Hits poison you. A perfect day cures it.');
  });

  it('a fired Toll still shows its own line', async () => {
    mount(BossSkillPopup);
    useBossSkillCard().showBossSkill({ skill: 'toll', outcome: 'landed' });
    await nextTick();
    expect(document.body.querySelector('.skill-name')?.textContent).toBe('Toll');
  });
});
