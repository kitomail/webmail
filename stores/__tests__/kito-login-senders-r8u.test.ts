import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { ContactCard, Email } from '@/lib/jmap/types';
import { clearAllStores } from '@/lib/account-state-manager';
import { useAccountStore } from '../account-store';
import { useAuthStore } from '../auth-store';
import { TRUSTED_SENDERS_BOOK_NAME, useContactStore } from '../contact-store';
import { settleSettingsLoad } from '../settings-owner';
import { useSettingsStore } from '../settings-store';
import { usePolicyStore } from '@/stores/policy-store';

// kitomail r8u (29.12.2026): two accounts in one browser. After an account was added or switched
// to, the "To" field offered the people the account before had written to, and pictures loaded
// for senders only that one trusts. What the store holds of senders belongs to one login.

const mailTo = (address: string) => ({ id: `m-${address}`, to: [{ name: '', email: address }], cc: [] }) as unknown as Email;
const card = (address: string): ContactCard => ({ id: `c-${address}`, addressBookIds: { book: true }, emails: { e: { address } } }) as unknown as ContactCard;

/** A login's mail server; `hold` keeps its answers back until they are let go. */
function login(name: string, wroteTo: string[], trusts: string[] = []) {
  let letGo = () => {};
  let gate: Promise<void> = Promise.resolve();
  const cards = trusts.map(card);
  const client = {
    name,
    supportsContacts: () => true,
    getAccountId: () => name,
    getEmails: vi.fn(async () => { await gate; return { emails: wroteTo.map(mailTo), hasMore: false, total: wroteTo.length }; }),
    getMailboxes: vi.fn(async () => [{ id: `sent-${name}`, role: 'sent' }]),
    searchSentRecipients: vi.fn(async () => wroteTo.map((email) => ({ name: '', email }))),
    getAddressBooks: vi.fn(async () => { await gate; return [{ id: `book-${name}`, name: TRUSTED_SENDERS_BOOK_NAME }]; }),
    createAddressBook: vi.fn(),
    getContacts: vi.fn(async () => [...cards]),
    createContact: vi.fn(async (c: Partial<ContactCard>) => ({ ...c, id: 'new' })),
    deleteContact: vi.fn(),
  };
  return {
    client: client as unknown as IJMAPClient & typeof client,
    hold: () => { gate = new Promise<void>((go) => { letGo = go; }); },
    letGo: () => letGo(),
  };
}

const contacts = () => useContactStore.getState();
const suggested = (query: string) => contacts().getAutocomplete(query).map((s) => s.email);
const show = (client: IJMAPClient | null) => useAuthStore.setState({ client });

beforeEach(() => {
  // kitomail (r9i): the settings for everybody are in (lib/contacts/kito-trusted-book.ts).
  usePolicyStore.setState({ source: 'server', partial: false });
  show(null);
  clearAllStores();
  useSettingsStore.getState().resetToDefaults();
  useAccountStore.setState({ accounts: [], activeAccountId: null });
  localStorage.clear();
});

describe('people written to', () => {
  it('account 2 is not offered whom account 1 wrote to, and reads its own', async () => {
    const one = login('one', ['anna@example.org']);
    const two = login('two', []);
    show(one.client);
    await contacts().loadRecentRecipients(one.client, 'sent');
    expect(suggested('ann')).toEqual(['anna@example.org']);

    clearAllStores();
    show(two.client);
    expect(suggested('ann')).toEqual([]);
    expect(contacts().sentMailboxId).toBeNull();
    // Both accounts can have the same folder id.
    await contacts().loadRecentRecipients(two.client, 'sent');
    expect(two.client.getEmails).toHaveBeenCalledTimes(1);
    expect(suggested('ann')).toEqual([]);

    clearAllStores();
    show(one.client);
    await contacts().loadRecentRecipients(one.client, 'sent');
    expect(suggested('ann')).toEqual(['anna@example.org']);
  });

  it('a late answer for account 1 does not land in account 2', async () => {
    const one = login('one', ['anna@example.org']);
    const two = login('two', ['ben@example.org']);
    show(one.client);
    one.hold();
    const late = contacts().loadRecentRecipients(one.client, 'sent');
    clearAllStores();
    show(two.client);
    const own = contacts().loadRecentRecipients(two.client, 'sent');
    one.letGo();
    await Promise.all([late, own]);
    expect(contacts().recentRecipients.map((r) => r.email)).toEqual(['ben@example.org']);
  });

  it('what account 1 read again while account 2 was being added goes with the change', async () => {
    const one = login('one', ['anna@example.org'], ['shop@example.org']);
    const two = login('two', []);
    show(one.client);
    clearAllStores();
    // The page still shows account 1 and asks with its client.
    await contacts().loadRecentRecipients(one.client, 'sent');
    await contacts().loadTrustedSendersBook(one.client);
    show(two.client);
    expect(suggested('ann')).toEqual([]);
    expect(contacts().recentRecipientsLoaded).toBe(false);
    expect(contacts().trustedSendersLoaded).toBe(false);
    expect(contacts().isTrustedAddressBookSender('shop@example.org')).toBe(false);
  });

  it('a composer left open by account 1 puts nothing into the list of account 2', async () => {
    const one = login('one', ['anna@example.org']);
    const two = login('two', []);
    show(two.client);
    await contacts().loadRecentRecipients(one.client, 'sent');
    expect(contacts().recentRecipients).toEqual([]);
    expect(one.client.getEmails).not.toHaveBeenCalled();
  });

  it('the search on the server asks the Sent folder of the account at hand, also before it was read', async () => {
    const one = login('one', ['anna@example.org']);
    const two = login('two', ['ben@example.org']);
    show(one.client);
    await contacts().loadRecentRecipients(one.client, 'sent-one');
    clearAllStores();
    show(two.client);
    await contacts().searchRecipients(two.client, 'ben');
    expect(two.client.searchSentRecipients).toHaveBeenCalledWith('ben', 'sent-two');
  });
});

describe('trusted senders', () => {
  it('account 2 does not trust whom only account 1 trusts, and loads its own book', async () => {
    const one = login('one', [], ['shop@example.org']);
    const two = login('two', [], ['verein@example.org']);
    show(one.client);
    await contacts().loadTrustedSendersBook(one.client);
    expect(contacts().isTrustedAddressBookSender('Shop <shop@example.org>')).toBe(true);

    clearAllStores();
    show(two.client);
    expect(contacts().isTrustedAddressBookSender('shop@example.org')).toBe(false);
    expect(contacts().trustedSendersLoaded).toBe(false);
    await contacts().loadTrustedSendersBook(two.client);
    expect(contacts().trustedSenderEmails).toEqual(['verein@example.org']);
    expect(contacts().trustedSendersBookId).toBe('book-two');
  });

  it('a late book of account 1 stays out of account 2', async () => {
    const one = login('one', [], ['shop@example.org']);
    const two = login('two', []);
    show(one.client);
    one.hold();
    const late = contacts().loadTrustedSendersBook(one.client);
    clearAllStores();
    show(two.client);
    await contacts().loadTrustedSendersBook(two.client);
    one.letGo();
    await late;
    expect(contacts().trustedSenderEmails).toEqual([]);
    expect(contacts().trustedSendersBookId).toBe('book-two');
  });

  it('the list kept on the device is not filed into the book of an account whose settings are not here yet', async () => {
    const two = login('two', []);
    useAccountStore.setState({ accounts: [{ id: 'one' }, { id: 'two' }], activeAccountId: 'two' } as never);
    localStorage.setItem('settings-sync-owner', 'one');
    useSettingsStore.setState({ trustedSenders: ['shop@example.org'] });
    show(two.client);
    await contacts().loadTrustedSendersBook(two.client);
    expect(two.client.createContact).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().trustedSenders).toEqual(['shop@example.org']);
  });

  it('and it goes in once the settings of the account are here', async () => {
    const two = login('two', []);
    useAccountStore.setState({ accounts: [{ id: 'two' }], activeAccountId: 'two' } as never);
    show(two.client);
    await contacts().loadTrustedSendersBook(two.client);
    useSettingsStore.setState({ trustedSenders: ['shop@example.org'] });
    localStorage.setItem('settings-sync-owner', 'two');
    settleSettingsLoad('two', 'copy');
    await vi.waitFor(() => expect(two.client.createContact).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(useSettingsStore.getState().trustedSenders).toEqual([]));
    expect(contacts().isTrustedAddressBookSender('shop@example.org')).toBe(true);
  });

  it('a reply sent from account 1 after the change files its sender in the book of account 1', async () => {
    const one = login('one', []);
    const two = login('two', []);
    show(two.client);
    await contacts().loadTrustedSendersBook(two.client);
    await contacts().addToTrustedSendersBook(one.client, 'Anna <anna@example.org>');
    expect(one.client.createContact).toHaveBeenCalledWith(expect.objectContaining({ addressBookIds: { 'book-one': true } }));
    expect(two.client.createContact).not.toHaveBeenCalled();
    expect(contacts().trustedSenderEmails).toEqual([]);
  });
});
