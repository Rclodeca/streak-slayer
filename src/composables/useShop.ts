// The shop run against the stores (rules in game-engine/shop.ts and
// supplies.ts): draws this week's four onto the account, buys from them or
// from the permanent shop with the character's gold, restocks the four for
// gold once a week and gems after, pins wares to keep them in the four, and buys potions.
// An item, weekly or permanent, is bought from its card (ShopItemCard): with
// a slot open at once, else offered in the drop popup and paid for there on
// Replace (there's no inventory).
// Turning it down costs nothing and leaves it in stock (and unfound). Buying
// an epic isn't a find, so it doesn't report the Epic find trial. A potion
// bought says what it did in a toast at the foot of the screen, not a popup.
// An item bought lands with a show (docs/mockups/shop-bought.html): rare and
// up on their own screen (ItemBoughtReveal, B), common and uncommon in the
// toast (D).

import { computed, ref } from 'vue';
import {
  buyCatalog,
  buyTonic as buyTonicRule,
  buyWeekly,
  canPinMore,
  catalogPrice,
  catalogState,
  createRng,
  dailyPeriodKey,
  ITEM_CATALOG,
  maxEquipSlots,
  pinWare,
  restockState,
  TONIC_DEFS,
  tonicState,
  weekDaysLeft,
  weeklyPrice,
  weeklyState,
  weekStartOf,
} from '../game-engine';
import type { ItemDef, ItemRarity, TonicId, WeeklyStock } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useBossStore } from '../store/bossStore';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
import { useItemDropQueue } from './useItemDropQueue';
import { useToast } from './useToast';
import { TUNING } from '../game-engine/constants/tuning';

const rng = createRng();

const pct = (bonus: number) => Math.round(bonus * 100);
/** "a", "a and b", "a, b and c". */
const andList = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
/** What each potion just did, for its toast: the HP healed, what the Antidote cured, or the boost and its days. */
const TONIC_DONE: Record<TonicId, (done: { healed?: number; cured?: string[] }) => string> = {
  draught: ({ healed = 0 }) => `+${Math.round(healed).toLocaleString('en-US')} HP`,
  crit: () => `+${pct(TUNING.CRIT_BOOST_BONUS)}% crit · ${TUNING.CRIT_BOOST_DAYS} days`,
  heal: () => `+${pct(TUNING.HEAL_BOOST_BONUS)}% healing · ${TUNING.HEAL_BOOST_DAYS} days`,
  antidote: ({ cured = [] }) => `Cured ${andList(cured)}`,
  exp: () => `+${pct(TUNING.EXP_BOOST_BONUS)}% EXP · ${TUNING.EXP_BOOST_DAYS} days`,
  'double-exp': () => `+${pct(TUNING.DOUBLE_EXP_BONUS)}% EXP · ${TUNING.DOUBLE_EXP_DAYS} days`,
};
const TONIC_TONES: Record<TonicId, string> = {
  draught: 'var(--dmg-healing)',
  crit: 'var(--icon-crit)',
  heal: 'var(--dmg-healing)',
  antidote: 'var(--icon-violet)',
  exp: 'var(--icon-exp)',
  'double-exp': 'var(--icon-exp)',
};

/** The rarities too small for the reveal screen: their buy shows in the toast. */
const TOAST_RARITIES: ItemRarity[] = ['common', 'uncommon'];
/** The item just bought, on show in ItemBoughtReveal until the player moves on. */
const bought = ref<ItemDef | null>(null);
// The item on show was won, not bought (a dungeon's relic, see showWon), and
// the boss it came from, for Make room if no slot is open when it closes.
const won = ref(false);
const wonFrom = ref<string | undefined>();

export function useShop() {
  const characterStore = useCharacterStore();
  const accountStore = useAccountStore();
  const debugClockStore = useDebugClockStore();
  const activityLogStore = useActivityLogStore();
  const bossStore = useBossStore();
  const { offerItem, enqueueDrops } = useItemDropQueue();
  const toast = useToast();

  /** Today's key, read fresh. `dayTick` makes a computed reading it follow a real day turnover. */
  function today(): string {
    void debugClockStore.dayTick;
    return dailyPeriodKey(debugClockStore.now());
  }
  const todayKey = computed(today);
  /** This week's four, or null until they're drawn for the week. */
  const week = computed<WeeklyStock | null>(() => {
    const stock = accountStore.account.weeklyStock;
    return stock && stock.weekKey === weekStartOf(todayKey.value) ? stock : null;
  });
  const daysLeft = computed(() => weekDaysLeft(todayKey.value));
  const restockRow = computed(() => restockState(accountStore.account, characterStore.character, todayKey.value));

  /** Draws this week's four if the account has none for this week (first look, a new Monday). */
  function ensureStock(): void {
    accountStore.stockWeek(characterStore.character, today(), rng);
  }

  /** With a slot open, pays and wears `item` at once; with every slot full, offers it in the drop popup to pick what it replaces. */
  function payOrOffer(item: ItemDef, price: number, pay: () => boolean): boolean {
    const { character } = characterStore;
    if (character.equippedItemIds.length < maxEquipSlots(character)) {
      if (!pay()) return false;
      characterStore.equipItem(item.id);
      return true;
    }
    return offerItem(item, { price, currency: 'gold', pay });
  }

  /** Buys one of the week's four, as payOrOffer. False (nothing spent or offered) if it can't be bought. */
  function buy(itemId: string): boolean {
    const ware = week.value?.wares.find((w) => w.itemId === itemId);
    const item = ITEM_CATALOG.find((candidate) => candidate.id === itemId);
    if (!ware || !item || weeklyState(accountStore.account, characterStore.character, ware) !== 'buy') return false;
    return payOrOffer(item, weeklyPrice(accountStore.account, ware), () => payWeekly(itemId));
  }

  /** Takes a weekly ware's price and hands the item over. False (nothing spent) if it can no longer be bought. */
  function payWeekly(itemId: string): boolean {
    const result = buyWeekly(accountStore.account, characterStore.character, itemId);
    if (!result) return false;
    accountStore.setWeeklyStock(result.account.weeklyStock!);
    characterStore.setCharacter(result.character);
    activityLogStore.addEntry({ kind: 'shop-bought', name: result.item.name, gold: result.price });
    showBought(result.item);
    return true;
  }

  /** Shows an item just bought: the toast for a common or uncommon, the reveal screen for the rest. */
  function showBought(item: ItemDef) {
    if (TOAST_RARITIES.includes(item.rarity)) toast.show({ art: item.icon, title: item.name, text: 'Bought', tone: `var(--rarity-${item.rarity})` });
    else bought.value = item;
  }

  /**
   * Shows an item won (a cleared dungeon's relic, already owned) on the reveal
   * screen: worn at once into an open slot, else Make room follows the reveal.
   */
  function showWon(item: ItemDef, droppedBy?: string) {
    const { character } = characterStore;
    if (character.equippedItemIds.length < maxEquipSlots(character)) characterStore.equipItem(item.id);
    bought.value = item;
    won.value = true;
    wonFrom.value = droppedBy;
  }

  function dismissBought() {
    const item = bought.value;
    const toPlace = won.value && item && !characterStore.character.equippedItemIds.includes(item.id);
    bought.value = null;
    won.value = false;
    if (toPlace) enqueueDrops([item], wonFrom.value);
  }

  /** Buys an item from the permanent shop, as payOrOffer. False (nothing spent or offered) unless its row reads `buy`. */
  function buyFromCatalog(itemId: string): boolean {
    const item = ITEM_CATALOG.find((candidate) => candidate.id === itemId);
    if (!item || catalogState(accountStore.account, characterStore.character, itemId) !== 'buy') return false;
    return payOrOffer(item, catalogPrice(item.rarity), () => payCatalog(itemId));
  }

  /** Takes a permanent shop price and hands the item over. False (nothing spent) if it can no longer be bought. */
  function payCatalog(itemId: string): boolean {
    const result = buyCatalog(accountStore.account, characterStore.character, itemId);
    if (!result) return false;
    characterStore.setCharacter(result.character);
    activityLogStore.addEntry({ kind: 'shop-bought', name: result.item.name, gold: result.price });
    showBought(result.item);
    return true;
  }

  /** Pins (or unpins) one of the week's four: it stays through restocks and new weeks until unpinned or bought. False if it can't be (sold, held, or PIN_CAP pinned already). */
  function pin(itemId: string, pinned: boolean): boolean {
    const account = pinWare(accountStore.account, characterStore.character, itemId, pinned);
    if (!account) return false;
    if (account !== accountStore.account) accountStore.setWeeklyStock(account.weeklyStock!);
    return true;
  }
  /** Whether another ware can be pinned. */
  const canPin = computed(() => canPinMore(accountStore.account));

  /** Pays the restock key (gold once a week, else gems) and redraws the week's four. False (nothing spent) once used, too dear, or a fallen hero. */
  function restock(): boolean {
    const result = accountStore.restockWeek(characterStore.character, today(), rng);
    if (!result) return false;
    characterStore.setCharacter(result.character);
    activityLogStore.addEntry(result.currency === 'gold' ? { kind: 'shop-restocked', gold: result.price } : { kind: 'shop-restocked', gems: result.price });
    return true;
  }

  /** A tonic's row: price (gold ones at the boss up now), currency, status and days left today. */
  function tonic(id: TonicId) {
    return tonicState(characterStore.character, id, today(), accountStore.account.gems, bossStore.boss.index);
  }

  /** Buys a tonic and uses it at once, paying gold or (an EXP potion) the account's gems. False (nothing spent) unless its row reads `buy`. */
  function buyTonic(id: TonicId): boolean {
    const { price } = tonic(id);
    const result = buyTonicRule(characterStore.character, id, today(), accountStore.account.gems, bossStore.boss.index);
    if (!result || (result.gemsSpent > 0 && !accountStore.spendGems(result.gemsSpent))) return false;
    characterStore.setCharacter(result.character);
    const def = TONIC_DEFS.find((entry) => entry.id === id);
    const name = def?.name ?? id;
    activityLogStore.addEntry(result.gemsSpent > 0 ? { kind: 'vault-bought', name, gems: result.gemsSpent } : { kind: 'shop-bought', name, gold: price });
    if (result.healed) activityLogStore.addEntry({ kind: 'event-heal', amount: result.healed });
    if (def) toast.show({ art: def.art, title: name, text: TONIC_DONE[id](result), tone: TONIC_TONES[id] });
    return true;
  }

  return { week, daysLeft, todayKey, ensureStock, buy, pin, canPin, buyFromCatalog, restock, restockRow, buyTonic, tonic, bought, won, showWon, dismissBought };
}
