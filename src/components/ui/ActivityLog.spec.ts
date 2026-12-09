// @vitest-environment jsdom

import { enableAutoUnmount, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useActivityLogStore } from '../../store/activityLogStore';
import ActivityLog from './ActivityLog.vue';

enableAutoUnmount(afterEach);

describe('ActivityLog — boss defeated', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  it('shows the gold after the EXP', () => {
    useActivityLogStore().addEntry({ kind: 'boss-defeated', bossIndex: 3, amount: 104, gold: 70 });
    const text = mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim();
    expect(text).toBe('Boss #3 defeated! +104 EXP +70 gold');
  });

  it('shop entries show the item and the gold', () => {
    useActivityLogStore().addEntry({ kind: 'shop-bought', name: 'Steel Sword', gold: 50 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Bought Steel Sword −50 gold');
  });

  it('service entries show what they cost, and older ones show no gold', () => {
    const log = useActivityLogStore();
    log.addEntry({ kind: 'item-doubled', itemName: 'Steel Sword', gold: 1400 });
    log.addEntry({ kind: 'item-doubled', itemName: 'Old Sword' });
    const lines = mount(ActivityLog)
      .findAll('li')
      .map((li) => li.text().replace(/\s+/g, ' ').trim());
    expect(lines).toContain('"Steel Sword" now has double stats! −1.4K gold');
    expect(lines).toContain('"Old Sword" now has double stats!');
  });

  it('a restock shows its fee', () => {
    useActivityLogStore().addEntry({ kind: 'shop-restocked', gold: 25 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Restocked −25 gold');
  });

  it('shows gems a level milestone paid', () => {
    useActivityLogStore().addEntry({ kind: 'gems', amount: 2, reason: 'level' });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('+2 gems');
  });

  it('shows a Vault buy, and the gold a pouch paid', () => {
    useActivityLogStore().addEntry({ kind: 'vault-bought', name: 'Chaos Blade', gems: 5 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Bought Chaos Blade −5 gems');
    setActivePinia(createPinia());
    useActivityLogStore().addEntry({ kind: 'vault-bought', name: 'Gold Pouch', gems: 5, gold: 420 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Bought Gold Pouch −5 gems +420 gold');
  });

  it('shows a streak freeze bought', () => {
    useActivityLogStore().addEntry({ kind: 'freeze-bought', habitName: 'Read', fromDayKey: '2026-11-20', count: 3, period: 'daily', gems: 6 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Froze "Read" 3 days from Nov 20 −6 gems');
    setActivePinia(createPinia());
    useActivityLogStore().addEntry({ kind: 'freeze-bought', habitName: 'Hike', fromDayKey: '2026-11-16', count: 1, period: 'weekly', gems: 2 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Froze "Hike" 1 week from Nov 16 −2 gems');
  });

  it('shows a gem revive', () => {
    useActivityLogStore().addEntry({ kind: 'revived', gems: 10 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Revived −10 gems');
  });

  it('shows a fall and what it took', () => {
    useActivityLogStore().addEntry({ kind: 'fell', levels: 3, gold: 100, itemName: 'Ember Blade' });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Fell. −3 levels, −100 gold, Ember Blade lost.');
  });

  it('shows a fall that took only levels', () => {
    useActivityLogStore().addEntry({ kind: 'fell', levels: 1, gold: 0 });
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Fell. −1 level.');
  });

  it('shows a prestige', () => {
    useActivityLogStore().addEntry({ kind: 'prestiged', rank: 2, gems: 50 });
    expect(mount(ActivityLog).findAll('li')).toHaveLength(1);
    expect(mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim()).toBe('Prestige II. +50 gems.');
  });
});

describe('ActivityLog — boss skills', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  const lineFor = (entry: Parameters<ReturnType<typeof useActivityLogStore>['addEntry']>[0]) => {
    useActivityLogStore().addEntry(entry);
    return mount(ActivityLog).find('li').text().replace(/\s+/g, ' ').trim();
  };

  it.each([
    [{ kind: 'boss-skill', skill: 'rend', outcome: 'landed', amount: 200.4 }, 'Rend — took 200 damage'],
    [{ kind: 'boss-skill', skill: 'ravage', outcome: 'landed', amount: 400 }, 'Ravage — took 400 damage'],
    [{ kind: 'boss-skill', skill: 'mend', outcome: 'landed', amount: 1000 }, 'The boss mends +1K'],
    [{ kind: 'boss-skill', skill: 'bloodlust', outcome: 'landed' }, 'Bloodlust · 2 days Boss heals 3% per hit'],
    [{ kind: 'boss-skill', skill: 'reflect', outcome: 'landed' }, 'Reflect · 2 days Reflects 5% of your damage'],
    [{ kind: 'boss-skill', skill: 'blind', outcome: 'landed' }, 'Blinded · 2 days No crits'],
    [{ kind: 'boss-skill', skill: 'sever', outcome: 'landed' }, 'Severed · 2 days No lifesteal'],
    [{ kind: 'boss-skill', skill: 'sunder', outcome: 'landed' }, 'Sundered · 2 days Armor and magic resist halved'],
    [{ kind: 'boss-skill', skill: 'doom', outcome: 'landed', pct: 50 }, 'Doom · 3 days Half your HP'],
    [{ kind: 'boss-skill', skill: 'doom', outcome: 'landed', pct: 25 }, 'Doom · 3 days A quarter of your HP'],
    [{ kind: 'boss-skill', skill: 'toll', outcome: 'landed' }, "Toll One skill a day hits twice, but miss it and you'll get hit twice"],
    [{ kind: 'boss-skill', skill: 'undying', outcome: 'landed' }, 'Undying · today Can\'t fall below 10%'],
    [{ kind: 'boss-skill', skill: 'empower', outcome: 'landed', stat: 'armor' }, 'Empower Armor doubled'],
    [{ kind: 'boss-skill', skill: 'empower', outcome: 'landed', stat: 'magicAttack' }, 'Empower Magic attack doubled'],
    [{ kind: 'boss-skill', skill: 'ascend', outcome: 'landed' }, 'Ascend All stats doubled'],
    [{ kind: 'boss-skill', skill: 'wounds', outcome: 'resisted' }, 'Wounds resisted'],
    [{ kind: 'boss-skill', skill: 'mend', outcome: 'resisted' }, 'Mend resisted'],
    [{ kind: 'boss-skill', skill: 'blind', outcome: 'resisted' }, 'Blind resisted'],
    [{ kind: 'boss-skill', skill: 'doom', outcome: 'failed' }, 'A boss skill fails'],
    [{ kind: 'boss-skill', skill: 'venom', outcome: 'landed' }, 'Venom Hits poison you. A perfect day cures it.'],
    [{ kind: 'doom-landed', amount: 512.6 }, 'Doom — took 513 damage'],
    [{ kind: 'poison-tick', who: 'hero', amount: 120 }, 'Poison — took 120 damage'],
    [{ kind: 'poison-tick', who: 'boss', amount: 1200 }, 'Poison — the boss took 1.2K damage'],
    [{ kind: 'rank-up', habitName: 'Run', rank: 5 }, '"Run" · Rank V'],
    [{ kind: 'skill-damage', habitName: 'Run', amount: 500, crit: true, lifesteal: 80, reflected: 120, milestoneExp: 42 }, 'Used "Run" — dealt 500 damage Crit+80 HP−120 HP+42 EXP'],
    [{ kind: 'skill-damage', habitName: 'Run', amount: 500 }, 'Used "Run" — dealt 500 damage'],
    [{ kind: 'hit', habitName: 'Run', amount: 412, attackType: 'magic', crit: true, lifesteal: 95 }, 'Missed "Run" — took 412 damage CritBoss +95 HP'],
    [{ kind: 'skill-damage', habitName: 'Run', amount: 500, notes: ['blind', 'sever', 'undying', 'toll'] }, 'Used "Run" — dealt 500 damage Blind: no critSever: no lifestealUndying: heldToll ×2'],
    [{ kind: 'heal', habitName: 'Mend', amount: 90, notes: ['wounds'] }, 'Healed +90 HP using "Mend" Wounds: healing cut'],
    [{ kind: 'hit', habitName: 'Run', amount: 412, attackType: 'physical', notes: ['sunder', 'venom'] }, 'Missed "Run" — took 412 damage Sunder: resist halvedPoisoned'],
    [{ kind: 'quest-failed', description: 'Clean garage', amount: 300, attackType: 'magic', notes: ['venom'] }, 'Missed quest "Clean garage" — took 300 damage Poisoned'],
  ] as const)('renders %o as "%s"', (entry, text) => {
    expect(lineFor(entry)).toBe(text);
  });
});
