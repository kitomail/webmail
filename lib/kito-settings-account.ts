import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { loginClientAddress } from '@/lib/auth/client-address';
import type { StoredLogin } from '@/lib/auth/policy-address';
import { isSupportSession } from '@/lib/impersonation/support-credential';
import { JmapAuthVerificationError, resolveSessionUsername } from '@/lib/auth/verify-jmap-auth';
import { isTrustedJmapServerUrl } from '@/lib/stalwart/server-fetch';
import { acquireStoredCredential } from '@/lib/stalwart/stored-credential-budget';
import { SETTINGS_STAMPS_FIELD, readStamps } from '@/lib/settings-sync-stamps';

/**
 * kitomail (28.12.2026): one settings file per account, and none of a
 * customer's data in it once they switch settings sync off.
 *
 * Bulwark names the file after the login as typed: `mia@`, `Mia@` and an alias
 * sign in to one account and each got a file of its own, the server address
 * with and without a slash two more. The files could not be found again when
 * the account was deleted, and a later owner of the address would have
 * inherited them. The name comes from the mail server instead: its session
 * says which account a credential belongs to, always by the main address.
 *
 * The file is `sha256("<main address>:<server address>").enc`, the address in
 * lower case, the server address without a slash at the end (settingsId).
 */

export interface SettingsAccount {
  /** The account's main address, in lower case. */
  account: string;
  /** The mail server's address without a slash at the end. */
  serverUrl: string;
}

/** How long a credential's account is taken as known, as long as its password is (stored-credential-budget). */
const KNOWN_MS = 15 * 60 * 1000;
const MAX_KNOWN = 1000;
const known = new Map<string, { account: string; until: number }>();

/**
 * The account `login` signs in to, or `null` when the server refuses it or it
 * is an operator's login as somebody else (`name%operator`, or a support
 * session): that one neither reads nor writes the customer's settings. `unreachable` when the
 * server can't say; the caller then stores nothing rather than guess a name.
 *
 * kitomail (29.12.2026): asked as Bulwark asks since 1.22.6 (policy-address):
 * a password the server refused before isn't tried again, and `request` is the
 * browser's, so the question names its address to the mail server.
 */
export async function settingsAccountOf(login: StoredLogin & { slot: number }, request?: Request): Promise<SettingsAccount | null | 'unreachable'> {
  const { authHeader } = login;
  const server = login.serverUrl.replace(/\/+$/, '');
  if (isOperatorLogin(authHeader) || await isSupportSession(cookies, login)) return null;
  const key = createHash('sha256').update(`${server}\n${authHeader}`).digest('base64');
  const now = Date.now();
  const hit = known.get(key);
  if (hit && hit.until > now) return { account: hit.account, serverUrl: server };
  const pass = await acquireStoredCredential(authHeader);
  if (!pass) return 'unreachable';
  let account: string | undefined;
  try {
    account = (await resolveSessionUsername(server, authHeader, {
      trusted: await isTrustedJmapServerUrl(server),
      clientIp: request && loginClientAddress(request, server),
    }))?.trim().toLowerCase();
    pass.answered(200);
  } catch (error) {
    if (error instanceof JmapAuthVerificationError && error.upstreamStatus !== undefined) pass.answered(error.upstreamStatus);
    else pass.failed();
    return error instanceof JmapAuthVerificationError && error.status === 401 ? null : 'unreachable';
  }
  if (!account) return 'unreachable';
  if (account.includes('%')) return null;
  known.delete(key);
  known.set(key, { account, until: now + KNOWN_MS });
  while (known.size > MAX_KNOWN) known.delete(known.keys().next().value!);
  return { account, serverUrl: server };
}

function isOperatorLogin(authHeader: string): boolean {
  const basic = /^Basic\s+(\S+)$/i.exec(authHeader);
  return !!basic && Buffer.from(basic[1], 'base64').toString('utf8').split(':', 1)[0].includes('%');
}

/** Tests only. */
export function forgetSettingsAccountsForTests(): void {
  known.clear();
}

/**
 * What is stored for an account: everything while settings sync is on. Once
 * the customer switches it off (`settingsSyncDisabled`), only that, with the
 * time of the choice: their settings are gone from the server, and their
 * other devices learn that sync is off. With no file at all, the next one of
 * them would have uploaded its settings again.
 */
export function settingsToStore(settings: Record<string, unknown>): Record<string, unknown> {
  if (settings.settingsSyncDisabled !== true) return settings;
  const at = readStamps(settings[SETTINGS_STAMPS_FIELD]).settingsSyncDisabled;
  return {
    settingsSyncDisabled: true,
    explicitSettings: ['settingsSyncDisabled'],
    ...(at ? { [SETTINGS_STAMPS_FIELD]: { settingsSyncDisabled: at } } : {}),
  };
}
