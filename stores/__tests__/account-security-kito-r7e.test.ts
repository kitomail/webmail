import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (r7e, 22.12.2026): the customer roles may not list API keys. The 2FA state and the
// app passwords show all the same, as the app no longer asks for keys it doesn't offer.

vi.mock('@/lib/stalwart/jmap-passthrough', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/stalwart/jmap-passthrough')>()),
  stalwartJmap: vi.fn(),
}));
vi.mock('@/stores/auth-store', () => ({
  useAuthStore: { getState: () => ({ client: { getAccountId: () => 'acc', hasAccountCapability: (cap: string) => cap === 'urn:stalwart:jmap' } }) },
}));

import { useAccountSecurityStore } from '../account-security-store';
import { stalwartJmap } from '@/lib/stalwart/jmap-passthrough';

const jmap = vi.mocked(stalwartJmap);

beforeEach(() => {
  jmap.mockReset();
  useAccountSecurityStore.setState({ otpEnabled: false, appPasswords: [], error: null });
  // As the server answers: a refused call comes back as "error", not under its own name.
  jmap.mockImplementation(async (calls) => (calls as [string, unknown, string][]).map(([method, , id]) => {
    if (method.startsWith('x:ApiKey/')) return ['error', { type: 'forbidden' }, id];
    if (method === 'x:AccountPassword/get') return [method, { list: [{ otpAuth: { otpUrl: 'otpauth://totp/x' } }] }, id];
    if (method === 'x:AppPassword/query') return [method, { ids: ['p1'] }, id];
    return [method, { list: [{ id: 'p1', description: 'Thunderbird', createdAt: '2026-12-01T00:00:00Z' }] }, id];
  }) as never);
});

describe('kitomail: security page without API keys (r7e)', () => {
  it('shows 2FA and the app passwords', async () => {
    await useAccountSecurityStore.getState().fetchAuthInfo();
    const state = useAccountSecurityStore.getState();
    expect(state.otpEnabled).toBe(true);
    expect(state.appPasswords.map((p) => p.description)).toEqual(['Thunderbird']);
    expect(state.error).toBeNull();
  });

  it('never asks for API keys', async () => {
    await useAccountSecurityStore.getState().fetchAuthInfo();
    expect(JSON.stringify(jmap.mock.calls)).not.toContain('ApiKey');
  });
});
