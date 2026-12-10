// Dungeons: short side trips of six themed bosses, bought once per account
// with gems. Each has a signature skill every boss fires at 75%, a themed set
// of road skills for its other breakpoints, its own arena and a relic that is
// its signature turned in the hero's favour. See
// docs/superpowers/specs/2026-12-07-dungeons-design.md.

import { spendGems } from './account';
import type { Account } from './account';
import { bossAttackAnchorHealth, bossNumber, generateBoss, rescaleBoss, withBossNumber } from './boss';
import { spendPassedBreakpoints } from './bossSkills';
import { applyDeathSetback, resolveBossDefeatIfDead } from './combat';
import { bossGold, DUNGEON_GEMS } from './constants/economy';
import { ITEM_CATALOG } from './constants/itemCatalog';
import { TUNING } from './constants/tuning';
import { characterGold } from './gold';
import { hasItemEffect, recordRelicEarned } from './items';
import type { ItemDef } from './items';
import { pickRandom } from './rng';
import type { Rng } from './rng';
import { clearSignatures } from './signatures';
import type { SignatureId } from './signatures';
import type { Boss, BossSkillId, BossSkillSlot, Breakpoint, Character, DungeonId } from './types';

const D = TUNING.DUNGEONS;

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
  signature: SignatureId;
  // Per boss, I to VI: the set skills' breakpoints after the signature's 75%, each drawn from `set` without repeats.
  layout: readonly (readonly Breakpoint[])[];
  set: readonly BossSkillId[];
  relicId: string;
  // The boss whose first kill drops a guaranteed epic (0-based: boss V).
  epicSlot: 4;
  skinId: string;
}

// Placeholders until the art and names land (dungeons spec §10, Venom Hollow spec §6): the relics and
// the arenas (a tinted stage/arena3). The bosses use their family's 1-6 sprites, no repeats, in boss order.
export const DUNGEONS: readonly DungeonDef[] = [
  {
    id: 'crypt',
    name: 'The Drowned Crypt',
    short: 'Crypt',
    line: 'The bells still ring below.',
    arena: 'stage/arena3',
    tint: 'hue-rotate(175deg) saturate(.5) brightness(.6)',
    bosses: [
      { name: 'Hollow Reaper', sprite: 'bosses/crypt/1' },
      { name: 'Bell Wraith', sprite: 'bosses/crypt/2' },
      { name: 'Sunken Warden', sprite: 'bosses/crypt/3' },
      { name: 'Tide Reaper', sprite: 'bosses/crypt/4' },
      { name: 'Ghostfire Regent', sprite: 'bosses/crypt/5' },
      { name: 'The Drowned King', sprite: 'bosses/crypt/6' },
    ],
    signature: 'toll',
    set: ['doom', 'wounds', 'sever'],
    layout: [[0.25], [0.25], [0.25], [0.5, 0.25], [0.5, 0.25], [0.5, 0.25]],
    relicId: 'drowned-bell',
    epicSlot: 4,
    skinId: 'arena-drowned-crypt',
  },
  {
    id: 'hollow',
    name: 'The Venom Hollow',
    short: 'Hollow',
    line: 'Something waits in the silk.',
    arena: 'stage/arena3',
    tint: 'hue-rotate(70deg) saturate(.6) brightness(.55)',
    bosses: [
      { name: 'Thornback', sprite: 'bosses/spider/1' },
      { name: 'Hollow Lurker', sprite: 'bosses/spider/2' },
      { name: 'Ash Stalker', sprite: 'bosses/spider/3' },
      { name: 'Banded Hunter', sprite: 'bosses/spider/4' },
      { name: 'Fangmother', sprite: 'bosses/spider/5' },
      { name: 'The Red Widow', sprite: 'bosses/spider/6' },
    ],
    signature: 'venom',
    set: ['blind', 'sunder', 'wounds'],
    layout: [[0.25], [0.25], [0.25], [0.25], [0.25], [0.25]],
    relicId: 'widows-fang',
    epicSlot: 4,
    skinId: 'arena-venom-hollow',
  },
];

/** Every dungeon's relic: never in the weekly stock (see availableRelics, which reads ItemDef.dungeon). */
export const DUNGEON_RELIC_IDS: readonly string[] = DUNGEONS.map((d) => d.relicId);

export function dungeonDef(id: DungeonId): DungeonDef {
  const def = DUNGEONS.find((d) => d.id === id);
  if (!def) throw new Error(`Unknown dungeon: ${id}`);
  return def;
}

/** A dungeon boss's own name from its dungeon's catalog; undefined for a road boss. */
export function dungeonBossName(boss: Pick<Boss, 'dungeon'>): string | undefined {
  return boss.dungeon && dungeonDef(boss.dungeon.id).bosses[boss.dungeon.slot].name;
}

/**
 * A dungeon boss's skills, fixed by the dungeon whatever the boss number: its
 * signature at 75%, then the set skills its layout gives that boss (the Crypt:
 * one at 25% for bosses I–III, two different ones at 50% and 25% for IV–VI).
 * Never the road's rolls.
 */
export function dungeonSkills(def: DungeonDef, slot: number, rng: Rng): BossSkillSlot[] {
  const skills: BossSkillSlot[] = [{ at: D.SIGNATURE_AT, skill: def.signature }];
  for (const at of def.layout[slot]) {
    const left = def.set.filter((skill) => !skills.some((s) => s.skill === skill));
    skills.push({ at, skill: pickRandom(left, rng) });
  }
  return skills;
}

/**
 * Boss `slot` of a dungeon: made at power `power` like a road boss, then every
 * stat x1.1, the dungeon's skills in place of the road's, and shown as `shown`.
 */
export function makeDungeonBoss(def: DungeonDef, slot: number, power: number, shown: number, rng: Rng, anchorHealth: number, difficultyModifier?: number): Boss {
  const base = generateBoss(power, rng, difficultyModifier, anchorHealth);
  const f = D.STAT_FACTOR;
  const boss: Boss = {
    ...base,
    maxHealth: base.maxHealth * f,
    health: base.health * f,
    physicalAttack: base.physicalAttack * f,
    magicAttack: base.magicAttack * f,
    armor: base.armor * f,
    magicResist: base.magicResist * f,
    skills: dungeonSkills(def, slot, rng),
    dungeon: { id: def.id, slot },
  };
  return withBossNumber(boss, shown);
}

type Progress = NonNullable<NonNullable<Account['dungeons']>[DungeonId]>;

function progressOf(account: Account, id: DungeonId): Progress {
  return account.dungeons?.[id] ?? {};
}

function withProgress(account: Account, id: DungeonId, progress: Progress): Account {
  return { ...account, dungeons: { ...account.dungeons, [id]: progress } };
}

/** Whether the account has bought this dungeon (once, for good). */
export function dungeonBought(account: Account, id: DungeonId): boolean {
  return progressOf(account, id).bought === true;
}

/** The dungeons the account has cleared, newest first; a clear with no day kept goes last. */
export function clearedDungeons(account: Account): DungeonDef[] {
  return DUNGEONS.filter((def) => progressOf(account, def.id).cleared).sort((a, b) => (progressOf(account, b.id).clearedDayKey ?? '').localeCompare(progressOf(account, a.id).clearedDayKey ?? ''));
}

/** The dungeon keys the account holds. */
export function dungeonKeys(account: Account): number {
  return account.keys ?? 0;
}

/** The account holding `keys` more dungeon keys. */
export function addDungeonKeys(account: Account, keys: number): Account {
  return { ...account, keys: dungeonKeys(account) + keys };
}

/** The base health a boss at `power` sizes its attack against, for this hero (see bossAttackAnchorHealth). */
function anchorFor(character: Character, power: number): number {
  return bossAttackAnchorHealth(power, character.starterStats.health, character.level);
}

/**
 * The gold a dungeon boss pays in place of a road kill's: 2x bossGold the
 * first time its slot is beaten on the account, 1x after (so leaving or dying
 * partway can't farm it). A road boss pays plain bossGold.
 */
export function dungeonGold(account: Account, boss: Boss): number {
  const base = bossGold(boss.index);
  if (!boss.dungeon) return base;
  const beaten = progressOf(account, boss.dungeon.id).beaten ?? [];
  return beaten.includes(boss.dungeon.slot) ? base : base * D.FIRST_GOLD_FACTOR;
}

/**
 * Goes into a dungeon: opens it first when it isn't bought, with a held key or
 * else DUNGEON_GEMS, then parks the road boss (its HP % and used skills kept)
 * and brings boss I at the road's counter. Null when a run is already on or,
 * with no key, the gems are short.
 */
export function enterDungeon(character: Character, boss: Boss, account: Account, id: DungeonId, rng: Rng): { character: Character; boss: Boss; account: Account } | null {
  if (character.dungeonRun) return null;
  let paid = account;
  if (!dungeonBought(account, id)) {
    const spent = dungeonKeys(account) > 0 ? addDungeonKeys(account, -1) : spendGems(account, DUNGEON_GEMS);
    if (!spent) return null;
    paid = withProgress(spent, id, { ...progressOf(spent, id), bought: true });
  }
  const first = makeDungeonBoss(dungeonDef(id), 0, boss.index, bossNumber(boss), rng, anchorFor(character, boss.index), boss.difficultyModifier);
  const beatenBefore = [...(progressOf(paid, id).beaten ?? [])];
  return { character: { ...character, dungeonRun: { id, slot: 0, start: boss.index, waiting: boss, beatenBefore } }, boss: first, account: paid };
}

/** The run's waiting road boss, back at the counter the dungeon kills moved it to, keeping its HP %. */
function returnedBoss(character: Character, run: NonNullable<Character['dungeonRun']>): Boss {
  const power = run.start + run.slot;
  return rescaleBoss(run.waiting, power, bossNumber(run.waiting) + run.slot, anchorFor(character, power));
}

/** The hero out of the dungeon, with signature state dropped once nothing sources it any more. */
function outOfRun(character: Character, boss: Boss): Character {
  const out = { ...character };
  delete out.dungeonRun;
  return clearSignatures(out, boss);
}

/**
 * A dungeon kill: a normal kill (EXP, drops, heals; see resolveBossDefeatIfDead)
 * paying dungeonGold in place of bossGold. The slot is recorded as beaten; boss
 * V's first kill adds an epic the hero doesn't hold; boss VI clears the
 * dungeon, adds its relic unless held, and on the first clear its arena skin.
 * The next boss is the next dungeon boss, or after VI the waiting road boss.
 * `bonusItems` join ownedItemIds like drops; the skin joins ownedSkinIds.
 */
export function resolveDungeonKill(
  character: Character,
  boss: Boss,
  account: Account,
  rng: Rng,
  dayKey: string,
): ReturnType<typeof resolveBossDefeatIfDead> & { account: Account; cleared: boolean; bonusItems: ItemDef[]; skinId?: string } {
  const result = resolveBossDefeatIfDead(character, boss, rng, dayKey);
  const run = character.dungeonRun;
  if (!result.defeated || !run || !boss.dungeon) return { ...result, account, cleared: false, bonusItems: [] };

  const def = dungeonDef(run.id);
  const slot = boss.dungeon.slot;
  const cleared = slot === D.BOSSES - 1;
  const progress = progressOf(account, run.id);
  const beaten = progress.beaten ?? [];
  const goldReward = dungeonGold(account, boss);
  // The last boss drops no road items: its relic is the whole prize.
  const itemsDropped = cleared ? [] : result.itemsDropped;
  const ownedItemIds = cleared ? result.character.ownedItemIds.filter((id) => !result.itemsDropped.some((item) => item.id === id)) : result.character.ownedItemIds;
  let hero: Character = { ...result.character, ownedItemIds, gold: characterGold(result.character) - bossGold(boss.index) + goldReward };

  const bonusItems: ItemDef[] = [];
  if (slot === def.epicSlot && !beaten.includes(slot)) {
    const epics = ITEM_CATALOG.filter((item) => item.rarity === 'epic' && !hero.ownedItemIds.includes(item.id));
    if (epics.length > 0) bonusItems.push(pickRandom(epics, rng));
  }
  const relic = ITEM_CATALOG.find((item) => item.id === def.relicId);
  if (cleared && relic && !hero.ownedItemIds.includes(relic.id)) bonusItems.push(relic);
  hero = { ...hero, ownedItemIds: [...hero.ownedItemIds, ...bonusItems.map((item) => item.id)] };
  if (bonusItems.includes(relic!)) hero = recordRelicEarned(hero, def.relicId);

  let paid = withProgress(account, run.id, { ...progress, beaten: beaten.includes(slot) ? beaten : [...beaten, slot], ...(cleared && { cleared: true as const, clearedDayKey: progress.clearedDayKey ?? dayKey }) });
  const skinId = cleared && !progress.cleared && !(paid.ownedSkinIds ?? []).includes(def.skinId) ? def.skinId : undefined;
  if (skinId) paid = { ...paid, ownedSkinIds: [...(paid.ownedSkinIds ?? []), skinId] };

  let next: Boss;
  if (cleared) {
    next = returnedBoss(hero, { ...run, slot: D.BOSSES });
    hero = outOfRun(hero, next);
  } else {
    const generated = makeDungeonBoss(def, slot + 1, boss.index + 1, bossNumber(boss) + 1, rng, anchorFor(hero, boss.index + 1), boss.difficultyModifier);
    // Echoing Scythe's carry, as on the road (see resolveBossDefeatIfDead).
    const carried = hasItemEffect(hero, 'echoing-blade') ? Math.min(boss.overkill ?? 0, generated.health - 1) : 0;
    next = carried > 0 ? spendPassedBreakpoints({ ...generated, health: generated.health - carried }) : generated;
    hero = clearSignatures({ ...hero, dungeonRun: { ...run, slot: slot + 1 } }, next);
  }
  return { ...result, character: hero, boss: next, itemsDropped, goldReward, account: paid, cleared, bonusItems, ...(skinId && { skinId }) };
}

/** Leaves the dungeon partway: the waiting road boss comes back at the counter, and the dungeon starts over at boss I next time. */
export function leaveDungeon(character: Character): { character: Character; boss: Boss } {
  const run = character.dungeonRun;
  if (!run) throw new Error('Not in a dungeon');
  const boss = returnedBoss(character, run);
  return { character: outOfRun(character, boss), boss };
}

/**
 * Rise again in a dungeon: the normal setback (applyDeathSetback: a level,
 * a tenth of the gold, an item), then the run ends and the waiting road boss
 * comes back as it was, at the counter. No new boss and no power setback.
 */
export function resolveDungeonDeath(character: Character, rng: Rng): { character: Character; boss: Boss; lostItem?: ItemDef } {
  const run = character.dungeonRun;
  if (!run) throw new Error('Not in a dungeon');
  const { character: risen, lostItem } = applyDeathSetback(character, rng);
  const boss = returnedBoss(risen, run);
  return { character: outOfRun(risen, boss), boss, ...(lostItem && { lostItem }) };
}
