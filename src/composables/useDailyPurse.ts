// The daily purse (docs/mockups/daily-login.html, option A): a little gold on
// the first open of each day, in its own popup before the Daily update.
// Module-scoped like useMissedSkillsGate: the rollover that notices the new day
// (useDailyRollover) and the popup (DailyPursePopup, mounted once in AppShell)
// must see the same state.
//
// Noticing and paying are split the same way as the recap: the rollover only
// notes the day; `claim()` pays the gold and marks the account. A purse shown
// but never claimed (the app closed first) is noticed again next launch.
// The gold comes from a set of seven priced on its day 1 and locked (see
// purseWeekOf), so the seven numbers the popup shows never change.
// The claim counts the login day; the login bonus, when it's due, rides along
// as a line and is paid with the claim.

import { computed, ref } from 'vue';
import { characterGold, LOGIN_BONUS, loginBonusDue, purseDay, purseDue, purseWeekOf } from '../game-engine';
import { useAccountStore } from '../store/accountStore';
import { useActivityLogStore } from '../store/activityLogStore';
import { useBossStore } from '../store/bossStore';
import { useCharacterStore } from '../store/characterStore';
import { useHabitStore } from '../store/habitStore';

const dayKey = ref<string | null>(null);

export function useDailyPurse() {
  const accountStore = useAccountStore();
  const bossStore = useBossStore();
  const characterStore = useCharacterStore();
  const habitStore = useHabitStore();

  const due = computed(() => dayKey.value !== null);
  /** The set of seven the next claim pays from, which of them it is (0 for day 1), and its gold. */
  const week = computed(() => purseWeekOf(accountStore.account, bossStore.boss.index));
  const dayIndex = computed(() => purseDay(accountStore.account));
  const gold = computed(() => week.value[dayIndex.value]);
  /** The login bonus this claim pays: LOGIN_BONUS.gems on every LOGIN_BONUS.everyDays-th day, else 0. */
  const loginGems = computed(() => (due.value && loginBonusDue(accountStore.account) ? LOGIN_BONUS.gems : 0));

  /**
   * The rollover saw `todayKey`: the purse shows if it's still to claim. A
   * first-time player (no purse yet, no habits) gets no popup over the
   * tutorial: the day is marked, nothing is paid.
   */
  function notice(todayKey: string): void {
    if (!purseDue(accountStore.account, todayKey)) return;
    if (accountStore.account.purseDayKey === undefined && habitStore.habits.length === 0) {
      accountStore.claimPurse(todayKey, bossStore.boss.index);
      return;
    }
    dayKey.value = todayKey;
  }

  /** Pays the purse into this run, and the login bonus if due, and marks the day on the account. */
  function claim(): void {
    const day = dayKey.value;
    const gems = loginGems.value;
    const paid = gold.value;
    dayKey.value = null;
    if (day === null || !accountStore.claimPurse(day, bossStore.boss.index)) return;
    if (gems > 0) useActivityLogStore().addEntry({ kind: 'gems', amount: gems, reason: 'login' });
    const character = characterStore.character;
    characterStore.setCharacter({ ...character, gold: characterGold(character) + paid });
  }

  return { due, gold, week, dayIndex, loginGems, notice, claim };
}
