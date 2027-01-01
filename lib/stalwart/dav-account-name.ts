import { fetchJmapSessionIdentity } from '@/lib/auth/verify-jmap-auth';
import type { StalwartCredentials } from '@/lib/stalwart/credentials';

/**
 * kitomail (r7e, 22.12.2026): the name under which Stalwart keeps an account's /dav/
 * collections: its full address. Someone who signed in with the short name ("anna") got 404
 * there. The address is read from the server's own JMAP session, so it also works for
 * sessions that only know the short name, and nothing stored changes: settings stay keyed on
 * the name as typed. When the server can't be asked the name goes out as it is, as before.
 */
export async function davAccountName(
  creds: Pick<StalwartCredentials, 'serverUrl' | 'authHeader' | 'username' | 'accountName' | 'trusted'>,
  clientIp?: string,
): Promise<string> {
  if (creds.username.includes('@')) return creds.username;
  if (creds.accountName?.includes('@')) return creds.accountName;
  try {
    const { addresses } = await fetchJmapSessionIdentity(creds.serverUrl, creds.authHeader, { trusted: creds.trusted, clientIp });
    const own = `${creds.username.toLowerCase()}@`;
    return addresses.find((address) => address.startsWith(own)) ?? addresses.find((address) => address.includes('@')) ?? creds.username;
  } catch {
    return creds.username;
  }
}
