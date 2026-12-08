import { ref } from 'vue';
import { addDungeonKeys } from '../game-engine';
import { useAccountStore } from '../store/accountStore';

// Dungeon keys handed to the player (see dungeonKeys): giveKey adds one to the
// account and puts it on the Key won screen (KeyWonReveal) until Onward. `from`
// is the screen's source line ("Gift for Prestige II"). Nothing gives keys yet
// but the dev button.
const won = ref<{ from?: string } | null>(null);

export function useDungeonKeys() {
  const accountStore = useAccountStore();

  function giveKey(from?: string) {
    accountStore.setAccount(addDungeonKeys(accountStore.account, 1));
    won.value = { from };
  }

  function dismissKey() {
    won.value = null;
  }

  return { won, giveKey, dismissKey };
}
