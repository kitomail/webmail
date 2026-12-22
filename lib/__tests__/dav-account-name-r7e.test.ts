import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (r7e, 22.12.2026): /dav/ wants the full address, also for a short-name sign-in.

const fetchIdentity = vi.hoisted(() => vi.fn());
vi.mock('@/lib/auth/verify-jmap-auth', () => ({ fetchJmapSessionIdentity: fetchIdentity }));

import { davAccountName } from '@/lib/stalwart/dav-account-name';

const creds = (username: string, accountName = username) => ({ serverUrl: 'https://mail.example.org', authHeader: 'Basic x', username, accountName, trusted: true });

beforeEach(() => { fetchIdentity.mockReset(); });

describe('kitomail: davAccountName (r7e)', () => {
  it('a full address goes out as it is, without asking', async () => {
    expect(await davAccountName(creds('anna@example.org'))).toBe('anna@example.org');
    expect(await davAccountName(creds('anna', 'anna@example.org'))).toBe('anna@example.org');
    expect(fetchIdentity).not.toHaveBeenCalled();
  });

  it("a short name becomes the address the server's session names", async () => {
    fetchIdentity.mockResolvedValue({ serverUrl: '', addresses: ['anna@example.org'] });
    expect(await davAccountName(creds('Anna'), '192.0.2.1')).toBe('anna@example.org');
    expect(fetchIdentity).toHaveBeenCalledWith('https://mail.example.org', 'Basic x', { trusted: true, clientIp: '192.0.2.1' });
  });

  it('stays as it is when the server cannot be asked or names no address', async () => {
    fetchIdentity.mockRejectedValueOnce(new Error('offline'));
    expect(await davAccountName(creds('anna'))).toBe('anna');
    fetchIdentity.mockResolvedValueOnce({ serverUrl: '', addresses: ['anna'] });
    expect(await davAccountName(creds('anna'))).toBe('anna');
  });
});
