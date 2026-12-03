import { computed } from 'vue';
import { dailyPeriodKey, shopGateOpen } from '../game-engine';
import { useCharacterStore } from '../store/characterStore';
import { useDebugClockStore } from '../store/debugClockStore';
import { useShopSeenStore } from '../store/shopSeenStore';
import type { ShopSide } from '../store/tabStore';

/**
 * Which sides of the Shop have something the player hasn't looked at: Items
 * when the day has turned since they last saw the stock, and Services and
 * Looks once each, for a new player.
 * A side still sealed (see shopUnlocks.ts) has nothing new. `any` is what the
 * Shop tab wears. Opening a side clears it (`see`).
 */
export function useShopNews() {
  const characterStore = useCharacterStore();
  const debugClockStore = useDebugClockStore();
  const seenStore = useShopSeenStore();

  /** Today's key; `dayTick` makes it follow a real day turnover. */
  const todayKey = computed(() => {
    void debugClockStore.dayTick;
    return dailyPeriodKey(debugClockStore.now());
  });

  const open = (gate: 'shop' | 'services' | 'looks') => shopGateOpen(characterStore.character, gate);
  const items = computed(() => open('shop') && seenStore.seen.itemsDay !== todayKey.value);
  const services = computed(() => open('services') && seenStore.seen.servicesStart === '');
  const looks = computed(() => open('looks') && !seenStore.seen.looks);
  const any = computed(() => items.value || services.value || looks.value);

  /** Whether `side` has something new. */
  function isNew(side: ShopSide): boolean {
    return { items: items, services: services, vault: looks }[side].value;
  }

  /** The player is looking at `side`: its dot clears. */
  function see(side: ShopSide): void {
    if (side === 'items') seenStore.seeItems(todayKey.value);
    else if (side === 'services') seenStore.seeServices(todayKey.value);
    else seenStore.seeLooks();
  }

  return { todayKey, isNew, any, see };
}
