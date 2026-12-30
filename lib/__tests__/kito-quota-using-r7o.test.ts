import { describe, expect, it, vi } from 'vitest';
import { JMAPClient } from '@/lib/jmap/client';

// kitomail (r7o): Stalwart from 1.2.3 lists only the quota types whose capability the request
// names, and no quota without one; 1.2.1 lists them all, whatever is named.

const QUOTA = { id: 'a', resourceType: 'octets', scope: 'account', used: 1024, hardLimit: 1073741824 };
const ALL = ['Email', 'SieveScript', 'FileNode', 'CalendarEvent', 'ContactCard'];

const answers: Record<string, (using: string[]) => unknown[]> = {
  'Stalwart 1.2.1': () => [{ ...QUOTA, types: ALL }],
  'Stalwart 1.3.2': (using) => (using.includes('urn:ietf:params:jmap:mail') ? [{ ...QUOTA, types: ['Email'] }] : []),
};

describe('kitomail: the storage shown (r7o)', () => {
  it.each(Object.keys(answers))('shows on %s', async (version) => {
    const client = new JMAPClient('https://jmap.example.org', 'anna@example.org', 'pw');
    vi.spyOn(client, 'supportsQuota').mockReturnValue(true);
    vi.spyOn(client as unknown as { request: (c: unknown, using: string[]) => Promise<unknown> }, 'request')
      .mockImplementation(async (_calls, using) => ({ methodResponses: [['Quota/get', { list: answers[version](using) }, '0']] }));
    await expect(client.getQuota()).resolves.toEqual({ used: 1024, total: 1073741824 });
  });
});
