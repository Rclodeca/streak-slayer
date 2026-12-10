<script setup lang="ts">
import { bossSkillEffectText, formatCompact, formatDayKey, isSignatureSkill, prestigeMark, signatureById } from '../../game-engine';
import type { BossSkillId } from '../../game-engine';
import { useActivityLogStore } from '../../store/activityLogStore';
import { rankNumeral } from '../habits/habitDisplay';
import StatIcon from './StatIcon.vue';
import type { StatIconName } from './statIcons';

// `bare`: inside a popup (the phone's, from the menu), which brings its own
// frame and title.
defineProps<{ bare?: boolean }>();

const activityLogStore = useActivityLogStore();

/** A death's line: what the setback took, the parts that applied. */
function fellText(entry: { levels: number; gold: number; itemName?: string }): string {
  const parts = [`−${entry.levels} level${entry.levels === 1 ? '' : 's'}`];
  if (entry.gold > 0) parts.push(`−${formatCompact(entry.gold)} gold`);
  if (entry.itemName) parts.push(`${entry.itemName} lost`);
  return entry.levels > 0 || parts.length > 1 ? `Fell. ${parts.filter((p) => !p.startsWith('−0 ')).join(', ')}.` : 'Fell.';
}

// The skills an item can resist (Aegis, Bloodbound, Null Mirror).
const RESISTED: Partial<Record<BossSkillId, { name: string; icon: StatIconName }>> = {
  wounds: { name: 'Wounds', icon: 'wounds' },
  sunder: { name: 'Sunder', icon: 'sunder' },
  bloodlust: { name: 'Bloodlust', icon: 'bloodlust' },
  mend: { name: 'Mend', icon: 'mend' },
  reflect: { name: 'Reflect', icon: 'reflect' },
  blind: { name: 'Blind', icon: 'blind' },
};

// What a running skill did to a blow or hit, as the chip under its entry: the skill's icon and a short plain label.
const NOTE_LABEL: Partial<Record<BossSkillId, string>> = {
  blind: 'Blind: no crit',
  sever: 'Sever: no lifesteal',
  wounds: 'Wounds: healing cut',
  sunder: 'Sunder: resist halved',
  undying: 'Undying: held',
  toll: 'Toll ×2',
  venom: 'Poisoned',
};
const noteIcon = (skill: BossSkillId): StatIconName => (isSignatureSkill(skill) ? signatureById(skill).icon : (skill as StatIconName));
</script>

<template>
  <section class="activity-log" :class="bare ? 'bare' : 'panel'">
    <h2 v-if="!bare">Log</h2>
    <ul v-if="activityLogStore.entries.length">
      <li v-for="entry in activityLogStore.entries" :key="entry.id">
        <template v-if="entry.kind === 'skill-damage'">
          <StatIcon :name="entry.isTrueDamage ? 'true' : 'physical'" class="log-icon" /> Used "{{ entry.habitName }}" — dealt
          <span :class="entry.isTrueDamage ? 'log-true-damage' : 'log-damage'">{{ formatCompact(entry.amount) }}</span>
          damage
          <span v-if="entry.crit || entry.lifesteal || entry.critHeal || entry.reflected || entry.milestoneExp || entry.notes?.length" class="log-chips">
            <span v-if="entry.crit" class="log-chip crit"><StatIcon name="crit" :size="11" />Crit</span>
            <span v-if="entry.lifesteal" class="log-chip"><StatIcon name="lifesteal" :size="11" /><span class="log-heal">+{{ formatCompact(entry.lifesteal) }}</span>&nbsp;HP</span>
            <span v-if="entry.critHeal" class="log-chip"><StatIcon name="crit" :size="11" /><span class="log-heal">+{{ formatCompact(entry.critHeal) }}</span>&nbsp;HP</span>
            <span v-if="entry.reflected" class="log-chip"><StatIcon name="reflect" :size="11" /><span class="log-damage">−{{ formatCompact(entry.reflected) }}</span>&nbsp;HP</span>
            <span v-if="entry.milestoneExp" class="log-chip"><span class="log-exp">+{{ formatCompact(entry.milestoneExp) }}</span>&nbsp;EXP</span>
            <span v-for="note in entry.notes" :key="note" class="log-chip note"><StatIcon :name="noteIcon(note)" :size="11" />{{ NOTE_LABEL[note] }}</span>
          </span>
        </template>
        <template v-else-if="entry.kind === 'heal'">
          <StatIcon name="healing" class="log-icon" /> Healed <span class="log-heal">+{{ formatCompact(entry.amount) }}</span> HP using "{{ entry.habitName }}"
          <span v-if="entry.crit || entry.notes?.length" class="log-chips">
            <span v-if="entry.crit" class="log-chip crit"><StatIcon name="crit" :size="11" />Crit</span>
            <span v-for="note in entry.notes" :key="note" class="log-chip note"><StatIcon :name="noteIcon(note)" :size="11" />{{ NOTE_LABEL[note] }}</span>
          </span>
          <template v-if="entry.milestoneExp">
            · <span class="log-exp">+{{ formatCompact(entry.milestoneExp) }}</span> EXP
          </template>
        </template>
        <template v-else-if="entry.kind === 'hit'">
          <StatIcon :name="entry.attackType === 'physical' ? 'physical' : 'magic'" class="log-icon" /> Missed "{{ entry.habitName }}" — took
          <span class="log-damage">{{ formatCompact(entry.amount) }}</span> damage
          <span v-if="entry.crit || entry.lifesteal || entry.notes?.length" class="log-chips">
            <span v-if="entry.crit" class="log-chip crit"><StatIcon name="crit" :size="11" />Crit</span>
            <span v-if="entry.lifesteal" class="log-chip"><StatIcon name="lifesteal" :size="11" />Boss&nbsp;<span class="log-heal">+{{ formatCompact(entry.lifesteal) }}</span>&nbsp;HP</span>
            <span v-for="note in entry.notes" :key="note" class="log-chip note"><StatIcon :name="noteIcon(note)" :size="11" />{{ NOTE_LABEL[note] }}</span>
          </span>
        </template>
        <template v-else-if="entry.kind === 'dodged'">
          <StatIcon name="dodge" class="log-icon" /> Missed "{{ entry.name }}" — dodged the blow
        </template>
        <template v-else-if="entry.kind === 'level-up'">
          <StatIcon name="levelUp" class="log-icon" /> Leveled up to Lv. {{ entry.newLevel }}! Healed
          <span class="log-heal">+{{ formatCompact(entry.healthRestored) }}</span> HP · Physical Dmg
          <span class="log-stat">+{{ formatCompact(entry.statDeltas.physicalDamage) }}</span>
          · Magic Dmg
          <span class="log-stat">+{{ formatCompact(entry.statDeltas.magicDamage) }}</span>
          · Healing
          <span class="log-stat">+{{ formatCompact(entry.statDeltas.healing) }}</span>
          · Health
          <span class="log-stat">+{{ formatCompact(entry.statDeltas.health) }}</span>
          · True Dmg
          <span class="log-true-damage">+{{ formatCompact(entry.statDeltas.trueDamage) }}</span>
        </template>
        <template v-else-if="entry.kind === 'crit'">
          <StatIcon name="crit" class="log-icon" /> {{ entry.by === 'player' ? 'Critical hit!' : "Boss lands a critical hit!" }}
        </template>
        <template v-else-if="entry.kind === 'lifesteal'">
          <StatIcon name="lifesteal" class="log-icon" /> Lifesteal
          {{ entry.healedWho === 'player' ? 'healed you' : 'restored the boss' }} for
          <span class="log-heal">+{{ formatCompact(entry.amount) }}</span> HP
        </template>
        <template v-else-if="entry.kind === 'reflect'">
          <StatIcon name="reflect" class="log-icon" /> Boss reflected <span class="log-damage">{{ formatCompact(entry.amount) }}</span> damage back at you
        </template>
        <template v-else-if="entry.kind === 'boss-defeated'">
          <StatIcon name="skull" class="log-icon" /> Boss #{{ entry.bossIndex }} defeated!
          <template v-if="entry.amount">
            <span class="log-exp">+{{ formatCompact(entry.amount) }}</span> EXP
          </template>
          <template v-if="entry.gold">
            <StatIcon name="gold" class="log-icon" /> <span class="log-gold">+{{ formatCompact(entry.gold) }}</span> gold
          </template>
        </template>
        <template v-else-if="entry.kind === 'gems'">
          <StatIcon name="gems" class="log-icon" /> <template v-if="entry.reason === 'login'">7 days </template><template v-else-if="entry.reason === 'perfect-week'">Perfect week </template><span class="log-gems">+{{ formatCompact(entry.amount) }}</span> gems
        </template>
        <template v-else-if="entry.kind === 'vault-bought'">
          <StatIcon name="gems" class="log-icon" /> Bought {{ entry.name }} <span class="log-gems">−{{ formatCompact(entry.gems) }}</span> gems
          <template v-if="entry.gold"><span class="log-gold">+{{ formatCompact(entry.gold) }}</span> gold</template>
        </template>
        <template v-else-if="entry.kind === 'freeze-bought'">
          <StatIcon name="freeze" class="log-icon" /> Froze "{{ entry.habitName }}" {{ entry.count }} {{ entry.period === 'weekly' ? 'week' : 'day' }}{{ entry.count === 1 ? '' : 's' }} from {{ formatDayKey(entry.fromDayKey) }}
          <span class="log-gems">−{{ formatCompact(entry.gems) }}</span> gems
        </template>
        <template v-else-if="entry.kind === 'revived'">
          <StatIcon name="gems" class="log-icon" /> Revived <span class="log-gems">−{{ formatCompact(entry.gems) }}</span> gems
        </template>
        <template v-else-if="entry.kind === 'fell'">
          <StatIcon name="skull" class="log-icon" /> {{ fellText(entry) }}
        </template>
        <template v-else-if="entry.kind === 'prestiged'">
          <StatIcon name="gems" class="log-icon" /> Prestige {{ prestigeMark(entry.rank)?.numeral }}. <span class="log-gems">+{{ formatCompact(entry.gems) }}</span> gems.
        </template>
        <template v-else-if="entry.kind === 'shop-bought'">
          <StatIcon name="gold" class="log-icon" /> Bought {{ entry.name }} <span class="log-gold">−{{ formatCompact(entry.gold) }}</span> gold
        </template>
        <template v-else-if="entry.kind === 'shop-restocked' && entry.gems">
          <StatIcon name="gems" class="log-icon" /> Restocked <span class="log-gems">−{{ formatCompact(entry.gems) }}</span> gems
        </template>
        <template v-else-if="entry.kind === 'shop-restocked'">
          <StatIcon name="gold" class="log-icon" /> Restocked <span class="log-gold">−{{ formatCompact(entry.gold ?? 0) }}</span> gold
        </template>
        <template v-else-if="entry.kind === 'special-assigned'">
          <StatIcon name="special" class="log-icon" /> "{{ entry.habitName }}" is now your Special skill!
        </template>
        <template v-else-if="entry.kind === 'ult-assigned'">
          <StatIcon name="ult" class="log-icon" /> "{{ entry.habitName }}" is now your Ult skill!
        </template>
        <template v-else-if="entry.kind === 'rank-up'">
          <StatIcon name="streak" class="log-icon" /> "{{ entry.habitName }}" · Rank {{ rankNumeral(entry.rank) }}
        </template>
        <template v-else-if="entry.kind === 'overdrive-granted'">
          <StatIcon name="streak" class="log-icon" /> "{{ entry.habitName }}" gained Overdrive!{{ ' ' }}
          <template v-if="entry.gold"> <span class="log-gold">−{{ formatCompact(entry.gold) }}</span> gold</template>
        </template>
        <template v-else-if="entry.kind === 'event-heal'">
          <StatIcon name="healing" class="log-icon" /> Restored <span class="log-heal">+{{ formatCompact(entry.amount) }}</span> HP
        </template>
        <template v-else-if="entry.kind === 'item-heal'">
          <StatIcon name="healing" class="log-icon" /> {{ entry.itemName }} <span class="log-heal">+{{ formatCompact(entry.amount) }}</span> HP
        </template>
        <template v-else-if="entry.kind === 'item-doubled'">
          <StatIcon name="itemDoubled" class="log-icon" /> "{{ entry.itemName }}" now has double stats!{{ ' ' }}
          <template v-if="entry.gold"> <span class="log-gold">−{{ formatCompact(entry.gold) }}</span> gold</template>
        </template>
        <template v-else-if="entry.kind === 'heal-boost-gained'">
          <StatIcon name="healBoost" class="log-icon" /> Healing boosted for {{ entry.days }} days
        </template>
        <template v-else-if="entry.kind === 'crit-boost-gained'">
          <StatIcon name="critBoost" class="log-icon" /> Crit chance boosted for {{ entry.days }} days
        </template>
        <template v-else-if="entry.kind === 'item-slots-gained'">
          <StatIcon name="slots" class="log-icon" /> Item slots increased to {{ entry.slots ?? 6 }}!{{ ' ' }}
          <template v-if="entry.gold"> <span class="log-gold">−{{ formatCompact(entry.gold) }}</span> gold</template>
        </template>
        <template v-else-if="entry.kind === 'skill-rerolled'">
          <StatIcon name="reroll" class="log-icon" /> "{{ entry.habitName }}" was re-rolled to {{ entry.damageType }}{{ ' ' }}
          <template v-if="entry.gold"> <span class="log-gold">−{{ formatCompact(entry.gold) }}</span> gold</template>
        </template>
        <template v-else-if="entry.kind === 'wounds-applied'">
          <StatIcon name="wounds" class="log-icon" /> Wounded for {{ entry.durationDays }} day(s) — healing at {{ (entry.effectRate * 100).toFixed(0) }}%
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.outcome === 'failed'">
          <StatIcon name="skillFailed" class="log-icon" /> A boss skill fails
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.outcome === 'resisted' && RESISTED[entry.skill]">
          <StatIcon :name="RESISTED[entry.skill]!.icon" class="log-icon" /> {{ RESISTED[entry.skill]!.name }} resisted
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && (entry.skill === 'rend' || entry.skill === 'ravage')">
          <StatIcon name="bossHit" class="log-icon" /> {{ entry.skill === 'rend' ? 'Rend' : 'Ravage' }} — took
          <span class="log-damage">{{ formatCompact(entry.amount ?? 0) }}</span> damage
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'mend'">
          <StatIcon name="mend" class="log-icon" /> The boss mends <span class="log-heal">+{{ formatCompact(entry.amount ?? 0) }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'bloodlust'">
          <StatIcon name="bloodlust" class="log-icon" /> Bloodlust · 2 days
          <span class="log-effect">{{ bossSkillEffectText('bloodlust') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'reflect'">
          <StatIcon name="reflect" class="log-icon" /> Reflect · 2 days
          <span class="log-effect">{{ bossSkillEffectText('reflect') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'frenzy'">
          <StatIcon name="frenzy" class="log-icon" /> Frenzy · 2 days
          <span class="log-effect">{{ bossSkillEffectText('frenzy') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'blind'">
          <StatIcon name="blind" class="log-icon" /> Blinded · 2 days
          <span class="log-effect">{{ bossSkillEffectText('blind') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'sever'">
          <StatIcon name="sever" class="log-icon" /> Severed · 2 days
          <span class="log-effect">{{ bossSkillEffectText('sever') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'sunder'">
          <StatIcon name="sunder" class="log-icon" /> Sundered · 2 days
          <span class="log-effect">{{ bossSkillEffectText('sunder') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && isSignatureSkill(entry.skill)">
          <StatIcon :name="signatureById(entry.skill).icon" class="log-icon" /> {{ signatureById(entry.skill).name }}
          <span class="log-effect">{{ signatureById(entry.skill).line }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'doom'">
          <StatIcon name="doom" class="log-icon" /> Doom · 3 days
          <span class="log-effect">{{ bossSkillEffectText('doom', entry.pct) }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && entry.skill === 'undying'">
          <StatIcon name="undying" class="log-icon" /> Undying · today
          <span class="log-effect">{{ bossSkillEffectText('undying') }}</span>
        </template>
        <template v-else-if="entry.kind === 'boss-skill' && (entry.skill === 'empower' || entry.skill === 'ascend')">
          <StatIcon :name="entry.skill" class="log-icon" /> {{ entry.skill === 'empower' ? 'Empower' : 'Ascend' }}
          <span class="log-effect">{{ bossSkillEffectText(entry.skill, undefined, entry.stat) }}</span>
        </template>
        <template v-else-if="entry.kind === 'doom-landed'">
          <StatIcon name="doom" class="log-icon" /> Doom — took <span class="log-damage">{{ formatCompact(entry.amount) }}</span> damage
        </template>
        <template v-else-if="entry.kind === 'poison-tick'">
          <StatIcon name="venom" class="log-icon" />
          <template v-if="entry.who === 'boss'">Poison — the boss took <span class="log-true-damage">{{ formatCompact(entry.amount) }}</span> damage</template>
          <template v-else>Poison — took <span class="log-damage">{{ formatCompact(entry.amount) }}</span> damage</template>
        </template>
        <template v-else-if="entry.kind === 'quest-completed'">
          <StatIcon name="quest" class="log-icon" /> Completed quest "{{ entry.description }}" —
          <template v-if="entry.itemName">found {{ entry.itemName }}</template>
          <template v-else>gained <span class="log-exp">+{{ formatCompact(entry.amount) }}</span> EXP</template>
        </template>
        <template v-else-if="entry.kind === 'challenge-completed'">
          <StatIcon name="quest" class="log-icon" /> {{ entry.name }} done —
          <template v-if="entry.itemName">found {{ entry.itemName }}, </template>
          <template v-if="entry.gems"><span class="log-gems">+{{ formatCompact(entry.gems) }}</span> gems</template>
          <template v-if="entry.gold">, <span class="log-gold">+{{ formatCompact(entry.gold) }}</span> gold</template>
          <template v-if="entry.amount">, <span class="log-exp">+{{ formatCompact(entry.amount) }}</span> EXP</template>
        </template>
        <template v-else-if="entry.kind === 'quest-failed'">
          <StatIcon :name="entry.attackType === 'physical' ? 'physical' : 'magic'" class="log-icon" /> Missed quest "{{ entry.description }}" — took
          <span class="log-damage">{{ formatCompact(entry.amount) }}</span> damage
          <span v-if="entry.crit || entry.lifesteal || entry.notes?.length" class="log-chips">
            <span v-if="entry.crit" class="log-chip crit"><StatIcon name="crit" :size="11" />Crit</span>
            <span v-if="entry.lifesteal" class="log-chip"><StatIcon name="lifesteal" :size="11" />Boss&nbsp;<span class="log-heal">+{{ formatCompact(entry.lifesteal) }}</span>&nbsp;HP</span>
            <span v-for="note in entry.notes" :key="note" class="log-chip note"><StatIcon :name="noteIcon(note)" :size="11" />{{ NOTE_LABEL[note] }}</span>
          </span>
        </template>
      </li>
    </ul>
    <p v-else class="section-empty">No activity yet.</p>
  </section>
</template>

<style scoped>
.activity-log ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.activity-log li {
  font-size: 0.85rem;
  line-height: 1.4;
}

.log-icon {
  margin-right: 0.4rem;
  margin-top: -2px;
}

.log-damage {
  color: var(--damage-color);
  font-weight: 700;
}

.log-heal {
  color: var(--heal-color);
  font-weight: 700;
}

.log-stat {
  color: var(--stat-color);
  font-weight: 700;
}

/* What a boss skill does, under its name. */
.log-effect {
  display: block;
  margin-left: 1.4rem;
  color: var(--text);
  font-style: italic;
}

/* A blow's crit, lifesteal, reflect and EXP, on a row under it. */
.log-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin: 0.2rem 0 0 1.4rem;
}

.log-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
  padding: 0 0.4rem;
  border: 1px solid var(--accent-border);
  font-size: 0.75rem;
  font-style: normal;
  line-height: 1.4;
  color: var(--text);
}

.log-chip.crit {
  border-color: color-mix(in srgb, var(--icon-crit) 50%, transparent);
  color: var(--icon-crit);
}

.log-true-damage {
  color: var(--true-damage-color);
  font-weight: 700;
}

.log-exp {
  color: var(--exp-skill-color);
  font-weight: 700;
}

.log-gold {
  color: var(--icon-coin);
  font-weight: 700;
}

.log-gems {
  color: var(--icon-gem);
  font-weight: 700;
}
</style>
