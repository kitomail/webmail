import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

// kitomail r7a (21.12.2026): the app never asks /api/admin/auth whether a login is a
// Stalwart admin; the public site answers 403 there, the console is reached by tunnel.

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('@/lib/browser-navigation', () => ({ apiFetch }));

import { useStalwartAdmin } from '../use-stalwart-admin';
import { useAccountStore } from '@/stores/account-store';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';

describe('admin probe (r7a)', () => {
  it('is off for kitomail', () => {
    expect(KITOMAIL_FEATURES.adminProbe).toBe(false);
  });

  it('asks nothing for any connected login and shows no shield', () => {
    useAccountStore.setState({
      accounts: [0, 1, 2, 3, 4].map((slot) => ({
        id: `a${slot}`, label: `a${slot}`, serverUrl: 'https://mail.example.com', username: `a${slot}`, authMode: 'basic' as const,
        cookieSlot: slot, rememberMe: true, displayName: `a${slot}`, email: `a${slot}`, avatarColor: '#000',
        lastLoginAt: 0, isConnected: true, hasError: false, isDefault: slot === 0,
      })),
    } as never);
    const { result } = renderHook(() => useStalwartAdmin());
    expect(result.current).toBe(false);
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
