import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail: "Add account" opened from Settings › Account: Cancel goes back to that page, not
// to the mail. From anywhere else Cancel still goes to the mail. The target is fixed; a path
// in the address is never followed.

const search = vi.hoisted(() => ({ value: '' }));
const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en' }),
  useSearchParams: () => new URLSearchParams(search.value),
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/login',
}));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/login',
  Link: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock('@/hooks/use-config', () => ({
  useConfig: () => ({
    appName: 'Webmail',
    isLoading: false,
    error: null,
    jmapServerUrl: 'https://mail.test',
    jmapServers: [],
    oauthEnabled: false,
    oauthOnly: false,
    allowCustomJmapEndpoint: false,
    loginShowHeading: true,
    loginShowSubtitle: true,
  }),
}));

const { default: LoginPage } = await import('../page');

beforeEach(() => {
  push.mockClear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
});

const cancel = async () => screen.findByRole('button', { name: 'cancel' }, { timeout: 10000 });

describe('Cancel when adding an account', () => {
  it('goes back to Settings › Account when it came from there', async () => {
    search.value = 'mode=add-account&return=settings';
    render(<LoginPage />);
    fireEvent.click(await cancel());
    expect(push).toHaveBeenCalledWith('/settings/account');
  }, 30_000);

  it('goes to the mail from anywhere else', async () => {
    search.value = 'mode=add-account';
    render(<LoginPage />);
    fireEvent.click(await cancel());
    expect(push).toHaveBeenCalledWith('/');
  }, 30_000);

  it('never follows a path from the address', async () => {
    search.value = 'mode=add-account&return=https://evil.test';
    render(<LoginPage />);
    fireEvent.click(await cancel());
    expect(push).toHaveBeenCalledWith('/');
  }, 30_000);
});
