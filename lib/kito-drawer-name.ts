import type { AccountEntry } from '@/stores/account-store';

/**
 * kitomail: the name shown in the head of the phone's folder drawer.
 * Only the user's name, never the e-mail address (15.12.2026): the
 * display name of the account (the primary identity's name, "Your name"),
 * and while that is empty or itself an address, the part before the "@" of
 * the address the account signs in with.
 */
export function kitoDrawerName(
  entry: Pick<AccountEntry, 'displayName' | 'email' | 'username'> | null | undefined,
): string {
  if (!entry) return '';
  const name = (entry.displayName ?? '').trim();
  if (name && !name.includes('@')) return name;
  const source = (entry.email || entry.username || name || '').trim();
  const at = source.indexOf('@');
  return at > 0 ? source.slice(0, at) : source;
}
