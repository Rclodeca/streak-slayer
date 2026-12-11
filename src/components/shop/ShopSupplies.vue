<script setup lang="ts">
import { computed, ref } from 'vue';
import { FlaskConical } from 'lucide-vue-next';
import { FREEZE, TONIC_DEFS, addDaysToDayKey, characterGold, daysBetweenDayKeys, formatDayKey, tonicEffect } from '../../game-engine';
import type { TonicId } from '../../game-engine';
import { gain, pay } from '../../composables/useMoneyFlight';
import { useShop } from '../../composables/useShop';
import { POUCH_NAMES, useVault } from '../../composables/useVault';
import { useAccountStore } from '../../store/accountStore';
import { useCharacterStore } from '../../store/characterStore';
import { useHabitStore } from '../../store/habitStore';
import SectionTitle from '../ui/SectionTitle.vue';
import FreezePicker from './FreezePicker.vue';
import ShopWareRow from './ShopWareRow.vue';

// The Supplies side (docs/mockups/shop-wares.html): one Supplies list, the
// potions (one of each every 3 days and used at once; the EXP ones for gems,
// the rest for gold), then the streak freeze and the small and large Gold
// Pouches for gems, all in the potions' frame. Opens with the Shop itself.
const accountStore = useAccountStore();
const characterStore = useCharacterStore();
const habitStore = useHabitStore();
const shop = useShop();
const vault = useVault();

const potions = computed(() =>
  TONIC_DEFS.map((def) => {
    const state = shop.tonic(def.id);
    const label =
      state.status === 'active'
        ? `${state.daysLeft}d left`
        : state.status === 'out'
          ? 'Sold'
          : undefined;
    return { ...def, effect: tonicEffect(characterStore.character, def.id), price: state.price, currency: state.currency, buyable: state.status === 'buy', short: state.status === 'short', label };
  }),
);

// The price flies from the purse into the row's key before it is paid; a Gold
// Pouch's gold then flies back out of the key (useMoneyFlight).
function buyPotion(id: TonicId) {
  const potion = potions.value.find((row) => row.id === id);
  if (potion) void pay(potion.currency, potion.price, () => shop.buyTonic(id));
}

function buyPouch(size: 'small' | 'large') {
  void pay('gems', vault.pouches.value[size].gems, () => {
    const before = characterGold(characterStore.character);
    if (vault.buyPouch(size)) void gain('gold', characterGold(characterStore.character) - before);
  });
}

// The streak freeze: bought for one skill in a picker. The soonest freeze
// ahead is shown under the row, e.g. "Read: Nov 20 – Nov 24 · +1 more".
const freezeOpen = ref(false);
const frozenAhead = computed(() => {
  const runs = habitStore.habits.flatMap((habit) => {
    const ahead = (habit.frozenDayKeys ?? []).filter((key) => daysBetweenDayKeys(vault.todayKey.value, key) >= 0);
    if (ahead.length === 0) return [];
    let end = ahead[0];
    for (const key of ahead.slice(1)) {
      if (key !== addDaysToDayKey(end, 1)) break;
      end = key;
    }
    return [{ name: habit.name, start: ahead[0], end }];
  });
  if (runs.length === 0) return undefined;
  const soonest = runs.reduce((a, b) => (b.start < a.start ? b : a));
  const span = soonest.end === soonest.start ? formatDayKey(soonest.start) : `${formatDayKey(soonest.start)} – ${formatDayKey(soonest.end)}`;
  return `${soonest.name}: ${span}${runs.length > 1 ? ` · +${runs.length - 1} more` : ''}`;
});
const freezeShort = computed(() => accountStore.account.gems < FREEZE.gemsPerDay);

const pouches = computed(() =>
  (['small', 'large'] as const).map((size) => {
    const state = vault.pouches.value[size];
    return { ...state, size, name: POUCH_NAMES[size], text: `${state.gold.toLocaleString('en-US')} gold, now. Once a day.`, label: state.status === 'cooldown' ? 'Sold' : undefined };
  }),
);
</script>

<template>
  <div class="shop-wares">
    <SectionTitle title="Supplies"><FlaskConical :size="20" class="section-icon" /></SectionTitle>
    <div class="shop-rows">
      <ShopWareRow
        v-for="potion in potions"
        :key="potion.id"
        kind="tonic"
        :name="potion.name"
        :art="potion.art"
        :text="potion.effect"
        :price="potion.price"
        :buyable="potion.buyable"
        :short="potion.short"
        :label="potion.label"
        :currency="potion.currency"
        @buy="buyPotion(potion.id)"
      />
      <ShopWareRow
        kind="tonic"
        name="Streak Freeze"
        art="supplies/freeze"
        text="One habit rests on the days you pick. Its streak holds, but doesn't grow."
        :price="FREEZE.gemsPerDay"
        :buyable="!freezeShort"
        :short="freezeShort"
        :warn="frozenAhead"
        currency="gems"
        @buy="freezeOpen = true"
      />
      <ShopWareRow
        v-for="pouch in pouches"
        :key="pouch.size"
        kind="tonic"
        :name="pouch.name"
        :art="`supplies/pouch-${pouch.size}`"
        :text="pouch.text"
        :price="pouch.gems"
        :buyable="pouch.status === 'buy'"
        :short="pouch.status === 'short'"
        :label="pouch.label"
        currency="gems"
        @buy="buyPouch(pouch.size)"
      />
    </div>
    <FreezePicker v-if="freezeOpen" v-model="freezeOpen" />
  </div>
</template>

<style scoped>
/* Base layout only; the Pixel-cut look is in themes/ashen.scss. */
.shop-wares,
.shop-rows {
  display: flex;
  flex-direction: column;
}

.shop-wares {
  gap: 12px;
}

.shop-rows {
  gap: 6px;
}
</style>
