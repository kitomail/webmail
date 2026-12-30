import { describe, it, expect } from 'vitest';
import { runImport, RATE_LIMIT_PAUSE_MS, type ImportProgress } from '@/lib/mail-import/engine';
import type { IJMAPClient, UploadedEmailImport } from '@/lib/jmap/client-interface';
import type { Mailbox } from '@/lib/jmap/types';

/**
 * kitomail (r8g): the server's request rate limit can hit the call that lists or creates a folder as
 * well as an upload. The import waits there too, instead of giving the message up.
 */
const mbox = (n: number) => Array.from({ length: n }, (_, i) =>
  `From a@example.org Tue May  5 10:00:00 2020\nSubject: m${i}\nDate: Tue, 5 May 2020 10:00:00 +0000\n\nbody ${i}\n\n`).join('');
const refused = (retryAfterMs?: number) => Object.assign(new Error('Rate limited'), { name: 'RateLimitError', retryAfterMs });
const box = (id: string, name: string, extra: Partial<Mailbox> = {}) => ({ id, name, sortOrder: 0, totalEmails: 0, unreadEmails: 0, totalThreads: 0, unreadThreads: 0, isSubscribed: true, myRights: {} as Mailbox['myRights'], ...extra }) as Mailbox;

function setup(refuse: { list?: number; create?: number; retryAfterMs?: number; error?: Error }) {
  let lists = 0; let creates = 0; let uploads = 0; let clock = Date.now();
  const imported: UploadedEmailImport[] = []; const created: string[] = []; const waits: number[] = []; const seen: ImportProgress[] = [];
  const client = {
    getAccountId: () => 'acc', getCapabilities: () => ({}), getMaxConcurrentRequests: () => 4, getMaxSizeUpload: () => 1000,
    getMailboxes: async () => { if (lists++ < (refuse.list ?? 0)) throw refused(refuse.retryAfterMs); return [box('inbox', 'Inbox', { role: 'inbox' }), box('target', 'Target')]; },
    createMailbox: async (name: string, parentId?: string) => { if (creates++ < (refuse.create ?? 0)) throw refuse.error ?? refused(refuse.retryAfterMs); created.push(name); return box(`new-${created.length}`, name, { parentId }); },
    uploadBlob: async (f: File) => ({ blobId: `b${uploads++}`, size: f.size, type: f.type }),
    importUploadedEmails: async (entries: UploadedEmailImport[]) => entries.map((e) => { imported.push(e); return { id: `e${imported.length}` }; }),
  } as unknown as IJMAPClient;
  const run = () => runImport({
    client, accountId: 'acc', targetMailboxId: 'target', keepFolders: true, scope: 's', resume: false, signal: new AbortController().signal,
    files: [{ file: new File([mbox(60)], 'mail.mbox', { lastModified: 1000 }), format: 'mbox', folder: ['Reise', '2020'] }],
    onProgress: (p) => { seen.push(p); }, now: () => clock, sleep: async (ms) => { waits.push(ms); clock += ms; }, reportEveryMs: 0,
  });
  return { run, imported, created, waits, seen };
}

describe('the request rate limit while a folder is made (r8g)', () => {
  it('waits as long as the server says and imports every message into one new folder', async () => {
    const s = setup({ create: 1, retryAfterMs: 9000 });
    const result = await s.run();
    expect(result).toMatchObject({ phase: 'done', imported: 60, failed: 0, foldersCreated: 2 });
    expect(s.created).toEqual(['Reise', '2020']);
    expect(new Set(s.imported.map((e) => Object.keys(e.mailboxIds)[0]))).toEqual(new Set(['new-2']));
    expect(Math.max(...s.waits)).toBe(9000);
    // Shown as a pause, without the numbers of the hourly upload limit.
    expect(s.seen.some((p) => p.phase === 'paused' && !!p.pausedUntil && p.quota === undefined)).toBe(true);
  });

  it('goes on after many refusals in a row, where ten used to stop the import', async () => {
    const result = await setup({ create: 30, retryAfterMs: 5000 }).run();
    expect(result).toMatchObject({ phase: 'done', imported: 60, failed: 0 });
  });

  it('waits when the list of folders is refused, and for 20 seconds when the server names no time', async () => {
    const s = setup({ list: 1 });
    expect(await s.run()).toMatchObject({ phase: 'done', imported: 60, failed: 0 });
    expect(Math.max(...s.waits)).toBe(RATE_LIMIT_PAUSE_MS);
  });

  it('still reports a folder the server does not want', async () => {
    const result = await setup({ create: 1000, error: new Error('Forbidden name') }).run();
    expect(result.phase).toBe('failed');
    expect(result.failures[0].reason).toBe('Forbidden name');
  });
});
