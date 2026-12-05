<script setup lang="ts">
import { describeItemBonus, describeItemBonusParts } from '../../game-engine';
import type { ItemDef } from '../../game-engine';
import StatIcon from './StatIcon.vue';
import { BOOST_STAT_ICON } from './statIcons';

// An item's text as the gear rows show it: name, rarity (and Enchanted) on a line
// of their own, bonuses, effect. `factor` > 1 is an enchanted item's doubling.
// The item's `rarity-*` class comes from the parent (it sets --rarity).
// `tag` is a small plate beside the name (the drop popup's "New"). `short`
// shows a bonus as its icon and amount only; its name stays for screen readers.
withDefaults(defineProps<{ item: ItemDef; factor?: number; tag?: string; short?: boolean }>(), { factor: 1, tag: undefined });
</script>

<template>
  <div class="gear-text" :class="{ enchanted: factor > 1, short }">
    <span class="gear-name">{{ item.name }}<span v-if="tag" class="item-tag">{{ tag }}</span></span>
    <span class="gear-tags">
      <span class="gear-rarity">{{ item.rarity }}</span>
      <span v-if="factor > 1" class="gear-enchanted">Enchanted</span>
    </span>
    <span v-if="item.type === 'consumable'" class="gear-bonus">{{ describeItemBonus(item) }}</span>
    <span v-else class="gear-bonuses">
      <span v-for="part in describeItemBonusParts(item, factor)" :key="`${part.stat}${part.text}`" class="gear-bonus">
        <StatIcon :name="BOOST_STAT_ICON[part.stat]" /><span class="gear-bonus-value">{{ part.text }}</span> <span class="gear-bonus-label">{{ part.label }}</span>
      </span>
    </span>
    <span v-if="item.effectText" class="gear-effect">{{ item.effectText }}</span>
  </div>
</template>

<style scoped>
.gear-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.gear-name {
  color: var(--text-h);
  font-weight: 600;
}

/* The rarity (and Enchanted) on a line of their own under the name. */
.gear-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.4rem;
}

.gear-rarity {
  color: var(--rarity);
  font-size: 0.7rem;
  font-weight: 400;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.gear-enchanted {
  margin-left: 0.4rem;
  padding: 0 0.4rem;
  background: rgba(167, 139, 250, 0.14);
  border: 1px solid rgba(167, 139, 250, 0.5);
  border-radius: 999px;
  color: var(--accent-solid);
  font-size: 0.7rem;
  font-weight: 600;
}

.item-tag {
  margin-left: 6px;
  padding: 0 4px;
  background: var(--rarity);
  color: #000;
  font-size: 0.55rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  vertical-align: 2px;
}

.gear-effect {
  color: var(--rarity);
  font-size: 0.75rem;
  font-style: italic;
}

.gear-bonuses {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem 0.75rem;
}

.gear-bonus {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--text-h);
  font-size: 0.8rem;
}

.enchanted .gear-bonuses .gear-bonus {
  color: var(--accent-solid);
}

.gear-bonus-label {
  color: var(--text);
}

.short .gear-bonus-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
