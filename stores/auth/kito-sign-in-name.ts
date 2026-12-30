import { useAccountStore, type AccountEntry } from '../account-store';
import { generateAccountId } from '@/lib/account-utils';
import { toAsciiEmail } from '@/lib/idn';
import { useSettingsStore } from '../settings-store';

/**
 * The name to sign in with. The mail server takes one in any case, but here an
 * account is named by it, so `Mia@` and `mia@` were two accounts with their own
 * favourites, hidden calendars and kept mail. kitomail (28.12.2026): a new one
 * is in lower case. An account this browser already has keeps its spelling, or
 * what it kept here would not be found again.
 */
export function signInName(typedUsername: string, serverUrl: string, target?: AccountEntry): string {
  const name = toAsciiEmail(typedUsername.trim()).toLowerCase();
  if (target) return target.username.toLowerCase() === name ? target.username : name;
  const same = useAccountStore.getState().accounts.filter((account) => (
    account.username.toLowerCase() === name && account.id === generateAccountId(account.username, serverUrl)
  ));
  return (same.find((account) => account.username === name) ?? same[0])?.username ?? name;
}

/**
 * Another account becomes the active one: the last changes of the one before
 * go to its own copy, and settings sync is off until the new one's settings
 * are loaded. kitomail (28.12.2026): signing in to a second account left it
 * on, where only a switch between two turned it off.
 */
export function leaveSettingsSync(): void {
  const settings = useSettingsStore.getState();
  void settings.flushSync();
  settings.disableSync();
}
