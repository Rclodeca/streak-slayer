// Dungeons: short side trips of six themed bosses, bought once per account
// with gems. Each has a signature skill every boss fires at 75%, a themed set
// of road skills for its other breakpoints, its own arena and a relic that is
// its signature turned in the hero's favour. See
// docs/superpowers/specs/2026-12-07-dungeons-design.md.

import type { BossSkillId, DungeonId } from './types';

export interface DungeonDef {
  id: DungeonId;
  name: string;
  // The stage marker's name ("Crypt 2/6").
  short: string;
  line: string;
  // The stage art (a path under public/sprites/, no extension) and the CSS filter over it.
  arena: string;
  tint: string;
  // In order, I to VI; `sprite` is a path under public/sprites/, no extension.
  bosses: readonly { name: string; sprite: string }[];
  signature: 'toll';
  set: readonly BossSkillId[];
  relicId: string;
  // The boss whose first kill drops a guaranteed epic (0-based: boss V).
  epicSlot: 4;
  skinId: string;
}

// Placeholders until the spec's §10 lands: the Toll name, the relic, boss
// III's art (the old `hooded` sprite) and the arena (a tinted stage/arena3).
export const DUNGEONS: readonly DungeonDef[] = [
  {
    id: 'crypt',
    name: 'The Drowned Crypt',
    short: 'Crypt',
    line: 'The bells still ring below.',
    arena: 'stage/arena3',
    tint: 'hue-rotate(175deg) saturate(.5) brightness(.6)',
    bosses: [
      { name: 'Drowned Squire', sprite: 'bosses/wraith/1' },
      { name: 'Bell Wraith', sprite: 'bosses/wraith/2' },
      { name: 'The Weeping Abbot', sprite: 'bosses/hooded' },
      { name: 'Lantern Hag', sprite: 'bosses/wraith/3' },
      { name: 'Grave Choir', sprite: 'bosses/wraith/2' },
      { name: 'The Drowned King', sprite: 'bosses/wraith/4' },
    ],
    signature: 'toll',
    set: ['doom', 'wounds', 'sever'],
    relicId: 'drowned-bell',
    epicSlot: 4,
    skinId: 'arena-drowned-crypt',
  },
];

export function dungeonDef(id: DungeonId): DungeonDef {
  const def = DUNGEONS.find((d) => d.id === id);
  if (!def) throw new Error(`Unknown dungeon: ${id}`);
  return def;
}
