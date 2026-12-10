import { describe, expect, it } from 'vitest';
import { createAccount } from './account';
import type { Account } from './account';
import { bossAttackAnchorHealth, bossNumber, generateBoss, withBossNumber } from './boss';
import { rollBossSkills } from './bossSkills';
import { createCharacter } from './character';
import { bossGold } from './constants/economy';
import { ITEM_CATALOG } from './constants/itemCatalog';
import { DUNGEON_RELIC_IDS, addDungeonKeys, clearedDungeons, dungeonBossName, dungeonBought, dungeonDef, dungeonGold, dungeonKeys, dungeonSkills, enterDungeon, leaveDungeon, makeDungeonBoss, resolveDungeonDeath, resolveDungeonKill } from './dungeons';
import { availableRelics } from './items';
import { createRng } from './rng';
import type { Boss, Character, DungeonId } from './types';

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
    expect(crypt.bosses.map((b) => b.name)).toEqual(['Hollow Reaper', 'Bell Wraith', 'Sunken Warden', 'Tide Reaper', 'Ghostfire Regent', 'The Drowned King']);
  });

  it('toll never rolls on a road boss', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(rollBossSkills(40, createRng(seed)).map((s) => s.skill)).not.toContain('toll');
    }
  });
});

describe('the Venom Hollow catalog', () => {
  const hollow = dungeonDef('hollow');

  it('is the spider sprites in order, Venom, the Heart and its skin', () => {
    expect(hollow.bosses.map((b) => b.sprite)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `bosses/spider/${n}`));
    expect(hollow.bosses.map((b) => b.name)).toEqual(['Thornback', 'Hollow Lurker', 'Ash Stalker', 'Banded Hunter', 'Fangmother', 'The Red Widow']);
    expect(hollow).toMatchObject({ name: 'The Venom Hollow', short: 'Hollow', signature: 'venom', relicId: 'widows-fang', skinId: 'arena-venom-hollow', set: ['blind', 'sunder', 'wounds'] });
  });

  it('every Hollow boss has Venom at 75% and one of Blind, Sunder, Wounds at 25%', () => {
    for (let slot = 0; slot < 6; slot++) {
      for (let seed = 1; seed <= 50; seed++) {
        const skills = dungeonSkills(hollow, slot, createRng(seed));
        expect(skills).toHaveLength(2);
        expect(skills[0]).toEqual({ at: 0.75, skill: 'venom' });
        expect(skills[1].at).toBe(0.25);
        expect(['blind', 'sunder', 'wounds']).toContain(skills[1].skill);
      }
    }
  });

  it('venom never rolls on a road boss', () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(rollBossSkills(40, createRng(seed)).map((s) => s.skill)).not.toContain('venom');
    }
  });

  it('the Heart is a dungeon relic, never in the weekly stock', () => {
    expect(DUNGEON_RELIC_IDS).toContain('widows-fang');
    expect(availableRelics(createCharacter(createRng(2))).map((i) => i.id)).not.toContain('widows-fang');
  });

  it('an old account with no hollow record reads as not bought', () => {
    expect(dungeonBought({ ...createAccount(), dungeons: { crypt: { bought: true } } }, 'hollow')).toBe(false);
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

  it("a dungeon's skills follow its layout", () => {
    const flat = { ...crypt, layout: Array.from({ length: 6 }, () => [0.25] as const) };
    for (let slot = 0; slot < 6; slot++) {
      const skills = dungeonSkills(flat, slot, createRng(slot + 1));
      expect(skills.map((s) => s.at)).toEqual([0.75, 0.25]);
      expect(skills[0].skill).toBe('toll');
      expect(flat.set).toContain(skills[1].skill);
    }
  });

  it('a dungeon boss is shown at its own number', () => {
    const d = makeDungeonBoss(crypt, 2, 25, 30, createRng(4), a);
    expect(d.index).toBe(25);
    expect(bossNumber(d)).toBe(30);
    expect(d.dungeon).toEqual({ id: 'crypt', slot: 2 });
    expect(d.skills?.[0]).toEqual({ at: 0.75, skill: 'toll' });
  });

  it('a dungeon boss goes by its catalog name, a road boss by its kind', () => {
    expect(dungeonBossName(makeDungeonBoss(crypt, 2, 25, 30, createRng(4), a))).toBe('Sunken Warden');
    expect(dungeonBossName(generateBoss(25, createRng(4)))).toBeUndefined();
  });
});

const DAY = '2026-12-07';
const epicIds = ITEM_CATALOG.filter((i) => i.rarity === 'epic').map((i) => i.id);

interface State { character: Character; boss: Boss; account: Account }

/** A level-22 hero on road boss 23 (shown as 25), 60% HP left, with 1,000 gold. */
function start(gems = 250): State {
  const character: Character = { ...createCharacter(createRng(2)), level: 22, gold: 1000 };
  const road = withBossNumber({ ...generateBoss(23, createRng(5), 1, a), art: 0 }, 25);
  return { character, boss: { ...road, health: road.maxHealth * 0.6 }, account: { ...createAccount(), gems } };
}

function enter(s: State, id: DungeonId = 'crypt'): State {
  const r = enterDungeon(s.character, s.boss, s.account, id, createRng(9));
  if (!r) throw new Error('could not enter');
  return r;
}

/** Kills the stage boss through resolveDungeonKill. */
function kill(s: State, seed = 11) {
  return resolveDungeonKill(s.character, { ...s.boss, health: 0 }, s.account, createRng(seed), DAY);
}

/** Enters and kills through slot `upTo` (inclusive), returning the state after the last kill. */
function killThrough(s: State, upTo: number, id: DungeonId = 'crypt') {
  let state = enter(s, id);
  let last!: ReturnType<typeof kill>;
  for (let slot = 0; slot <= upTo; slot++) {
    last = kill(state, 11 + slot);
    state = { character: last.character, boss: last.boss, account: last.account };
  }
  return { state, last };
}

describe('the run lifecycle', () => {
  it('entering buys once and parks the road boss', () => {
    const s = start(250);
    const inside = enter(s);
    expect(inside.account.gems).toBe(50);
    expect(inside.account.dungeons?.crypt?.bought).toBe(true);
    expect(inside.character.dungeonRun).toEqual({ id: 'crypt', slot: 0, start: 23, waiting: s.boss, beatenBefore: [] });
    expect(inside.boss.dungeon).toEqual({ id: 'crypt', slot: 0 });
    expect(inside.boss.index).toBe(23);
    expect(bossNumber(inside.boss)).toBe(25);

    const left = leaveDungeon(inside.character);
    const again = enter({ character: left.character, boss: left.boss, account: inside.account });
    expect(again.account.gems).toBe(50);
    expect(enterDungeon(inside.character, inside.boss, inside.account, 'crypt', createRng(1))).toBeNull();
    expect(enterDungeon(s.character, s.boss, { ...s.account, gems: 150 }, 'crypt', createRng(1))).toBeNull();
  });

  it('a held key opens a dungeon in place of gems, and only an unbought one', () => {
    const s = start(250);
    expect(dungeonKeys(s.account)).toBe(0);
    const keyed = { ...s, account: addDungeonKeys(s.account, 1) };
    expect(dungeonKeys(keyed.account)).toBe(1);
    const inside = enter(keyed);
    expect(dungeonKeys(inside.account)).toBe(0);
    expect(inside.account.gems).toBe(250);
    expect(inside.account.dungeons?.crypt?.bought).toBe(true);

    // Bought already: a key held is kept.
    const left = leaveDungeon(inside.character);
    const again = enter({ character: left.character, boss: left.boss, account: addDungeonKeys(inside.account, 1) });
    expect(dungeonKeys(again.account)).toBe(1);

    // A key opens it with no gems at all.
    const broke = { ...start(0), account: addDungeonKeys(start(0).account, 1) };
    expect(enter(broke).account.dungeons?.crypt?.bought).toBe(true);
  });

  it('first-time gold is paid once per slot across runs', () => {
    let s = enter(start());
    const first = kill(s);
    expect(first.goldReward).toBe(2 * bossGold(23));
    expect(first.character.gold).toBe(s.character.gold! + first.goldReward);
    s = { character: first.character, boss: first.boss, account: first.account };
    const second = kill(s);
    expect(second.goldReward).toBe(2 * bossGold(24));
    expect(second.account.dungeons?.crypt?.beaten).toEqual([0, 1]);

    const left = leaveDungeon(second.character);
    const back = enter({ character: left.character, boss: left.boss, account: second.account });
    const replay = kill(back);
    expect(replay.goldReward).toBe(bossGold(back.boss.index));
    expect(dungeonGold(replay.account, back.boss)).toBe(bossGold(back.boss.index));
  });

  it('boss V drops an epic only the first time', () => {
    const { state, last } = killThrough(start(), 4);
    expect(last.bonusItems).toHaveLength(1);
    expect(last.bonusItems[0].rarity).toBe('epic');
    expect(state.character.ownedItemIds).toContain(last.bonusItems[0].id);

    const left = leaveDungeon(state.character);
    const again = killThrough({ character: left.character, boss: left.boss, account: state.account }, 4);
    expect(again.last.bonusItems).toEqual([]);
  });

  it('the epic is never one the hero holds', () => {
    const s = start();
    const held = epicIds.slice(0, 8);
    const { last } = killThrough({ ...s, character: { ...s.character, ownedItemIds: held, equippedItemIds: held } }, 4);
    expect(held).not.toContain(last.bonusItems[0].id);
  });

  it('the last kill clears, pays the skin once and the relic only if not held', () => {
    const s = start();
    const { state, last } = killThrough(s, 5);
    expect(last.cleared).toBe(true);
    expect(last.skinId).toBe('arena-drowned-crypt');
    expect(state.account.ownedSkinIds).toContain('arena-drowned-crypt');
    expect(last.bonusItems.map((i) => i.id)).toContain('drowned-bell');
    expect(state.account.dungeons?.crypt?.cleared).toBe(true);
    expect(state.character.dungeonRun).toBeUndefined();
    expect(state.character.ownedItemIds).toContain('drowned-bell');
    expect(state.character.earnedRelicIds).toContain('drowned-bell');
    expect(state.boss.dungeon).toBeUndefined();
    expect(state.boss.index).toBe(23 + 6);
    expect(bossNumber(state.boss)).toBe(25 + 6);
    expect(state.boss.health / state.boss.maxHealth).toBeCloseTo(0.6);

    const held = killThrough(state, 5);
    expect(held.last.bonusItems.map((i) => i.id)).not.toContain('drowned-bell');
    expect(held.last.skinId).toBeUndefined();

    const lost = { ...held.state, character: { ...held.state.character, ownedItemIds: held.state.character.ownedItemIds.filter((id) => id !== 'drowned-bell'), equippedItemIds: [] } };
    expect(killThrough(lost, 5).last.bonusItems.map((i) => i.id)).toContain('drowned-bell');
  });

  it('the first clear records its day, and clearing again keeps it', () => {
    const { state } = killThrough(start(), 5);
    expect(state.account.dungeons?.crypt?.clearedDayKey).toBe(DAY);
    const earlier = { ...state, account: { ...state.account, dungeons: { crypt: { ...state.account.dungeons!.crypt!, clearedDayKey: '2026-11-01' } } } };
    expect(killThrough(earlier, 5).state.account.dungeons?.crypt?.clearedDayKey).toBe('2026-11-01');
  });

  it('the last kill drops no road items: the relic is all it gives', () => {
    for (let seed = 0; seed < 40; seed++) {
      let state = enter(start());
      for (let slot = 0; slot < 5; slot++) {
        const r = kill(state, 11 + slot);
        state = { character: r.character, boss: r.boss, account: r.account };
      }
      const last = kill(state, seed);
      expect(last.itemsDropped).toEqual([]);
      expect(last.character.ownedItemIds).toEqual([...state.character.ownedItemIds, 'drowned-bell']);
    }
  });

  it('clearing the Hollow drops the Heart and its skin', () => {
    const { state, last } = killThrough(start(), 5, 'hollow');
    expect(last.cleared).toBe(true);
    expect(last.skinId).toBe('arena-venom-hollow');
    expect(state.account.ownedSkinIds).toContain('arena-venom-hollow');
    expect(last.bonusItems.map((i) => i.id)).toContain('widows-fang');
    expect(state.account.dungeons?.hollow?.cleared).toBe(true);
    expect(state.character.poison).toBeUndefined();
    expect(state.boss.fangPoison).toBeUndefined();
  });

  it('a kill before the last moves to the next dungeon boss', () => {
    const s = enter(start());
    const r = kill(s);
    expect(r.cleared).toBe(false);
    expect(r.boss.dungeon).toEqual({ id: 'crypt', slot: 1 });
    expect(r.boss.index).toBe(24);
    expect(bossNumber(r.boss)).toBe(26);
    expect(r.character.dungeonRun?.slot).toBe(1);
  });

  it('leaving returns the waiting boss at the counter', () => {
    const { state } = killThrough(start(), 1);
    const left = leaveDungeon(state.character);
    expect(left.character.dungeonRun).toBeUndefined();
    expect(left.boss.dungeon).toBeUndefined();
    expect(left.boss.index).toBe(25);
    expect(bossNumber(left.boss)).toBe(27);
    expect(left.boss.health / left.boss.maxHealth).toBeCloseTo(0.6);
  });

  it('a dungeon death takes the setback and returns the waiting boss as it was', () => {
    const { state } = killThrough(start(), 1);
    const worn = 'soul-lantern';
    const fallen: Character = { ...state.character, ownedItemIds: [...state.character.ownedItemIds, worn], equippedItemIds: [worn], currentHealth: 0, fallItemId: worn };
    const r = resolveDungeonDeath(fallen, createRng(3));
    expect(r.character.level).toBe(fallen.level - 1);
    expect(r.character.gold).toBe(fallen.gold! - Math.floor(fallen.gold! / 10));
    expect(r.character.equippedItemIds).not.toContain(worn);
    expect(r.lostItem?.id).toBe(worn);
    expect(r.character.dungeonRun).toBeUndefined();
    expect(r.boss.dungeon).toBeUndefined();
    expect(r.boss.index).toBe(25);
    expect(bossNumber(r.boss)).toBe(27);
    expect(r.boss.health / r.boss.maxHealth).toBeCloseTo(0.6);
    expect(r.character.currentHealth).toBeGreaterThan(0);
  });
});

describe('clearedDungeons', () => {
  it('is the dungeons cleared, newest first', () => {
    const account: Account = { ...createAccount(), dungeons: { crypt: { cleared: true, clearedDayKey: '2026-12-01' }, hollow: { cleared: true, clearedDayKey: '2026-12-08' } } };
    expect(clearedDungeons(account).map((d) => d.id)).toEqual(['hollow', 'crypt']);
  });

  it('leaves out the dungeons only bought or partway, and puts a clear with no day last', () => {
    const account: Account = { ...createAccount(), dungeons: { crypt: { cleared: true }, hollow: { bought: true, beaten: [0, 1] } } };
    expect(clearedDungeons(account).map((d) => d.id)).toEqual(['crypt']);
    const both: Account = { ...createAccount(), dungeons: { crypt: { cleared: true }, hollow: { cleared: true, clearedDayKey: '2026-12-01' } } };
    expect(clearedDungeons(both).map((d) => d.id)).toEqual(['hollow', 'crypt']);
    expect(clearedDungeons(createAccount())).toEqual([]);
  });
});
