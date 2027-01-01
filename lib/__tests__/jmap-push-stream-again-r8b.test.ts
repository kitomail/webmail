import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JMAPClient } from '../jmap/client';

// kitomail (r8b, as in Bulwark 1.23.0): a push stream that did not open once left the app polling
// every three seconds until it was started anew. Now it is tried again, and the poll stops with it.
const SERVER = 'https://mail.example.test';
const session = {
  username: 'alice@example.test',
  apiUrl: `${SERVER}/jmap/`,
  downloadUrl: `${SERVER}/jmap/download/{accountId}/{blobId}/{name}?accept={type}`,
  uploadUrl: `${SERVER}/jmap/upload/{accountId}/`,
  eventSourceUrl: `${SERVER}/jmap/eventsource/?types={types}&closeafter={closeafter}&ping={ping}`,
  primaryAccounts: { 'urn:ietf:params:jmap:mail': 'A0' },
  accounts: { A0: { name: 'alice@example.test', isPersonal: true, accountCapabilities: { 'urn:ietf:params:jmap:mail': {} } } },
  capabilities: { 'urn:ietf:params:jmap:core': { maxCallsInRequest: 16 } },
};

let opened = 0;
let polls = 0;
/** Streams that opened and stay open. */
let held = 0;
let answer: () => Promise<Response>;
let client: JMAPClient | null = null;
let clients: JMAPClient[] = [];

async function start() {
  client = new JMAPClient(SERVER, 'alice@example.test', 'pw');
  clients.push(client);
  await client.connect();
  client.setupPushNotifications();
}
const pass = async (seconds: number) => { await vi.advanceTimersByTimeAsync(seconds * 1000); };

beforeEach(() => {
  opened = 0;
  polls = 0;
  held = 0;
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (String(url).endsWith('/.well-known/jmap')) return new Response(JSON.stringify(session), { status: 200 });
    if (String(url).includes('/eventsource/')) { opened += 1; if (answer === stream) { held += 1; init.signal?.addEventListener('abort', () => { held -= 1; }, { once: true }); } return answer(); }
    const calls = JSON.parse(String(init.body)).methodCalls as [string, { accountId?: string }, string][];
    if (calls.some(([name]) => name === 'Mailbox/get')) polls += 1;
    return new Response(JSON.stringify({ methodResponses: calls.map(([name, args, id]) => [name, { ...args, state: 's', list: [] }, id]) }), { status: 200 });
  }));
});
afterEach(() => {
  for (const each of clients) each.disconnect();
  clients = [];
  client = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const stream = () => Promise.resolve(new Response(new ReadableStream<Uint8Array>({ start() {} }), { status: 200 }));

describe('a push stream that does not open (kitomail r8b)', () => {
  it('is tried again, and the poll stops once it is there', async () => {
    answer = () => Promise.resolve(new Response('', { status: 502 }));
    await start();
    await pass(1);
    expect(opened).toBe(1);
    answer = stream;
    await pass(4);
    expect(opened).toBe(2);
    polls = 0;
    await pass(30);
    expect(polls).toBe(0);
  });

  it('is tried less and less often while it keeps failing, with the poll standing in', async () => {
    answer = () => Promise.resolve(new Response('', { status: 502 }));
    await start();
    await pass(60);
    // 3, 6, 12 and 24 seconds apart.
    expect(opened).toBe(5);
    expect(polls).toBeGreaterThan(15);
  });

  it('leaves six logins with two streams and the slow poll after one bad moment of the server', async () => {
    answer = () => Promise.resolve(new Response('', { status: 502 }));
    for (let i = 0; i < 6; i++) await start();
    await pass(20);
    polls = 0;
    await pass(30);
    // Every login stands in with its own poll: 6 x 10 in 30 seconds.
    expect(polls).toBeGreaterThan(50);
    answer = stream;
    await pass(300);
    expect(held).toBe(2);
    polls = 0;
    await pass(60);
    // Four logins wait for a stream and ask every 20 seconds.
    expect(polls).toBeLessThanOrEqual(12);
  });

  it('is not tried again after signing out', async () => {
    answer = () => Promise.resolve(new Response('', { status: 502 }));
    await start();
    await pass(1);
    client!.disconnect();
    await pass(60);
    expect(opened).toBe(1);
  });
});
