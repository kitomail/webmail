import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useContactStore } from '../contact-store';
import type { AddressBook, ContactCard } from '@/lib/jmap/types';
import type { IJMAPClient } from '@/lib/jmap/client-interface';

// kitomail r4t: the import tells how many cards are done, after each one,
// a failed card included, so the bar reaches its end.

const books: AddressBook[] = [{ id: 'ab-1', name: 'Personal', isDefault: true } as AddressBook];
const card = (id: string): ContactCard => ({ id, addressBookIds: {}, name: { full: id } } as unknown as ContactCard);

beforeEach(() => {
  useContactStore.setState({ contacts: [], addressBooks: books, supportsSync: true, selectedContactIds: new Set() });
});

describe('contact import progress (r4t)', () => {
  it('reports each card as done, also one the server refused', async () => {
    let n = 0;
    const client = {
      getContactsAccountId: vi.fn(() => 'acct'),
      createContact: vi.fn(async (c: Partial<ContactCard>) => {
        n++;
        if (n === 2) throw new Error('refused');
        return { ...c, id: `new-${n}` } as ContactCard;
      }),
    } as unknown as IJMAPClient;
    const onProgress = vi.fn();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const imported = await useContactStore.getState().importContacts(client, [card('a'), card('b'), card('c')], undefined, undefined, onProgress);
    expect(imported).toBe(2);
    expect(onProgress.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it('stops before the next card once cancelled; the cards already in stay (r4u)', async () => {
    const abort = new AbortController();
    let n = 0;
    const client = {
      getContactsAccountId: vi.fn(() => 'acct'),
      createContact: vi.fn(async (c: Partial<ContactCard>) => {
        n++;
        if (n === 2) abort.abort();
        return { ...c, id: `new-${n}` } as ContactCard;
      }),
    } as unknown as IJMAPClient;
    const imported = await useContactStore.getState().importContacts(client, [card('a'), card('b'), card('c')], undefined, undefined, undefined, abort.signal);
    expect(imported).toBe(2);
    expect(useContactStore.getState().contacts).toHaveLength(2);
  });
});
