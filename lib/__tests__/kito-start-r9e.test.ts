import { afterEach, describe, expect, it, vi } from 'vitest';
import { isKitoJmapHere, kitoJmapBase, kitoJmapHereScript, kitoJmapOrigin } from '@/lib/kito-jmap-here';
import { JMAPClient } from '@/lib/jmap/client';

// kitomail (r9e, 01.01.2027): fewer waits before the first mail - the mail server is asked under
// the webmail's own address where the proxy answers there.

const SERVER = 'https://jmap.example.org';
const SESSION = {
  capabilities: { 'urn:ietf:params:jmap:core': {}, 'urn:ietf:params:jmap:mail': {} }, username: 'a@example.org',
  accounts: { x: { name: 'a@example.org', isPersonal: true, isReadOnly: false, accountCapabilities: { 'urn:ietf:params:jmap:mail': {} } } },
  primaryAccounts: { 'urn:ietf:params:jmap:mail': 'x' }, state: '1',
  apiUrl: 'https://mx.example.org/jmap/', downloadUrl: 'https://mx.example.org/jmap/download/{accountId}/{blobId}/{name}?accept={type}',
  uploadUrl: 'https://mx.example.org/jmap/upload/{accountId}/', eventSourceUrl: 'https://mx.example.org/jmap/eventsource/?types={types}&closeafter={closeafter}&ping={ping}',
};
const page = window as { __kitoJmapHere?: string };

afterEach(() => { delete page.__kitoJmapHere; vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('the mail server under the page’s address', () => {
  it('is off without the switch', () => {
    expect(kitoJmapHereScript(SERVER)).toBe('');
    expect(kitoJmapBase(SERVER)).toBe(SERVER);
    expect(kitoJmapOrigin(SERVER)).toBe(SERVER);
  });

  it('is told to the page with its first script', () => {
    vi.stubEnv('JMAP_SAME_ORIGIN', 'true');
    (0, eval)(kitoJmapHereScript(SERVER));
    expect(page.__kitoJmapHere).toBe(SERVER);
    expect(kitoJmapHereScript('https://example.org/"</script>')).toBe('');
    expect(kitoJmapHereScript('')).toBe('');
  });

  it('stands for the configured server alone', () => {
    page.__kitoJmapHere = `${SERVER}/`;
    expect(isKitoJmapHere(SERVER)).toBe(true);
    expect(kitoJmapBase(SERVER)).toBe(window.location.origin);
    expect(kitoJmapBase('https://other.example.net')).toBe('https://other.example.net');
    expect(kitoJmapBase(`${SERVER}/mail`)).toBe(`${SERVER}/mail`);
  });

  it('carries the session, the calls and the push; files stay at the server', async () => {
    page.__kitoJmapHere = SERVER;
    const calls: Array<[string, RequestInit | undefined]> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push([String(url), init]);
      return new Response(JSON.stringify(SESSION), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    const client = new JMAPClient(SERVER, 'a@example.org', 'secret');
    await client.connect();
    expect(calls[0][0]).toBe(`${window.location.origin}/.well-known/jmap`);
    // Without credentials the browser would open a second connection.
    expect(calls[0][1]?.credentials).toBeUndefined();
    expect(client.getServerUrl()).toBe(SERVER);
    expect(client.getEventSourceUrl()).toMatch(new RegExp(`^${window.location.origin}/jmap/eventsource/`));
    expect(client.getBlobDownloadUrl('b1', 'n.txt', 'text/plain')).toMatch(new RegExp(`^${SERVER}/jmap/download/`));
    client.disconnect();
  });
});
