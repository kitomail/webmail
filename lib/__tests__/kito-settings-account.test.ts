// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (29.12.2026): whose settings a sign-in reads, asked the way Bulwark
// asks since 1.22.6.

vi.mock('@/lib/auth/session-secret', () => ({ getSessionSecret: () => 's'.repeat(64), hasSessionSecret: () => true }));
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined) }) }));
vi.mock('@/lib/stalwart/server-fetch', async (original) => ({ ...(await original<object>()), isTrustedJmapServerUrl: async () => true }));
const asked = vi.hoisted(() => ({ with: [] as unknown[], refuse: false }));
vi.mock('@/lib/auth/verify-jmap-auth', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/auth/verify-jmap-auth')>();
  return {
    ...real,
    resolveSessionUsername: async (_server: string, _auth: string, options: unknown) => {
      asked.with.push(options);
      if (asked.refuse) throw new real.JmapAuthVerificationError('refused', 401, 401);
      return 'Mia@example.org';
    },
  };
});

vi.mock('@/lib/impersonation/master-config', async (original) => ({ ...(await original<object>()), readImpersonationConfig: () => ({}) }));

const SERVER = 'https://mail.example.org';
let turn = 0;
const login = (username = 'mia@example.org') => ({
  serverUrl: `${SERVER}/`, username, slot: 0,
  authHeader: `Basic ${Buffer.from(`${username}:pw${turn}`).toString('base64')}`,
});
const ask = async (as = login(), request?: Request) => (await import('@/lib/kito-settings-account')).settingsAccountOf(as, request);

beforeEach(() => {
  turn += 1;
  jar.clear();
  Object.assign(asked, { with: [], refuse: false });
});

describe('the account a sign-in reads settings of', () => {
  it('is the main address the mail server names, asked once and with the address of the browser', async () => {
    const request = new NextRequest('https://webmail.example/api/settings', { headers: { 'x-forwarded-for': '198.51.100.7' } });
    const { loginClientAddress } = await import('@/lib/auth/client-address');
    expect(await ask(login(), request)).toEqual({ account: 'mia@example.org', serverUrl: SERVER });
    expect(await ask(login(), request)).toEqual({ account: 'mia@example.org', serverUrl: SERVER });
    expect(asked.with).toEqual([{ trusted: true, clientIp: loginClientAddress(request, SERVER) }]);
  });

  it('is nobody for a password the server refuses, which is not tried a second time', async () => {
    asked.refuse = true;
    expect(await ask()).toBeNull();
    expect(await ask()).toBe('unreachable');
    expect(asked.with).toHaveLength(1);
  });

  it('is nobody for a support session, whatever address it was opened with', async () => {
    const { IMPERSONATION_GRANT_COOKIE, sealImpersonationGrant } = await import('@/lib/impersonation/grant-cookie');
    jar.set(IMPERSONATION_GRANT_COOKIE, sealImpersonationGrant({ serverUrl: `${SERVER}/`, mailbox: 'mia@example.org', credentialId: 'c' }));
    expect(await ask()).toBeNull();
    expect(asked.with).toHaveLength(0);
    // Another login of the same browser is its own.
    expect(await ask(login('ben@example.org'))).toEqual({ account: 'mia@example.org', serverUrl: SERVER });
  });
});
