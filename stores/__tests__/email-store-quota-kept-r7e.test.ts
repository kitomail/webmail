import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEmailStore } from '../email-store';
import { bumpStoreEpoch } from '@/lib/store-epoch';
import { JMAPClient } from '@/lib/jmap/client';
import type { IJMAPClient } from '@/lib/jmap/client-interface';

// kitomail (r7e, 22.12.2026): the storage bar stays in long sessions. A request that failed
// keeps the last known value; only an account without a quota shows none.

const known = { used: 270, total: 1000 };
const client = (getQuota: () => Promise<unknown>) => ({ getQuota, getAccountId: () => 'acc' }) as unknown as IJMAPClient;
const fetchQuota = (c: IJMAPClient) => useEmailStore.getState().fetchQuota(c);
const quota = () => useEmailStore.getState().quota;

beforeEach(() => { useEmailStore.setState({ quota: known } as never); });

describe('kitomail: the storage shown (r7e)', () => {
  it('stays when the request fails, changes with a new value, goes without a quota', async () => {
    await fetchQuota(client(async () => { throw new Error('offline'); }));
    expect(quota()).toEqual(known);
    await fetchQuota(client(async () => ({ used: 300, total: 1000 })));
    expect(quota()).toEqual({ used: 300, total: 1000 });
    await fetchQuota(client(async () => null));
    expect(quota()).toBeNull();
  });

  it('ignores an answer for the account left meanwhile', async () => {
    let answer!: (q: unknown) => void;
    const pending = fetchQuota(client(() => new Promise((resolve) => { answer = resolve; })));
    bumpStoreEpoch();
    answer({ used: 1, total: 2 });
    await pending;
    expect(quota()).toEqual(known);
  });
});

describe('kitomail: getQuota tells "none" from "failed" (r7e)', () => {
  function jmap(answer: () => Promise<unknown>, supported = true) {
    const c = new JMAPClient('https://jmap.example.org', 'anna@example.org', 'pw');
    vi.spyOn(c, 'supportsQuota').mockReturnValue(supported);
    vi.spyOn(c as unknown as { request: () => Promise<unknown> }, 'request').mockImplementation(answer);
    return c;
  }

  it('null without a quota, an error when the server refuses or does not answer', async () => {
    await expect(jmap(async () => ({}), false).getQuota()).resolves.toBeNull();
    await expect(jmap(async () => ({ methodResponses: [['Quota/get', { list: [] }, '0']] })).getQuota()).resolves.toBeNull();
    await expect(jmap(async () => ({ methodResponses: [['error', { type: 'serverFail' }, '0']] })).getQuota()).rejects.toThrow('Quota/get failed');
    await expect(jmap(async () => { throw new Error('offline'); }).getQuota()).rejects.toThrow('offline');
  });
});
