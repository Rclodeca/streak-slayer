// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { nextTick } from 'vue';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERSONALITY_NAME, SKIN_CATALOG, dungeonDef } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { holdHp, playHit } from '../../composables/useHitFeed';
import { useSkins } from '../../composables/useSkins';
import { useBossStore } from '../../store/bossStore';
import { useCharacterStore } from '../../store/characterStore';
import { useDebugBackdropStore } from '../../store/debugBackdropStore';
import { useFocusModeStore } from '../../store/focusModeStore';
import { useTabStore } from '../../store/tabStore';
import BossBar from '../boss/BossBar.vue';
import FightStage from './FightStage.vue';
import { IMPACT_MS } from './hitFx';

enableAutoUnmount(afterEach);

describe('FightStage', () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
    // jsdom has no ResizeObserver; the hero's stat line watches its own size.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const mountStage = () => mount(FightStage, { global: { stubs: { teleport: true } } });

  it('holds the boss and the hero on one stage', () => {
    const wrapper = mountStage();
    expect(wrapper.find('.stage-inner .boss-panel').exists()).toBe(true);
    expect(wrapper.find('.stage-inner .character-panel').exists()).toBe(true);
  });

  it('hands the stage where its blocks end, so the tap areas can step around text that grew', async () => {
    // jsdom has no layout: place the stage and its two blocks as larger
    // system text would, the hero's block reaching up past the 212px step.
    const rects: Record<string, Partial<DOMRect>> = {
      'stage-inner': { top: 100, bottom: 400, height: 300 },
      'boss-block': { top: 110, bottom: 233, height: 123 },
      'hero-block': { top: 305, bottom: 386, height: 81 },
    };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const key = Object.keys(rects).find((k) => this.classList.contains(k));
      return { top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, ...(key ? rects[key] : {}) } as DOMRect;
    });
    const wrapper = mountStage();
    await nextTick();
    const style = wrapper.find('.stage-inner').attributes('style');
    expect(style).toContain('--boss-bottom: 133px');
    expect(style).toContain('--hero-top: 205px');
  });

  describe('the tap areas', () => {
    const stubPhone = () => vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));

    it('split down the middle on the phone full stage, the hero on the left', () => {
      stubPhone();
      const style = mountStage().find('.stage-inner').attributes('style');
      expect(style).toContain('--split-x: 44%');
      expect(style).toContain('--split-x2: 44%');
      expect(style).toContain('--split-yl: 0px');
      expect(style).toContain('--split-ym: 100%');
      expect(style).toContain('--split-yr: 100%');
    });

    it('keep the diagonal step on wider screens', () => {
      expect(mountStage().find('.stage-inner').attributes('style') ?? '').not.toContain('--split-x');
    });

    it("leave the Focus strip's own split alone", async () => {
      stubPhone();
      useFocusModeStore().setOn(true);
      const wrapper = mountStage();
      await nextTick();
      expect(wrapper.find('.stage-inner').attributes('style') ?? '').not.toContain('--split-x');
    });
  });

  it('takes the page menu into its corner', () => {
    const wrapper = mount(FightStage, { slots: { default: '<span class="menu-stub" />' }, global: { stubs: { teleport: true } } });
    expect(wrapper.find('.stage-menu .menu-stub').exists()).toBe(true);
  });

  it('shrinks to the focus strip when Focus mode is on', async () => {
    const wrapper = mountStage();
    expect(wrapper.find('.fight-stage').classes()).not.toContain('focus');
    useFocusModeStore().setOn(true);
    await nextTick();
    expect(wrapper.find('.fight-stage').classes()).toContain('focus');
  });

  it('stays the full stage on every phone tab (the Hero and Talents tabs swap it out instead)', async () => {
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
    const wrapper = mountStage();
    const tabStore = useTabStore();
    for (const tab of ['quests', 'hero', 'talents', 'skills'] as const) {
      tabStore.select(tab);
      await nextTick();
      expect(wrapper.find('.fight-stage').classes()).not.toContain('focus');
    }
  });

  it('keeps the full stage on every tab on wider screens', async () => {
    const wrapper = mountStage();
    useTabStore().select('hero');
    await nextTick();
    expect(wrapper.find('.fight-stage').classes()).not.toContain('focus');
  });

  it('keeps the plain night in the focus strip: no scene, no day ink', async () => {
    useBossStore().boss.personality = 'tank';
    const wrapper = mountStage();
    expect(wrapper.find('.stage-bg .stage-scene').exists()).toBe(true);
    useFocusModeStore().setOn(true);
    await nextTick();
    const stage = wrapper.find('.fight-stage');
    expect(stage.find('.stage-bg .stage-scene').exists()).toBe(false);
    expect(stage.classes()).not.toContain('day-stage');
  });

  it("puts the boss's scene behind the fight: its stone on the plinths, dark ink on a day scene", async () => {
    useDebugBackdropStore().stage = 'painted';
    const bossStore = useBossStore();
    bossStore.boss.personality = 'balanced';
    const wrapper = mountStage();
    const stage = () => wrapper.find('.fight-stage');
    expect(stage().find('.stage-bg .stage-scene').exists()).toBe(true);
    expect(stage().classes()).not.toContain('day-stage');
    expect(stage().attributes('style')).toContain('--plinth: #1f2534');

    bossStore.boss.personality = 'tank';
    await nextTick();
    expect(stage().classes()).toContain('day-stage');
    expect(stage().attributes('style')).toContain('--plinth: #a85e3a');
  });

  it('draws the default arena, or the worn arena skin', async () => {
    const wrapper = mountStage();
    expect(wrapper.find('.arena-img').attributes('src')).toContain('sprites/stage/arena6b.png');
    const skin = SKIN_CATALOG.find((s) => s.kind === 'arena')!;
    useAccountStore().account.gems = skin.gems;
    useAccountStore().buySkin(skin.id);
    await nextTick();
    expect(wrapper.find('.arena-img').attributes('src')).toContain(`sprites/${skin.art}.png`);
  });

  it('plays no arena wipe for a swap made in a dungeon, and none on the road after', async () => {
    const characterStore = useCharacterStore();
    const skin = SKIN_CATALOG.find((s) => s.kind === 'arena')!;
    useAccountStore().account.gems = skin.gems;
    useAccountStore().buySkin(skin.id);
    useSkins().dismissBought();
    useSkins().wear('arena', null);
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: { id: 'crypt', slot: 1, start: 23, waiting: useBossStore().boss } });
    const wrapper = mountStage();
    await nextTick();
    useSkins().wear('arena', skin.id);
    await nextTick();
    expect(wrapper.find('.arena-img').attributes('src')).toContain(`sprites/${dungeonDef('crypt').arena}.png`);
    expect(wrapper.find('.unveil-wipe').exists()).toBe(false);
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: undefined });
    await nextTick();
    expect(wrapper.find('.arena-img').attributes('src')).toContain(`sprites/${skin.art}.png`);
    expect(wrapper.find('.unveil-wipe').exists()).toBe(false);
  });

  it('drops an arena swapped just before a dungeon, and still wipes one swapped on the road', async () => {
    const characterStore = useCharacterStore();
    const skin = SKIN_CATALOG.find((s) => s.kind === 'arena')!;
    useAccountStore().account.gems = skin.gems;
    useAccountStore().buySkin(skin.id);
    useSkins().dismissBought();
    const wrapper = mountStage();
    await nextTick();
    useSkins().wear('arena', null);
    await nextTick();
    useSkins().wear('arena', skin.id);
    await nextTick();
    expect(wrapper.find('.unveil-wipe').exists()).toBe(true);
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: { id: 'crypt', slot: 1, start: 23, waiting: useBossStore().boss } });
    await nextTick();
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: undefined });
    await nextTick();
    expect(wrapper.find('.arena-img').attributes('src')).toContain(`sprites/${skin.art}.png`);
  });

  it('keeps the light ink over the arena, which is always night, even for a boss with a day scene', async () => {
    const bossStore = useBossStore();
    bossStore.boss.personality = 'tank';
    const wrapper = mountStage();
    expect(useDebugBackdropStore().stage).not.toBe('painted');
    expect(wrapper.find('.fight-stage').classes()).not.toContain('day-stage');
  });

  it('feeds the drop-down bar the boss and the hero, parked until the stage scrolls away', () => {
    const wrapper = mountStage();
    const bar = wrapper.findComponent(BossBar);
    const boss = useBossStore().boss;
    expect(bar.props('name')).toBe(PERSONALITY_NAME[boss.personality]);
    expect(bar.props('heroLevel')).toBe(useCharacterStore().character.level);
    expect(bar.props('shown')).toBe(false);
  });

  it('plays hits while it is up, and stops when it goes', () => {
    const hit = { kind: 'strike', by: 'hero', type: 'magic', amount: 74, crit: false, hp: -74, bossIndex: useBossStore().boss.index } as const;
    const wrapper = mountStage();
    expect(wrapper.find('.stage-inner .fx-layer').exists()).toBe(true);
    expect(playHit(hit)).toBe(IMPACT_MS.magic);
    wrapper.unmount();
    expect(playHit(hit)).toBe(0);
  });

  it('feeds the drop-down bar the HP as shown, held back while a blow is on its way', async () => {
    const boss = useBossStore().boss;
    const hero = useCharacterStore().character;
    const wrapper = mountStage();
    holdHp(boss.index, -40);
    holdHp('hero', -25);
    await nextTick();
    const bar = wrapper.findComponent(BossBar);
    expect(bar.props('current')).toBe(Math.min(boss.maxHealth, boss.health + 40));
    expect(bar.props('heroCurrent')).toBe(Math.min(bar.props('heroMax'), hero.currentHealth + 25));
  });

  it('the stage marker reads Crypt and slot+1/6', async () => {
    const characterStore = useCharacterStore();
    const bossStore = useBossStore();
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: { id: 'crypt', slot: 1, start: 23, waiting: bossStore.boss } });
    const wrapper = mountStage();
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.dungeon-mark').text()).toMatch(/^Crypt/);
    expect(wrapper.find('.dungeon-mark b').text()).toBe('2/6');
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: undefined });
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.dungeon-mark').exists()).toBe(false);
  });

  it('shows no dungeon on the focus strip: no marker, frame or tint', async () => {
    const characterStore = useCharacterStore();
    characterStore.setCharacter({ ...characterStore.character, dungeonRun: { id: 'crypt', slot: 1, start: 23, waiting: useBossStore().boss } });
    useFocusModeStore().setOn(true);
    const wrapper = mountStage();
    await nextTick();
    expect(wrapper.find('.dungeon-mark').exists()).toBe(false);
    expect(wrapper.find('.fight-stage').classes()).not.toContain('in-dungeon');
    expect(wrapper.find('.stage-bg').attributes('style')).toBeUndefined();
  });

  it("drops the hero's prestige numeral on the focus strip", async () => {
    useAccountStore().account.prestige = 2;
    const wrapper = mountStage();
    await nextTick();
    expect(wrapper.find('.name-prestige').exists()).toBe(true);
    useFocusModeStore().setOn(true);
    await nextTick();
    expect(wrapper.find('.name-prestige').exists()).toBe(false);
  });

});
