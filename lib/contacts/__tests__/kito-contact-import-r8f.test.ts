import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kitoContactBatches, kitoSendContacts, kitoWaitForServer, KITO_CONTACT_BATCH } from '../kito-contact-import';
import { JMAPClient } from '@/lib/jmap/client';
import { RateLimitError } from '@/lib/jmap/core/errors';
import { useContactStore } from '@/stores/contact-store';
import type { AddressBook, ContactCard } from '@/lib/jmap/types';

// kitomail (r8f): an import's contacts go many at a time, wait when the server asks to, and one the
// server can't take leaves the others in.

type Card = Partial<ContactCard>;
const cards = (count: number, extra: object = {}): ContactCard[] => Array.from({ length: count }, (_, i) => (
  { id: `f${i}`, addressBookIds: {}, name: { full: `n${i}` }, ...extra } as unknown as ContactCard));
const nameOf = (card: Card) => (card.name as { full?: string }).full!;

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function client(createContacts: (batch: Card[]) => Promise<Array<ContactCard | null>>) {
  return {
    createContact: vi.fn(), createContacts: vi.fn(createContacts), getMaxObjectsInSet: () => 500,
    getAddressBooks: vi.fn(async () => [{ id: 'other' }, { id: 'mine', isDefault: true }] as AddressBook[]),
  };
}
const takes = async (batch: Card[]) => batch.map((card) => ({ ...card, id: `s-${nameOf(card)}` }) as ContactCard);

describe('sending an import\'s contacts (kitomail r8f)', () => {
  it('cuts them by number and by size', () => {
    expect(kitoContactBatches(cards(120), 50).map((b) => b.length)).toEqual([50, 50, 20]);
    expect(kitoContactBatches(cards(4, { notes: 'x'.repeat(400) }), 50, 1000).map((b) => b.length)).toEqual([2, 2]);
    // One larger than a request is meant to be still goes, alone.
    expect(kitoContactBatches(cards(2, { notes: 'x'.repeat(2000) }), 50, 1000).map((b) => b.length)).toEqual([1, 1]);
  });

  it('asks for the default book once and tells how far it is', async () => {
    const server = client(takes);
    const into: ContactCard[] = [];
    const onDone = vi.fn();
    await kitoSendContacts({ client: server, cards: cards(120), onIn: (c) => into.push(...c), onDone });
    expect(server.getAddressBooks).toHaveBeenCalledTimes(1);
    expect(server.createContacts).toHaveBeenCalledTimes(3);
    expect(into).toHaveLength(120);
    expect(into[0].addressBookIds).toEqual({ mine: true });
    expect(onDone.mock.calls.map((c) => c[0])).toEqual([KITO_CONTACT_BATCH, 100, 120]);
  });

  it('waits as long as the server asks and sends the same contacts again', async () => {
    vi.useFakeTimers();
    let asked = 0;
    const server = client(async (batch) => {
      if (++asked === 2) throw new RateLimitError(16_000);
      return takes(batch);
    });
    const into: string[] = [];
    const run = kitoSendContacts({ client: server, cards: cards(100), onIn: (c) => into.push(...c.map(nameOf)) });
    await vi.advanceTimersByTimeAsync(15_900);
    expect(into).toHaveLength(50);
    await vi.advanceTimersByTimeAsync(200);
    await run;
    expect(new Set(into).size).toBe(100);
    expect(into).toHaveLength(100);
  });

  it('stops waiting when the import is cancelled', async () => {
    const abort = new AbortController();
    const server = client(async () => { setTimeout(() => abort.abort(), 5); throw new RateLimitError(60_000); });
    const onIn = vi.fn();
    await kitoSendContacts({ client: server, cards: cards(60), onIn, signal: abort.signal });
    expect(onIn).not.toHaveBeenCalled();
    expect(server.createContacts).toHaveBeenCalledTimes(1);
  });

  it('halves a request the server refuses as a whole until the one contact is alone', async () => {
    const server = client(async (batch) => {
      if (batch.some((card) => nameOf(card) === 'n37')) throw new Error('invalidArguments');
      return takes(batch);
    });
    const into: string[] = [];
    const onDone = vi.fn();
    await kitoSendContacts({ client: server, cards: cards(80), onIn: (c) => into.push(...c.map(nameOf)), onDone });
    expect(into).toHaveLength(79);
    expect(into).not.toContain('n37');
    expect(onDone).toHaveBeenLastCalledWith(80);
  });

  it('does not send a whole address book one by one when the server takes nothing', async () => {
    const server = client(async () => { throw new Error('Request failed: 500'); });
    await expect(kitoSendContacts({ client: server, cards: cards(1833), onIn: vi.fn() })).rejects.toThrow('500');
    expect(server.createContacts.mock.calls.length).toBeLessThan(60);
  });

  it('ends when the server is gone', async () => {
    const server = client(async () => { throw new TypeError('Failed to fetch'); });
    await expect(kitoSendContacts({ client: server, cards: cards(200), onIn: vi.fn() })).rejects.toThrow('Failed to fetch');
    expect(server.createContacts).toHaveBeenCalledTimes(1);
  });

  it('waits for any other request too', async () => {
    vi.useFakeTimers();
    let n = 0;
    const run = kitoWaitForServer(async () => { if (++n < 3) throw new RateLimitError(2000); return 'in'; });
    await vi.advanceTimersByTimeAsync(4100);
    expect(await run).toBe('in');
  });
});

/** The mail server with its limit of requests a minute, down to what goes over the wire. */
function server({ limit = 1000, refuse = '' } = {}) {
  let requests = 0;
  let most = 0;
  let inWindow = 0;
  let next = 0;
  const methods: string[] = [];
  const stored = new Map<string, Record<string, unknown>>();
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
    requests++;
    if (++inWindow > limit) {
      inWindow = 0;
      return new Response('{}', { status: 429, headers: { 'Retry-After': '1' } });
    }
    const { methodCalls } = JSON.parse(init.body) as { methodCalls: [string, unknown, string][] };
    const methodResponses = methodCalls.map(([method, args, id]) => {
      methods.push(method);
      if (method === 'AddressBook/get') return [method, { list: [{ id: 'b', name: 'Book', isDefault: true }] }, id];
      if (method === 'ContactCard/set') {
        const created: Record<string, unknown> = {};
        const notCreated: Record<string, unknown> = {};
        const all = Object.entries((args as { create: Record<string, { name: { full: string } }> }).create);
        most = Math.max(most, all.length);
        for (const [key, card] of all) {
          if (card.name.full === refuse) { notCreated[key] = { type: 'invalidProperties' }; continue; }
          const made = `c${next++}`;
          stored.set(made, { ...card, id: made });
          created[key] = { id: made };
        }
        return [method, { created, notCreated }, id];
      }
      return [method, { list: (args as { ids: string[] }).ids.map((i) => stored.get(i)) }, id];
    });
    return new Response(JSON.stringify({ methodResponses }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
  const jmap = new JMAPClient('https://mail.example.org', 'a', 'b');
  Object.assign(jmap, {
    apiUrl: 'https://mail.example.org/jmap', accountId: 'a',
    session: { capabilities: {}, accounts: { a: { accountCapabilities: {} } }, primaryAccounts: { 'urn:ietf:params:jmap:contacts': 'a' } },
  });
  return { jmap, stored, methods, count: () => requests, most: () => most };
}

describe('the import against a server with a limit (kitomail r8f)', () => {
  const store = () => useContactStore.getState();
  beforeEach(() => useContactStore.setState({
    contacts: [], addressBooks: [{ id: 'b', name: 'Book', isDefault: true } as AddressBook], supportsSync: true, selectedContactIds: new Set(),
  }));

  it('brings in 1,833 contacts with a few requests, from Settings and from Contacts', async () => {
    for (const book of [undefined, 'b']) {
      useContactStore.setState({ contacts: [] });
      const { jmap, stored, count, most } = server();
      const seen: number[] = [];
      expect(await store().importContacts(jmap, cards(1833), book, undefined, (done) => seen.push(done))).toBe(1833);
      expect(stored.size).toBe(1833);
      expect(store().contacts).toHaveLength(1833);
      expect(count()).toBeLessThan(80);
      expect(most()).toBe(KITO_CONTACT_BATCH);
      expect(seen.at(-1)).toBe(1833);
      expect(seen.length).toBeGreaterThan(30);
      expect(store().contacts[0].addressBookIds).toEqual({ b: true });
    }
  });

  it('waits at the limit and brings in the rest, each one once', async () => {
    const { jmap, stored } = server({ limit: 7 });
    expect(await store().importContacts(jmap, cards(300))).toBe(300);
    expect(stored.size).toBe(300);
    expect(new Set(store().contacts.map((c) => c.id)).size).toBe(300);
  }, 20_000);

  it('counts one the server refused as missing', async () => {
    const { jmap } = server({ refuse: 'n3' });
    const onProgress = vi.fn();
    expect(await store().importContacts(jmap, cards(60), undefined, undefined, onProgress)).toBe(59);
    expect(onProgress).toHaveBeenLastCalledWith(60);
  });

  it('says how many are in when the connection breaks', async () => {
    const { jmap } = server();
    const real = globalThis.fetch;
    let n = 0;
    vi.stubGlobal('fetch', vi.fn((...args: Parameters<typeof fetch>) => (++n > 5 ? Promise.reject(new TypeError('Failed to fetch')) : real(...args))));
    const got = await store().importContacts(jmap, cards(300));
    expect(got).toBe(100);
    expect(store().contacts).toHaveLength(100);
  });
});
