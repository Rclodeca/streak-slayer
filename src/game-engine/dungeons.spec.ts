import { describe, expect, it } from 'vitest';
import { bossAttackAnchorHealth, bossNumber, generateBoss } from './boss';
import { rollBossSkills } from './bossSkills';
import { dungeonDef, dungeonSkills, makeDungeonBoss } from './dungeons';
import { createRng } from './rng';

const crypt = dungeonDef('crypt');
const a = bossAttackAnchorHealth(23, 100, 22);

describe('the Drowned Crypt catalog', () => {
  it('the Crypt has six bosses, Toll, and the Doom/Wounds/Sever set', () => {
    const crypt = dungeonDef('crypt');
    expect(crypt.bosses).toHaveLength(6);
    expect(crypt.signature).toBe('toll');
    expect(crypt.set).toEqual(['doom', 'wounds', 'sever']);
    expect(crypt.relicId).toBe('drowned-bell');
    expect(crypt.skinId).toBe('arena-drowned-crypt');
    expect(crypt.bosses.map((b) => b.name)).toEqual(['Drowned Squire', 'Bell Wraith', 'The Weeping Abbot', 'Lantern Hag', 'Grave Choir', 'The Drowned King']);
  });

  it('toll never rolls on a road boss', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(rollBossSkills(40, createRng(seed)).map((s) => s.skill)).not.toContain('toll');
    }
  });
});

describe('dungeon bosses', () => {
  it('dungeon bosses carry +10% stats', () => {
    const d = makeDungeonBoss(crypt, 0, 23, 23, createRng(7), a);
    const road = generateBoss(23, createRng(7), undefined, a);
    for (const stat of ['maxHealth', 'health', 'physicalAttack', 'magicAttack', 'armor', 'magicResist'] as const) {
      expect(d[stat]).toBeCloseTo(road[stat] * 1.1);
    }
    expect(d.personality).toBe(road.personality);
  });

  it('bosses I–III fire Toll at 75% and one set skill at 25%', () => {
    for (let slot = 0; slot <= 2; slot++) {
      for (let seed = 1; seed <= 50; seed++) {
        const skills = dungeonSkills(crypt, slot, createRng(seed));
        expect(skills).toHaveLength(2);
        expect(skills[0]).toEqual({ at: 0.75, skill: 'toll' });
        expect(skills[1].at).toBe(0.25);
        expect(crypt.set).toContain(skills[1].skill);
      }
    }
  });

  it('bosses IV–VI fire Toll at 75% and two distinct set skills at 50% and 25%', () => {
    for (let slot = 3; slot <= 5; slot++) {
      for (let seed = 1; seed <= 50; seed++) {
        const skills = dungeonSkills(crypt, slot, createRng(seed));
        expect(skills.map((s) => s.at)).toEqual([0.75, 0.5, 0.25]);
        expect(skills[0].skill).toBe('toll');
        expect(crypt.set).toContain(skills[1].skill);
        expect(crypt.set).toContain(skills[2].skill);
        expect(skills[1].skill).not.toBe(skills[2].skill);
      }
    }
  });

  it('a dungeon boss is shown at its own number', () => {
    const d = makeDungeonBoss(crypt, 2, 25, 30, createRng(4), a);
    expect(d.index).toBe(25);
    expect(bossNumber(d)).toBe(30);
    expect(d.dungeon).toEqual({ id: 'crypt', slot: 2 });
    expect(d.skills?.[0]).toEqual({ at: 0.75, skill: 'toll' });
  });
});
