import type { IJMAPClient } from '@/lib/jmap/client-interface';
import { isNetworkFailure } from '@/lib/jmap/core/interceptor';
import type { ContactCard } from '@/lib/jmap/types';

/**
 * kitomail (r8f, 27.12.2026): how an import's contacts get to the server.
 *
 * One request for each contact, and another two around it, ran into the server's limit of requests
 * a minute: of 1,833 contacts 333 went in, every one after that failed at once, and the import
 * called itself done. Now they go many at a time, and when the server says "too many requests" the
 * import waits for as long as it asks and goes on, as the mail import does.
 */

/** Contacts in one request. The bar moves this often, and a refused request costs no more than this. */
export const KITO_CONTACT_BATCH = 50;
/** Characters in one request: photos make cards large, and a request has 30 seconds. */
export const KITO_CONTACT_BATCH_SIZE = 1_000_000;
/** Waits in a row without a single contact going in, after which the import gives up. */
const MAX_WAITS = 20;
/** Requests in a row the server refuses for one contact alone: then it isn't the contact. */
const MAX_REFUSALS = 20;

/** Waits; ends at once when the import is stopped. */
function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const end = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', end);
      resolve();
    };
    const timer = setTimeout(end, ms);
    signal?.addEventListener('abort', end);
  });
}

/** How long the server wants no requests, or null when that isn't what went wrong. */
function waitAsked(error: unknown): number | null {
  if ((error as { name?: string } | null)?.name !== 'RateLimitError') return null;
  const ms = (error as { retryAfterMs?: number }).retryAfterMs;
  return Math.min(120_000, Math.max(1000, ms ?? 60_000));
}

/** Runs `request` again after the wait the server asks for. Null when the import was stopped meanwhile. */
export async function kitoWaitForServer<T>(request: () => Promise<T>, signal?: AbortSignal): Promise<T | null> {
  for (let waits = 0; ; waits++) {
    if (signal?.aborted) return null;
    try {
      return await request();
    } catch (error) {
      const ms = waitAsked(error);
      if (ms === null || waits >= MAX_WAITS) throw error;
      await pause(ms, signal);
    }
  }
}

/** The server can't be reached, or takes nothing more from this login: the next contact would fail too. */
export function kitoServerIsOver(error: unknown): boolean {
  const name = (error as { name?: string } | null)?.name;
  return isNetworkFailure(error) || waitAsked(error) !== null
    || name === 'AccountUnavailableError' || name === 'CredentialsRefusedError';
}

/** Cuts the contacts into requests, by number and by size. */
export function kitoContactBatches<T>(cards: T[], most: number, size = KITO_CONTACT_BATCH_SIZE): T[][] {
  const batches: T[][] = [];
  let batch: T[] = [];
  let length = 0;
  for (const card of cards) {
    const own = JSON.stringify(card).length;
    if (batch.length > 0 && (batch.length >= most || length + own > size)) {
      batches.push(batch);
      batch = [];
      length = 0;
    }
    batch.push(card);
    length += own;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

/**
 * Sends the contacts, and hands on those that are in, batch by batch. A batch the server refuses as
 * a whole is halved until the contact it can't take is alone; that one is left out and the others
 * go in. Throws when the server is gone; what is in stays, and `onIn` has heard of it.
 */
export async function kitoSendContacts({ client, cards, into, onIn, onDone, onRefused, signal }: {
  client: Pick<IJMAPClient, 'createContact' | 'createContacts' | 'getAddressBooks' | 'getMaxObjectsInSet'>;
  cards: Partial<ContactCard>[];
  /** The account of the book chosen; the login's own without one. */
  into?: { accountId?: string };
  onIn: (created: ContactCard[]) => void;
  onDone?: (done: number) => void;
  /** Hears why a contact was left out, when the import goes on without it. */
  onRefused?: (error: unknown) => void;
  signal?: AbortSignal;
}): Promise<void> {
  let done = 0;
  let refusals = 0;
  const through = (count: number) => {
    done += count;
    onDone?.(done);
  };

  // A client without the call for many (the demo, a test): one at a time.
  if (!client.createContacts) {
    for (const card of cards) {
      if (signal?.aborted) return;
      let created: ContactCard | null = null;
      try {
        created = await kitoWaitForServer(() => client.createContact(card, ...(into ? [into.accountId] as const : [])), signal);
        if (created === null) return;
      } catch (error) {
        console.error('Failed to import contact:', error);
        if (kitoServerIsOver(error)) throw error;
        onRefused?.(error);
      }
      if (created) onIn([created]);
      through(1);
    }
    return;
  }

  // The book for contacts that name none, asked for once instead of with every contact.
  let ready = cards;
  const without = (card: Partial<ContactCard>) => !card.addressBookIds || Object.keys(card.addressBookIds).length === 0;
  if (cards.some(without)) {
    const books = await kitoWaitForServer(() => client.getAddressBooks({ throwOnError: true }), signal);
    if (books === null) return;
    const book = books.find((b) => b.isDefault) ?? books[0];
    if (book) ready = cards.map((card) => (without(card) ? { ...card, addressBookIds: { [book.id]: true } } : card));
  }

  const send = async (batch: Partial<ContactCard>[]): Promise<void> => {
    if (signal?.aborted) return;
    let answers: Array<ContactCard | null> = [];
    try {
      const got = await kitoWaitForServer(() => client.createContacts!(batch, into?.accountId), signal);
      if (got === null) return;
      answers = got;
      refusals = 0;
    } catch (error) {
      if (kitoServerIsOver(error)) throw error;
      if (batch.length > 1) {
        const half = Math.ceil(batch.length / 2);
        await send(batch.slice(0, half));
        await send(batch.slice(half));
        return;
      }
      console.error('Failed to import contact:', error);
      if (++refusals >= MAX_REFUSALS) throw error;
      onRefused?.(error);
    }
    const created = answers.filter((answer): answer is ContactCard => answer !== null);
    if (created.length > 0) onIn(created);
    through(batch.length);
  };
  const most = Math.max(1, Math.min(KITO_CONTACT_BATCH, client.getMaxObjectsInSet?.() || KITO_CONTACT_BATCH));
  for (const batch of kitoContactBatches(ready, most)) {
    if (signal?.aborted) return;
    await send(batch);
  }
}
