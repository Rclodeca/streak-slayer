// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { talentRank } from '../../game-engine';
import type { TalentId } from '../../game-engine';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useTabStore } from '../../store/tabStore';
import TalentSection from './TalentSection.vue';

enableAutoUnmount(afterEach);

// jsdom has no matchMedia, which usePhoneLayout reads as the desktop layout.
function layout(phone: boolean) {
  window.matchMedia = ((query: string) => ({ matches: phone, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('TalentSection', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    layout(true);
  });

  const q = (selector: string) => document.body.querySelector<HTMLElement>(selector);
  const mountSection = () => mount(TalentSection, { attachTo: document.body });
  const node = (wrapper: ReturnType<typeof mount>, name: string) => wrapper.findAll('.cell').find((cell) => cell.find('.nm').text() === name)!;
  const plinth = (wrapper: ReturnType<typeof mount>, name: string) => wrapper.findAll('.pl').find((pl) => pl.text().startsWith(name))!;

  function heroAt(level: number, talents?: Partial<Record<TalentId, number>>, gold = 5000, gems = 0, talentPoints = 5) {
    const store = useCharacterStore();
    store.setCharacter({ ...store.character, level, talents, gold, talentPoints });
    useAccountStore().initFromSave({ startingGemsPaid: true, gems, highestLevel: level }, level);
    return store;
  }

  it('is sealed under a lock before level 5, with no tree', () => {
    heroAt(4);
    const wrapper = mountSection();
    expect(wrapper.find('.talent-sealed').text()).toContain('Reach level 5');
    expect(wrapper.find('.cell').exists()).toBe(false);
  });

  it('leaves the gold and gems to the purse hanging from the top-left', () => {
    heroAt(9, { might: 2 }, 250, 3);
    const wrapper = mountSection();
    expect(wrapper.find('.talent-header .currency').exists()).toBe(false);
  });

  it('shows the runes on the top row, the rune and its count', () => {
    heroAt(9, { might: 2 }, 250, 3, 3);
    const runes = mountSection().find('.talent-top .talent-points');
    expect(runes.text()).toBe('3');
    expect(runes.attributes('aria-label')).toBe('3 runes');
    expect(runes.find('.lucide-rune').exists()).toBe(true);
    heroAt(9, { might: 2 }, 250, 3, 1);
    expect(mountSection().find('.talent-top .talent-points').attributes('aria-label')).toBe('1 rune');
  });

  it('shows each node’s gold under its name', () => {
    heroAt(9);
    const wrapper = mountSection();
    expect(node(wrapper, 'Might').find('.cost').text()).toBe('25');
    expect(node(wrapper, 'Executioner').find('.cost').text()).toBe('1,500');
  });

  it('puts the crest and a plain Talents title on the top row', () => {
    heroAt(9, { might: 2 }, 250, 3);
    const wrapper = mountSection();
    expect(wrapper.find('.talent-top .prestige-crest').exists()).toBe(true);
    expect(wrapper.find('.talent-top .talent-title').text()).toBe('Talents');
    expect(wrapper.find('.talent-band').exists()).toBe(false);
    expect(wrapper.find('.section-title').exists()).toBe(false);
  });

  it('has no Permanent upgrades note', () => {
    heroAt(9, { might: 2 }, 250, 3);
    expect(mountSection().text()).not.toContain('Permanent upgrades.');
  });

  it('shows the Damage shoot from its top node down, a node each with its name', () => {
    heroAt(9);
    const names = mountSection().findAll('.cell .nm').map((n) => n.text());
    expect(names[0]).toBe('Executioner');
    expect(names.at(-1)).toBe('Might');
    expect(names).toContain('Weekly Might');
    expect(names).not.toContain('Vigor');
  });

  it('marks a node open, ranked, full or locked', () => {
    heroAt(20, { might: 3, precision: 1 });
    const wrapper = mountSection();
    expect(node(wrapper, 'Might').classes()).toContain('full');
    expect(node(wrapper, 'Precision').classes()).toContain('has');
    expect(node(wrapper, 'Brawn').classes()).toContain('open');
    expect(node(wrapper, 'Arcana').classes()).toContain('locked');
    expect(node(wrapper, 'Executioner').classes()).toContain('locked');
  });

  it('lights one pip a rank learned', () => {
    heroAt(20, { might: 3, precision: 1 });
    const wrapper = mountSection();
    expect(node(wrapper, 'Might').findAll('.pip.lit')).toHaveLength(3);
    expect(node(wrapper, 'Precision').findAll('.pip.lit')).toHaveLength(1);
    expect(node(wrapper, 'Precision').findAll('.pip')).toHaveLength(3);
    expect(node(wrapper, 'Keen Edge').findAll('.pip')).toHaveLength(2);
  });

  it('puts a lone offshoot on the right, then the left, and a pair on both sides', () => {
    heroAt(20);
    const wrapper = mountSection();
    const side = (name: string) => ['lft', 'rgt'].find((cls) => node(wrapper, name).classes().includes(cls));
    expect(side('Keen Edge')).toBe('rgt');
    expect(side('Armor Break')).toBe('lft');
    expect(side('Spell Break')).toBe('rgt');
    expect(side('Truestrike')).toBe('rgt');
    expect(side('Weekly Might')).toBe('lft');
    expect(side('Armor Break II')).toBe('rgt');
    expect(side('Spell Break II')).toBe('lft');
  });

  it('opens on the plinth of the shoot with the most points, Damage on a tie', () => {
    heroAt(20);
    expect(mountSection().find('.pl.on').text()).toContain('Damage');
    heroAt(20, { vigor: 3 });
    expect(mountSection().find('.pl.on').text()).toContain('Tank');
  });

  it('counts each shoot’s spent points on its plinth', () => {
    heroAt(20, { might: 3, precision: 1, vigor: 2 });
    const wrapper = mountSection();
    expect(plinth(wrapper, 'Damage').text()).toContain('4 spent');
    expect(plinth(wrapper, 'Tank').text()).toContain('2 spent');
    expect(plinth(wrapper, 'Support').text()).toContain('0 spent');
  });

  it('swaps the tree when another plinth is picked', async () => {
    heroAt(9);
    const wrapper = mountSection();
    await plinth(wrapper, 'Support').trigger('click');
    const names = wrapper.findAll('.cell .nm').map((n) => n.text());
    expect(names[0]).toBe('Blessed');
    expect(names).toContain('Mending');
    expect(names).not.toContain('Might');
    expect(plinth(wrapper, 'Support').classes()).toContain('on');
  });

  describe('the node popup', () => {
    it('opens on a tap with the effect and the Now and Next plates', async () => {
      heroAt(9, { might: 3, precision: 1 });
      const wrapper = mountSection();
      await node(wrapper, 'Precision').find('button').trigger('click');
      expect(q('.talent-popup')).not.toBeNull();
      expect(q('.talent-popup .nm')?.textContent).toBe('Precision');
      expect(q('.talent-popup .desc')?.textContent).toBe('+1% crit chance per rank.');
      expect(q('.talent-popup .plate.now')?.textContent).toContain('Now · 1/3');
      expect(q('.talent-popup .plate.now')?.textContent).toContain('+1%');
      expect(q('.talent-popup .plate.next')?.textContent).toContain('Next · 2/3');
      expect(q('.talent-popup .plate.next')?.textContent).toContain('+2%');
    });

    it('buys a rank with Learn for its gold and a rune, and shows the new rank', async () => {
      const store = heroAt(9, undefined, 150, 0, 3);
      const wrapper = mountSection();
      await node(wrapper, 'Might').find('button').trigger('click');
      q('.talent-popup .learn')!.click();
      await wrapper.vm.$nextTick();
      expect(talentRank(store.character, 'might')).toBe(1);
      expect(store.character.gold).toBe(125);
      expect(store.character.talentPoints).toBe(2);
      expect(wrapper.find('.talent-points').text()).toBe('2');
      expect(q('.talent-popup .plate.now')?.textContent).toContain('Now · 1/3');
      expect(node(wrapper, 'Might').findAll('.pip.lit')).toHaveLength(1);
    });

    it('opens the next node once the one before has a rank', async () => {
      heroAt(9);
      const wrapper = mountSection();
      expect(node(wrapper, 'Precision').classes()).toContain('locked');
      await node(wrapper, 'Might').find('button').trigger('click');
      q('.talent-popup .learn')!.click();
      await wrapper.vm.$nextTick();
      expect(node(wrapper, 'Precision').classes()).toContain('open');
    });

    it('greys Learn out for a locked node', async () => {
      const store = heroAt(9);
      const wrapper = mountSection();
      await node(wrapper, 'Precision').find('button').trigger('click');
      const learn = q('.talent-popup .learn') as HTMLButtonElement;
      expect(learn.disabled).toBe(true);
      learn.click();
      expect(talentRank(store.character, 'precision')).toBe(0);
    });

    it('reads the rank’s gold and one rune on Learn, and no gems', async () => {
      heroAt(9, undefined, 1000, 50);
      const wrapper = mountSection();
      await node(wrapper, 'Might').find('button').trigger('click');
      const learn = q('.talent-popup .learn') as HTMLButtonElement;
      expect(learn.disabled).toBe(false);
      expect(learn.textContent).toContain('Learn');
      expect(learn.querySelector('.price.gold')?.textContent?.trim()).toBe('25');
      expect(learn.querySelector('.price.runes')?.textContent?.trim()).toBe('1');
      expect(learn.querySelector('.price.gems')).toBeNull();
      expect(learn.querySelector('.price.short')).toBeNull();
    });

    it('shows the gold and runes in hand over Learn', async () => {
      heroAt(9, undefined, 1000, 50, 3);
      const wrapper = mountSection();
      await node(wrapper, 'Might').find('button').trigger('click');
      expect(q('.talent-popup .have')?.textContent).toContain('You have');
      expect(q('.talent-popup .have')?.textContent).toContain('1,000');
      expect(q('.talent-popup .have [aria-label="3 runes"]')).not.toBeNull();
    });

    it('marks only the gold short when the runes are there', async () => {
      heroAt(9, undefined, 10, 0, 3);
      const wrapper = mountSection();
      await node(wrapper, 'Might').find('button').trigger('click');
      const learn = q('.talent-popup .learn') as HTMLButtonElement;
      expect(learn.disabled).toBe(true);
      expect(learn.querySelector('.price.gold')?.classList).toContain('short');
      expect(learn.querySelector('.price.runes')?.classList).not.toContain('short');
    });

    it('greys Learn out with only the rune marked short with no rune, whatever the gold', async () => {
      const store = heroAt(9, undefined, 100_000, 0, 0);
      const wrapper = mountSection();
      await node(wrapper, 'Might').find('button').trigger('click');
      const learn = q('.talent-popup .learn') as HTMLButtonElement;
      expect(learn.disabled).toBe(true);
      expect(learn.querySelector('.price.runes')?.classList).toContain('short');
      expect(learn.querySelector('.price.gold')?.classList).not.toContain('short');
      learn.click();
      expect(talentRank(store.character, 'might')).toBe(0);
      expect(store.character.gold).toBe(100_000);
    });

    it('says a full node is full', async () => {
      heroAt(9, { might: 3 });
      const wrapper = mountSection();
      await node(wrapper, 'Might').find('button').trigger('click');
      expect((q('.talent-popup .learn') as HTMLButtonElement).disabled).toBe(true);
      expect(q('.talent-popup .learn')?.textContent).toContain('Full');
    });

    it('has no line of small print under Learn, whatever the node’s state', async () => {
      heroAt(5, { might: 3, precision: 1 });
      const wrapper = mountSection();
      for (const name of ['Might', 'Precision', 'Brawn', 'Arcana']) {
        await node(wrapper, name).find('button').trigger('click');
        expect(q('.talent-popup .warn')).toBeNull();
        q('.modal-close')!.click();
        await wrapper.vm.$nextTick();
      }
    });
  });
});

describe('TalentSection on desktop', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    layout(false);
  });

  const q = (selector: string) => document.body.querySelector<HTMLElement>(selector);
  const mountSection = () => mount(TalentSection, { attachTo: document.body });

  function heroAt(level: number, talents?: Partial<Record<TalentId, number>>, gold = 5000, gems = 0, talentPoints = 5) {
    const store = useCharacterStore();
    store.setCharacter({ ...store.character, level, talents, gold, talentPoints });
    useAccountStore().initFromSave({ startingGemsPaid: true, gems, highestLevel: level }, level);
    return store;
  }

  it('shows the banner, the gold and an Open tree button, with no tree on the page', () => {
    heroAt(9, { might: 2 }, 250);
    const wrapper = mountSection();
    expect(wrapper.find('.section-title').text()).toContain('Talents');
    expect(wrapper.find('.talent-header .gold .count').text()).toBe('250');
    expect(wrapper.find('.open-tree').exists()).toBe(true);
    expect(wrapper.find('.cell').exists()).toBe(false);
    expect(q('.talent-tree-view')).toBeNull();
  });

  it('shows the runes beside the gold and gems', () => {
    heroAt(9, { might: 2 }, 250, 0, 3);
    expect(mountSection().find('.talent-header .talent-points').attributes('aria-label')).toBe('3 runes');
  });

  it('greys an empty purse', () => {
    heroAt(5, { might: 3 }, 0, 0);
    const wrapper = mountSection();
    expect(wrapper.find('.talent-header .gold .count').classes()).toContain('zero');
    expect(wrapper.find('.talent-header .gems .count').classes()).toContain('zero');
  });

  it('opens the tree in a modal on the button, with the gold and the plinths', async () => {
    heroAt(9, { might: 2 }, 250);
    const wrapper = mountSection();
    await wrapper.find('.open-tree').trigger('click');
    expect(q('.talent-tree-view')).not.toBeNull();
    expect(q('.talent-tree-view .cell .nm')?.textContent).toBe('Executioner');
    expect(document.body.querySelectorAll('.talent-tree-view .pl')).toHaveLength(3);
    expect(q('.talent-modal-points .gold .count')?.textContent).toBe('250');
  });

  it('is sealed under a lock before level 5, with no button', () => {
    heroAt(4);
    const wrapper = mountSection();
    expect(wrapper.find('.talent-sealed').text()).toContain('Reach level 5');
    expect(wrapper.find('.open-tree').exists()).toBe(false);
  });

  it('buys a rank from a node popup opened over the tree', async () => {
    const store = heroAt(9, undefined, 150);
    const wrapper = mountSection();
    await wrapper.find('.open-tree').trigger('click');
    const might = [...document.body.querySelectorAll<HTMLElement>('.talent-tree-view .cell')].find((cell) => cell.querySelector('.nm')?.textContent === 'Might')!;
    might.querySelector('button')!.click();
    await wrapper.vm.$nextTick();
    expect(q('.talent-popup .nm')?.textContent).toBe('Might');
    q('.talent-popup .learn')!.click();
    await wrapper.vm.$nextTick();
    expect(talentRank(store.character, 'might')).toBe(1);
    expect(store.character.gold).toBe(125);
  });

});

describe('TalentSection — the prestige ladder', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    setActivePinia(createPinia());
    layout(true);
  });

  const mountSection = () => mount(TalentSection, { attachTo: document.body });

  function heroAt(level: number) {
    const store = useCharacterStore();
    store.setCharacter({ ...store.character, level, gold: 5000, heroPending: false });
    useAccountStore().initFromSave({ startingGemsPaid: true, gems: 0, highestLevel: level }, level);
    return store;
  }

  function climber(level: number, rank: number) {
    heroAt(level);
    useAccountStore().setPrestige(rank);
  }
  const ladder = async (wrapper: ReturnType<typeof mount>) => {
    await wrapper.find('.prestige-crest').trigger('click');
  };

  it('hangs a crest on the banner, beside three plinths', () => {
    climber(44, 2);
    const wrapper = mountSection();
    expect(wrapper.findAll('.pl')).toHaveLength(3);
    expect(wrapper.find('.talent-top .prestige-crest').text()).toContain('Lv 44 / 60');
  });

  it('opens its own page from the crest, in place of the tree, with five ranks', async () => {
    climber(44, 2);
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(wrapper.find('.prestige-page').exists()).toBe(true);
    expect(wrapper.find('.talent-tree-view').exists()).toBe(false);
    expect(wrapper.findAll('.ladder-node')).toHaveLength(5);
  });

  it('gives the Prestige page a plain title and a back key', async () => {
    climber(44, 2);
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(wrapper.find('.prestige-head .prestige-title').text()).toBe('Prestige');
    expect(wrapper.find('.prestige-head .section-title').exists()).toBe(false);
    await wrapper.find('.prestige-head .prestige-back').trigger('click');
    expect(wrapper.find('.talent-tree-view').exists()).toBe(true);
  });

  it('keeps the crest in its band, with no note, on a wider screen', () => {
    layout(false);
    climber(44, 2);
    const wrapper = mountSection();
    expect(wrapper.find('.talent-band .prestige-crest').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('Permanent upgrades.');
  });

  it('goes back to the tree', async () => {
    climber(44, 2);
    const wrapper = mountSection();
    await ladder(wrapper);
    await wrapper.find('.prestige-back').trigger('click');
    expect(wrapper.find('.prestige-page').exists()).toBe(false);
    expect(wrapper.find('.talent-tree-view').exists()).toBe(true);
  });

  it('closes the page on leaving the tab', async () => {
    climber(44, 2);
    const tabs = useTabStore();
    tabs.select('talents');
    const wrapper = mountSection();
    await ladder(wrapper);
    tabs.select('skills');
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.prestige-page').exists()).toBe(false);
  });

  it('opens the ladder in a modal on a wider screen', async () => {
    layout(false);
    climber(44, 2);
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(document.body.querySelectorAll('.prestige-ladder .ladder-node')).toHaveLength(5);
  });

  it('greys the crest before level 30', () => {
    climber(22, 0);
    const wrapper = mountSection();
    expect(wrapper.find('.prestige-crest').classes()).toContain('sealed');
    expect(wrapper.find('.prestige-crest').text()).toContain('Lv 30');
  });

  it('shows the climb to the next bar, then the Prestige button at it', async () => {
    climber(44, 2);
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(wrapper.text()).toContain('Next rank');
    expect(wrapper.text()).toContain('Level 44 / 60');
    expect(wrapper.find('.prestige-go').exists()).toBe(false);

    useCharacterStore().setCharacter({ ...useCharacterStore().character, level: 60 });
    await wrapper.vm.$nextTick();
    expect(wrapper.find('.prestige-go').exists()).toBe(true);
  });

  it('at the bar but short of gold, shows the price and what is still needed, not the button', async () => {
    climber(30, 0);
    useCharacterStore().setCharacter({ ...useCharacterStore().character, gold: 750 });
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(wrapper.find('.prestige-go').exists()).toBe(false);
    expect(wrapper.find('.prestige-ladder').classes()).not.toContain('ready');
    expect(wrapper.find('.ladder-short').text()).toContain('1,000');
    expect(wrapper.find('.ladder-short').text()).toContain('250 more');
  });

  it('hides the next rank once Mythic', async () => {
    climber(58, 5);
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(wrapper.text()).not.toContain('Next rank');
  });

  it('is veiled before level 30', async () => {
    climber(22, 0);
    const wrapper = mountSection();
    await ladder(wrapper);
    expect(wrapper.find('.ladder-veil').text()).toContain('Reach level 30');
  });
});
