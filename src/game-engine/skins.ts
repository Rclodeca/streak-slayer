// Skins (docs/ideas/2026-11-13-shop-economy.md §3): new looks for the hero, the
// home base (the Hero tab's backdrop) and the fight arena, bought with gems and
// kept for good. A hero skin belongs to one class and shows whenever that class
// is played. Owned and worn skins live on the account, so a death never touches
// them. Pure rules only; composables/useSkins.ts runs them against the stores.

import type { Account } from './account';
import { SKIN_PRICES } from './constants/economy';
import type { HeroClass } from './character';
import type { DungeonId } from './types';

export type SkinKind = 'hero' | 'home' | 'arena';
/** Where a skin is worn: one slot per hero class, the home base, the arena. */
export type SkinSlot = HeroClass | 'home' | 'arena';

export interface SkinDef {
  id: string;
  kind: SkinKind;
  name: string;
  gems: number;
  /** The sprite's path under sprites/, without .png. */
  art: string;
  heroClass?: HeroClass;
  /** Given at prestige V, never sold: hidden until owned. */
  mythic?: boolean;
  /** A home base or arena sold at the premium price. */
  premium?: boolean;
  /** Given by this dungeon's first clear, never sold: hidden until owned, like a Mythic skin. */
  dungeon?: DungeonId;
}

const hero = (id: string, name: string, heroClass: HeroClass): SkinDef => ({
  id, kind: 'hero', name, gems: SKIN_PRICES.hero, art: `player/skins/${id}`, heroClass,
});
const mythic = (id: string, name: string, heroClass: HeroClass, art: string): SkinDef => ({
  id, kind: 'hero', name, gems: 0, art, heroClass, mythic: true,
});
const scene = (id: string, kind: 'home' | 'arena', name: string, art: string, premium = false): SkinDef => ({
  id, kind, name, gems: premium ? SKIN_PRICES.premium : SKIN_PRICES[kind], art, ...(premium && { premium }),
});
// The picked backdrops (docs/mockups/skin-picker.html, docs/pixellab-runs.md): arenas in
// public/sprites/stage/skin-<name>.png, homes in public/sprites/home/<name>.png, each regular
// ones then premium ones.
const arena = (name: string, premium = false): SkinDef => scene(`arena-${name}`, 'arena', title(name), `stage/skin-${name}`, premium);
const home = (name: string, premium = false): SkinDef => scene(`home-${name}`, 'home', title(name), `home/${name}`, premium);
const title = (slug: string) => slug.split('-').map((word) => word[0].toUpperCase() + word.slice(1)).join(' ');

// Placeholders, picked at random from art already made (built by npm run
// hero-art from scripts/hero-art/skins.json); the real catalog comes later.
export const SKIN_CATALOG: readonly SkinDef[] = [
  hero('warrior-crimson', 'Crimson Guard', 'warrior'),
  hero('warrior-steel', 'Steel Vanguard', 'warrior'),
  hero('mage-ember', 'Ember Sage', 'cleric'),
  hero('mage-dusk', 'Dusk Seer', 'cleric'),
  hero('ranger-moss', 'Moss Stalker', 'ranger'),
  hero('ranger-ash', 'Ash Strider', 'ranger'),
  // The Mythic skins, one per class, given at prestige V.
  mythic('mythic-warrior', 'Mythic Warlord', 'warrior', 'player/skins/warrior-steel'), // placeholder until the Pixellab run
  mythic('mythic-mage', 'Mythic Archmage', 'cleric', 'player/skins/mage-dusk'), // placeholder until the Pixellab run
  mythic('mythic-ranger', 'Mythic Pathfinder', 'ranger', 'player/skins/ranger-ash'), // placeholder until the Pixellab run
  scene('arena-mossy-hall', 'arena', 'Mossy Hall', 'stage/arena3'),
  // The Drowned Crypt's first-clear arena. Placeholder art until its Pixellab run (dungeons spec §10).
  { id: 'arena-drowned-crypt', kind: 'arena', name: 'Drowned Crypt', gems: 0, art: 'stage/arena3', dungeon: 'crypt' },
  // The Venom Hollow's first-clear arena. Placeholder art until its Pixellab run (Venom Hollow spec §6).
  { id: 'arena-venom-hollow', kind: 'arena', name: 'Venom Hollow', gems: 0, art: 'stage/arena3', dungeon: 'hollow' },
  ...['autumn-meadow', 'dwarven-forge', 'haunted-swamp', 'moonlit-graveyard', 'mushroom-cavern', 'shipwreck-beach', 'snowy-pass', 'stone-quarry'].map((name) => arena(name)),
  ...['caldera', 'drowned-reef', 'eclipse-battlefield', 'frozen-lake', 'observatory', 'sky-ruin', 'void-throne'].map((name) => arena(name, true)),
  ...['airship-deck', 'bonfire-shrine', 'dwarven-hall', 'forge', 'library', 'mountain-lodge', 'pine-campsite', 'tavern', 'training-yard'].map((name) => home(name)),
  ...['royal-hall', 'sky-temple', 'wizard-study', 'world-tree'].map((name) => home(name, true)),
];

/** The Mythic skins prestige V gives, in class order. */
export const MYTHIC_SKIN_IDS: readonly string[] = SKIN_CATALOG.filter((skin) => skin.mythic).map((skin) => skin.id);

/** The art worn when no skin is: the armory and the default arena. */
export const DEFAULT_SCENE_ART = { home: 'home/armory', arena: 'stage/arena6b' } as const;

/** The slot a skin is worn in. */
export function skinSlot(skin: SkinDef): SkinSlot {
  return skin.kind === 'hero' ? skin.heroClass! : skin.kind;
}

/** Every skin worn in `slot`, in catalog order. */
export function skinsFor(slot: SkinSlot): SkinDef[] {
  return SKIN_CATALOG.filter((skin) => skinSlot(skin) === slot);
}

/** The skin worn in `slot`, or null for the default (also when the worn id left the catalog). */
export function wornSkin(account: Account, slot: SkinSlot): SkinDef | null {
  const id = account.wornSkins?.[slot];
  return SKIN_CATALOG.find((skin) => skin.id === id && skinSlot(skin) === slot) ?? null;
}

/** A skin's button: worn now, owned, buyable, too dear, or sealed (a Mythic or dungeon skin not yet earned). */
export function skinState(account: Account, skin: SkinDef): 'worn' | 'owned' | 'buy' | 'short' | 'sealed' {
  if (wornSkin(account, skinSlot(skin))?.id === skin.id) return 'worn';
  if (account.ownedSkinIds?.includes(skin.id)) return 'owned';
  if (skin.mythic || skin.dungeon) return 'sealed';
  return account.gems >= skin.gems ? 'buy' : 'short';
}

/** Whether the Wardrobe and the Looks shop show `skin`: every skin but a sealed Mythic or dungeon one. */
export function skinOffered(account: Account, skin: SkinDef): boolean {
  return skinState(account, skin) !== 'sealed';
}

/** Buys a skin and wears it at once. Null if it isn't in the catalog, is owned already, or costs more gems than the account holds. */
export function buySkin(account: Account, skinId: string): { account: Account; skin: SkinDef } | null {
  const skin = SKIN_CATALOG.find((candidate) => candidate.id === skinId);
  if (!skin || skinState(account, skin) !== 'buy') return null;
  const bought: Account = { ...account, gems: account.gems - skin.gems, ownedSkinIds: [...(account.ownedSkinIds ?? []), skin.id] };
  return { account: wearSkin(bought, skinSlot(skin), skin.id)!, skin };
}

/** Wears an owned skin in its slot, or the default with null. Null if the skin isn't owned or belongs to another slot. */
export function wearSkin(account: Account, slot: SkinSlot, skinId: string | null): Account | null {
  if (skinId !== null) {
    const skin = SKIN_CATALOG.find((candidate) => candidate.id === skinId);
    if (!skin || skinSlot(skin) !== slot || !account.ownedSkinIds?.includes(skinId)) return null;
  }
  const wornSkins = { ...account.wornSkins };
  if (skinId === null) delete wornSkins[slot];
  else wornSkins[slot] = skinId;
  return { ...account, wornSkins };
}

/** The sprite path a `heroClass` hero is drawn with: its worn skin's, else the class's own. */
export function heroArt(account: Account, heroClass: HeroClass): string {
  return wornSkin(account, heroClass)?.art ?? `player/${heroClass}`;
}

/** The home base's or the arena's backdrop path: its worn skin's, else the default. */
export function sceneArt(account: Account, slot: 'home' | 'arena'): string {
  return wornSkin(account, slot)?.art ?? DEFAULT_SCENE_ART[slot];
}
