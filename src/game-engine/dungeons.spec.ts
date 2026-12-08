import { describe, expect, it } from 'vitest';
import { rollBossSkills } from './bossSkills';
import { dungeonDef } from './dungeons';
import { createRng } from './rng';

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
