// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { cookieJar } from './helpers/mail-admin-rig';

// A Bearer login may claim a bare local part ("john"). The settings route
// keyed synced settings on the claim, so on a multi-domain server
// john@b.example's token could read and overwrite the settings of the
// john@a.example who signs in as "john". The context cookie now carries the
// canonical account name and the route keys on it.

vi.mock('@/lib/auth/session-secret', () => ({
  getSessionSecret: () => 's'.repeat(64),
  hasSessionSecret: () => true,
}));
vi.mock('@/lib/logger', () => ({
  logger: { warn: () => {}, error: () => {}, info: () => {}, debug: () => {} },
}));
vi.mock('@/lib/admin/config-manager', () => ({
  configManager: {
    ensureLoaded: async () => {},
    get: (key: string, fallback: unknown) => (key === 'settingsSyncEnabled' ? true : fallback),
    getPolicy: () => ({ restrictions: {} }),
  },
}));

// The mail server takes every login here.
vi.mock('@/lib/stalwart/credential-liveness', async (original) => ({
  ...(await original<typeof import('@/lib/stalwart/credential-liveness')>()),
  storedCredentialLiveness: async () => 'valid',
}));

const jar = new Map<string, string>();
vi.mock('next/headers', () => ({ cookies: async () => cookieJar(jar) }));

const store = new Map<string, Record<string, unknown>>();
vi.mock('@/lib/settings-sync', () => ({
  takeOverSettings: async () => {},
  storedSettingsBytes: async () => 0,
  loadUserSettings: async (username: string, serverUrl: string) => store.get(`${username}|${serverUrl}`) ?? null,
  updateUserSettings: async (username: string, serverUrl: string, change: (stored: Record<string, unknown> | null) => Record<string, unknown>) => {
    store.set(`${username}|${serverUrl}`, change(store.get(`${username}|${serverUrl}`) ?? null));
  },
  deleteUserSettings: async (username: string, serverUrl: string) => { store.delete(`${username}|${serverUrl}`); },
}));

/** Whose credential it is, as the mail server's session says (kitomail: that keys the settings). */
const session = vi.hoisted(() => ({ username: 'john@b.example' as string | undefined, down: false }));
vi.mock('@/lib/auth/verify-jmap-auth', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/auth/verify-jmap-auth')>();
  return {
    ...real,
    resolveSessionUsername: async () => {
      if (session.down) throw new real.JmapAuthVerificationError('down', 502);
      return session.username;
    },
  };
});
vi.mock('@/lib/stalwart/credential-liveness', () => ({ storedCredentialLiveness: async () => 'valid' }));

const SERVER = 'https://mail.example.org';
const SAME_ORIGIN = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' };

async function signIn(context: { username: string; accountName?: string; authHeader?: string }) {
  jar.clear();
  const { setStalwartAuthContextInStore } = await import('@/lib/stalwart/auth-context');
  setStalwartAuthContextInStore(cookieJar(jar) as never, 0, { serverUrl: SERVER, authHeader: 'Bearer t', sessionName: context.accountName ?? context.username, ...context });
}

beforeEach(async () => {
  store.clear();
  session.username = 'john@b.example';
  session.down = false;
  (await import('@/lib/kito-settings-account')).forgetSettingsAccountsForTests();
  process.env.SETTINGS_SYNC_ENABLED = 'true';
});

describe('settings route keys on the account the credential belongs to', () => {
  it('saves a bare Bearer claim under the canonical account name', async () => {
    await signIn({ username: 'john', accountName: 'john@b.example' });
    const { POST } = await import('@/app/api/settings/route');
    const res = await POST(new NextRequest('https://webmail.example/api/settings', {
      method: 'POST',
      headers: SAME_ORIGIN,
      body: JSON.stringify({ username: 'john', serverUrl: SERVER, settings: { theme: 'dark' } }),
    }));
    expect(res.status).toBe(200);
    expect([...store.keys()]).toEqual([`john@b.example|${SERVER}`]);
  });

  it("does not read the settings of the john who signs in with a password", async () => {
    store.set(`john|${SERVER}`, { signature: 'john@a.example private' });
    await signIn({ username: 'john', accountName: 'john@b.example' });
    const { GET } = await import('@/app/api/settings/route');
    const res = await GET(new NextRequest('https://webmail.example/api/settings', {
      headers: { 'x-settings-username': 'john', 'x-settings-server': SERVER },
    }));
    expect(await res.json()).toEqual({ settings: null });
  });

  it('keys on the canonical account even when a remember-me session cookie carries the bare claim', async () => {
    // /api/auth/session writes both cookies for a token login; the session
    // cookie only knows the claim, the context the account it resolved to.
    store.set(`john|${SERVER}`, { signature: 'john@a.example private' });
    await signIn({ username: 'john', accountName: 'john@b.example' });
    const { encryptSession } = await import('@/lib/auth/crypto');
    const { sessionCookieName } = await import('@/lib/auth/session-cookie');
    jar.set(sessionCookieName(0), encryptSession(SERVER, 'john', { token: 't' }));
    const { GET, POST } = await import('@/app/api/settings/route');
    const read = await GET(new NextRequest('https://webmail.example/api/settings', {
      headers: { 'x-settings-username': 'john', 'x-settings-server': SERVER },
    }));
    expect(await read.json()).toEqual({ settings: null });
    await POST(new NextRequest('https://webmail.example/api/settings', {
      method: 'POST',
      headers: SAME_ORIGIN,
      body: JSON.stringify({ username: 'john', serverUrl: SERVER, settings: { theme: 'dark' } }),
    }));
    expect(store.get(`john|${SERVER}`)).toEqual({ signature: 'john@a.example private' });
    expect(store.get(`john@b.example|${SERVER}`)).toEqual({ theme: 'dark' });
  });

  it('refuses to key on a bare token-login claim when no context cookie resolves it', async () => {
    jar.clear();
    const { encryptSession } = await import('@/lib/auth/crypto');
    const { sessionCookieName } = await import('@/lib/auth/session-cookie');
    jar.set(sessionCookieName(0), encryptSession(SERVER, 'john', { token: 't' }));
    const { GET } = await import('@/app/api/settings/route');
    const res = await GET(new NextRequest('https://webmail.example/api/settings', {
      headers: { 'x-settings-username': 'john', 'x-settings-server': SERVER },
    }));
    expect(res.status).toBe(403);
  });

  it('keeps keying on the login name when it is the main address', async () => {
    session.username = 'alice@example.org';
    await signIn({ username: 'alice@example.org' });
    const { POST } = await import('@/app/api/settings/route');
    await POST(new NextRequest('https://webmail.example/api/settings', {
      method: 'POST',
      headers: SAME_ORIGIN,
      body: JSON.stringify({ username: 'alice@example.org', serverUrl: SERVER, settings: { theme: 'light' } }),
    }));
    expect([...store.keys()]).toEqual([`alice@example.org|${SERVER}`]);
  });

  it('refuses a settings blob over the size cap before parsing it', async () => {
    // One blob per account, re-read on every sync: it was accepted at any size.
    await signIn({ username: 'alice@example.org' });
    const { POST } = await import('@/app/api/settings/route');
    const big = JSON.stringify({ username: 'alice@example.org', serverUrl: SERVER, settings: { signature: 'x'.repeat(2 * 1024 * 1024 + 10) } });
    const res = await POST(new NextRequest('https://webmail.example/api/settings', { method: 'POST', headers: SAME_ORIGIN, body: big }));
    expect(res.status).toBe(413);
    expect(store.size).toBe(0);
    const claimed = await POST(new NextRequest('https://webmail.example/api/settings', {
      method: 'POST',
      headers: { ...SAME_ORIGIN, 'content-length': String(3 * 1024 * 1024) },
      body: JSON.stringify({ username: 'alice@example.org', serverUrl: SERVER, settings: { theme: 'dark' } }),
    }));
    expect(claimed.status).toBe(413);
  });

  it('keeps one blob per account however many slashes end the server address', async () => {
    // The address is matched with its trailing slashes stripped but was
    // stored as sent, so each extra slash wrote another blob of up to 2 MB.
    session.username = 'alice@example.org';
    await signIn({ username: 'alice@example.org' });
    const { GET, POST } = await import('@/app/api/settings/route');
    for (const slashes of [0, 1, 2, 3, 7]) {
      const res = await POST(new NextRequest('https://webmail.example/api/settings', {
        method: 'POST',
        headers: SAME_ORIGIN,
        body: JSON.stringify({ username: 'alice@example.org', serverUrl: SERVER + '/'.repeat(slashes), settings: { n: slashes } }),
      }));
      expect(res.status).toBe(200);
    }
    // kitomail: with and without a slash is one server, so one blob.
    expect([...store.keys()]).toEqual([`alice@example.org|${SERVER}`]);
    const read = await GET(new NextRequest('https://webmail.example/api/settings', {
      headers: { 'x-settings-username': 'alice@example.org', 'x-settings-server': `${SERVER}//` },
    }));
    expect(await read.json()).toEqual({ settings: { n: 7 } });
  });

  // kitomail (28.12.2026): every spelling and alias signs in to one account and
  // got a file of its own; the server's session names the main address.
  const basic = (login: string) => `Basic ${Buffer.from(`${login}:pw`).toString('base64')}`;
  const save = async (username: string, settings: Record<string, unknown>) => {
    const { POST } = await import('@/app/api/settings/route');
    return POST(new NextRequest('https://webmail.example/api/settings', {
      method: 'POST', headers: SAME_ORIGIN, body: JSON.stringify({ username, serverUrl: SERVER, settings }),
    }));
  };

  it('keeps one blob for every spelling and alias of a password login', async () => {
    session.username = 'mia@example.org';
    for (const login of ['mia@example.org', 'Mia@example.org', 'MIA@EXAMPLE.ORG', 'alias@example.org']) {
      await signIn({ username: login, authHeader: basic(login) });
      expect((await save(login, { login })).status).toBe(200);
    }
    expect([...store.keys()]).toEqual([`mia@example.org|${SERVER}`]);
  });

  it('writes the address in lower case however the server spells it', async () => {
    session.username = 'Mia@Example.org';
    await signIn({ username: 'mia@example.org', authHeader: basic('mia@example.org') });
    await save('mia@example.org', { theme: 'dark' });
    expect([...store.keys()]).toEqual([`mia@example.org|${SERVER}`]);
  });

  it('does the same for a remembered session without a context', async () => {
    session.username = 'mia@example.org';
    jar.clear();
    const { encryptSession } = await import('@/lib/auth/crypto');
    const { sessionCookieName } = await import('@/lib/auth/session-cookie');
    jar.set(sessionCookieName(0), encryptSession(SERVER, 'Mia@example.org', 'pw'));
    expect((await save('Mia@example.org', { theme: 'dark' })).status).toBe(200);
    expect([...store.keys()]).toEqual([`mia@example.org|${SERVER}`]);
  });

  it('stores nothing while the mail server cannot say whose login it is', async () => {
    await signIn({ username: 'mia@example.org', authHeader: basic('mia@example.org') });
    session.down = true;
    expect((await save('mia@example.org', { theme: 'dark' })).status).toBe(503);
    session.down = false;
    session.username = undefined;
    expect((await save('mia@example.org', { theme: 'dark' })).status).toBe(503);
    expect(store.size).toBe(0);
  });

  it("leaves a customer's settings alone in an operator's login as them", async () => {
    session.username = 'mia@example.org';
    store.set(`mia@example.org|${SERVER}`, { theme: 'dark' });
    await signIn({ username: 'mia@example.org%operator', authHeader: basic('mia@example.org%operator') });
    expect((await save('mia@example.org%operator', { theme: 'light' })).status).toBe(403);
    expect(store.get(`mia@example.org|${SERVER}`)).toEqual({ theme: 'dark' });
  });

  it('empties the blob once sync is switched off, and keeps it so for a device that did not hear yet', async () => {
    session.username = 'mia@example.org';
    await signIn({ username: 'mia@example.org', authHeader: basic('mia@example.org') });
    const key = `mia@example.org|${SERVER}`;
    const templates = [{ id: 't1', name: 'x', updatedAt: '2026-12-01T00:00:00Z' }];
    await save('mia@example.org', { settingsSyncDisabled: false, trustedSenders: ['ben@example.org'], templates, settingsModifiedAt: { trustedSenders: 5 } });
    expect(store.get(key)?.trustedSenders).toEqual(['ben@example.org']);

    await save('mia@example.org', { settingsSyncDisabled: true, trustedSenders: ['ben@example.org'], templates, settingsModifiedAt: { trustedSenders: 5, settingsSyncDisabled: 9 } });
    const off = { settingsSyncDisabled: true, explicitSettings: ['settingsSyncDisabled'], settingsModifiedAt: { settingsSyncDisabled: 9 } };
    expect(store.get(key)).toEqual(off);

    await save('mia@example.org', { settingsSyncDisabled: false, trustedSenders: ['ben@example.org'], settingsModifiedAt: { trustedSenders: 12 } });
    expect(store.get(key)).toEqual(off);

    await save('mia@example.org', { settingsSyncDisabled: false, trustedSenders: ['ben@example.org'], settingsModifiedAt: { trustedSenders: 12, settingsSyncDisabled: 20 } });
    expect(store.get(key)).toMatchObject({ settingsSyncDisabled: false, trustedSenders: ['ben@example.org'] });
  });
});

// Every push carries the pushing tab's whole template list. The route used to
// store it as is, so a tab or device that had not loaded since another one
// added a template wiped that template for everyone. Templates are now merged
// into the stored blob.
const USER = 'alice@example.org';
const KEY = `${USER}|${SERVER}`;

function template(id: string, updatedAt = '2026-10-01T00:00:00.000Z') {
  return { id, name: id, subject: '', body: '', isHTML: false, category: '', isFavorite: false, createdAt: updatedAt, updatedAt };
}

async function push(settings: Record<string, unknown>) {
  const { POST } = await import('@/app/api/settings/route');
  const res = await POST(new NextRequest('https://webmail.example/api/settings', {
    method: 'POST',
    headers: { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' },
    body: JSON.stringify({ username: USER, serverUrl: SERVER, settings }),
  }));
  expect(res.status).toBe(200);
  return store.get(KEY)!;
}

function ids(saved: Record<string, unknown>) {
  return (saved.templates as { id: string }[]).map((t) => t.id).sort();
}

describe('settings route merging into the stored blob', () => {
  beforeEach(() => {
    session.username = USER;
    return signIn({ username: USER });
  });

  describe('settings route merges templates into the stored blob', () => {
    it('still removes a template the pushing client deleted', async () => {
      store.set(KEY, { templates: [template('a'), template('b')], deletedTemplateIds: {} });

      const saved = await push({ templates: [template('a')], deletedTemplateIds: { b: new Date().toISOString() } });

      expect(ids(saved)).toEqual(['a']);
      expect(Object.keys(saved.deletedTemplateIds as object)).toEqual(['b']);
    });

    it('takes the newer edit of the same template', async () => {
      store.set(KEY, { templates: [{ ...template('a', '2026-10-02T00:00:00.000Z'), name: 'newer' }], deletedTemplateIds: {} });

      const saved = await push({ templates: [{ ...template('a'), name: 'older' }], deletedTemplateIds: {} });

      expect((saved.templates as { name: string }[])[0].name).toBe('newer');
    });

    it('keeps stored templates when a push carries none', async () => {
      store.set(KEY, { templates: [template('a')], deletedTemplateIds: {} });

      const saved = await push({ theme: 'dark' });

      expect(ids(saved)).toEqual(['a']);
    });
  });

  describe('settings route keeps the setting changed last (per-setting stamps)', () => {
    it('keeps a setting another device changed after the pushing one', async () => {
      store.set(KEY, {
        theme: 'dark', density: 'compact', explicitSettings: ['density'],
        settingsModifiedAt: { theme: 1_000, density: 3_000 },
      });

      // A tab that has been open since before the density change pushes its theme.
      const saved = await push({
        theme: 'light', density: 'regular', explicitSettings: [],
        settingsModifiedAt: { theme: 2_000, density: 500 },
      });

      expect(saved.theme).toBe('light');
      expect(saved.density).toBe('compact');
      expect(saved.explicitSettings).toEqual(['density']);
      expect(saved.settingsModifiedAt).toEqual({ theme: 2_000, density: 3_000 });
    });

    it('takes a push without stamps as before', async () => {
      store.set(KEY, { theme: 'dark', density: 'compact', settingsModifiedAt: { theme: 1_000, density: 3_000 } });

      const saved = await push({ theme: 'light', density: 'compact' });

      expect(saved.theme).toBe('light');
      expect(saved.density).toBe('compact');
      // The changed setting's time is no longer known.
      expect(saved.settingsModifiedAt).toEqual({ density: 3_000 });
    });
  });
});
