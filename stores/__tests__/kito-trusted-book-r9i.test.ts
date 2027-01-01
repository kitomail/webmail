import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { ContactCard } from '@/lib/jmap/types';
import { DEFAULT_POLICY } from '@/lib/admin/types';
import { usePolicyStore } from '../policy-store';
import { useSettingsStore } from '../settings-store';
import { TRUSTED_SENDERS_BOOK_NAME, useContactStore } from '../contact-store';

// kitomail (r9i, 02.01.2027): the "Trusted Senders" book is made, and a customer's list goes into
// it, only when the settings for everybody are in and leave it on. Late or missing, nothing moves.

let active: IJMAPClient | null = null;
vi.mock('../client-registry', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../client-registry')>()),
  getActiveClient: () => active,
}));

const card = (id: string, address: string): ContactCard => ({ id, addressBookIds: { book: true }, emails: { e0: { address } } }) as unknown as ContactCard;

function server(books: { id: string; name: string }[], cards: ContactCard[] = []) {
  const client = {
    supportsContacts: () => true,
    getAddressBooks: vi.fn(async () => books),
    createAddressBook: vi.fn(async (name: string) => { const made = { id: 'made', name }; books.push(made); return made; }),
    getContacts: vi.fn(async () => cards),
    createContact: vi.fn(async (c: Partial<ContactCard>) => ({ ...c, id: 'new' }) as ContactCard),
    updateContact: vi.fn(),
    deleteContact: vi.fn(),
    deleteAddressBook: vi.fn(),
  };
  return client;
}
type Server = ReturnType<typeof server>;
const load = (client: Server) => useContactStore.getState().loadTrustedSendersBook(client as unknown as IJMAPClient);
const writes = (client: Server) => [client.createAddressBook, client.createContact, client.updateContact, client.deleteContact, client.deleteAddressBook]
  .reduce((n, call) => n + call.mock.calls.length, 0);
const waited = () => new Promise((resolve) => setTimeout(resolve, 20));

const unknown = () => usePolicyStore.setState({ source: 'none', partial: false, loaded: false, policy: { ...DEFAULT_POLICY } });
const arrives = (restrictions: Record<string, { locked?: boolean; value?: unknown }> = {}) =>
  usePolicyStore.setState({ source: 'server', partial: false, loaded: true, policy: { ...DEFAULT_POLICY, restrictions } as never });

beforeEach(() => {
  useSettingsStore.getState().resetToDefaults();
  useSettingsStore.setState({ trustedSendersAddressBook: true, trustedSenders: ['shop@example.org'] });
  useContactStore.setState({ trustedSenderEmails: [], trustedSendersBookId: null, trustedSendersLoaded: false, trustedSendersLoading: false, trustedSendersBookUnavailable: false });
  unknown();
});

describe('the trusted senders book before the settings for everybody are in', () => {
  it('is not made, and the list stays and counts', async () => {
    const client = server([{ id: 'own', name: 'Contacts' }]);
    active = client as unknown as IJMAPClient;
    await load(client);
    expect(writes(client)).toBe(0);
    expect(useSettingsStore.getState().trustedSenders).toEqual(['shop@example.org']);
    expect(useSettingsStore.getState().isSenderTrusted('shop@example.org')).toBe(true);
    expect(useContactStore.getState()).toMatchObject({ trustedSendersLoaded: true, trustedSendersLoading: false, trustedSendersBookUnavailable: true });
  });

  it('is read where there is one, but the list does not move into it', async () => {
    const client = server([{ id: 'book', name: TRUSTED_SENDERS_BOOK_NAME }], [card('c1', 'news@example.org')]);
    active = client as unknown as IJMAPClient;
    await load(client);
    expect(writes(client)).toBe(0);
    expect(useSettingsStore.getState().trustedSenders).toEqual(['shop@example.org']);
    expect(useContactStore.getState().trustedSenderEmails).toEqual(['news@example.org']);
  });

  it('two books are not merged yet', async () => {
    const client = server([{ id: 'book', name: TRUSTED_SENDERS_BOOK_NAME }, { id: 'book2', name: TRUSTED_SENDERS_BOOK_NAME }]);
    active = client as unknown as IJMAPClient;
    await load(client);
    expect(writes(client)).toBe(0);
  });

  it.each([
    ['the copy from the last visit', () => usePolicyStore.setState({ source: 'cache', loaded: true })],
    ['the defaults after a failed request', () => usePolicyStore.setState({ source: 'fallback', loaded: true })],
    ['only the public part', () => usePolicyStore.setState({ source: 'server', partial: true, loaded: true })],
  ])('%s is not enough', async (_name, set) => {
    set();
    const client = server([]);
    active = client as unknown as IJMAPClient;
    await load(client);
    expect(writes(client)).toBe(0);
  });

  it('a sender trusted meanwhile goes on the list', async () => {
    const client = server([]);
    active = client as unknown as IJMAPClient;
    await useContactStore.getState().addToTrustedSendersBook(client as unknown as IJMAPClient, 'new@example.org');
    expect(writes(client)).toBe(0);
    expect(useSettingsStore.getState().trustedSenders).toEqual(['shop@example.org', 'new@example.org']);
  });
});

describe('once they are in', () => {
  it('switched off for everybody: never made, nothing moved', async () => {
    const client = server([{ id: 'book', name: TRUSTED_SENDERS_BOOK_NAME }]);
    active = client as unknown as IJMAPClient;
    await load(client);
    arrives({ trustedSendersAddressBook: { locked: true, value: false } });
    await waited();
    expect(writes(client)).toBe(0);
    expect(useSettingsStore.getState().trustedSenders).toEqual(['shop@example.org']);
  });

  it('switched off for everybody while this browser still says on: the same', async () => {
    arrives({ trustedSendersAddressBook: { locked: true, value: false } });
    const client = server([]);
    active = client as unknown as IJMAPClient;
    await load(client);
    expect(writes(client)).toBe(0);
  });

  it('left on: made then, with the list in it', async () => {
    const client = server([]);
    active = client as unknown as IJMAPClient;
    await load(client);
    expect(writes(client)).toBe(0);
    arrives();
    await vi.waitFor(() => expect(useContactStore.getState().trustedSendersBookId).toBe('made'));
    expect(client.createAddressBook).toHaveBeenCalledTimes(1);
    expect(client.createContact).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().trustedSenders).toEqual([]);
  });

  it('not for a login that is no longer on screen', async () => {
    const client = server([]);
    active = client as unknown as IJMAPClient;
    await load(client);
    active = server([]) as unknown as IJMAPClient;
    arrives();
    await waited();
    expect(writes(client)).toBe(0);
  });
});
