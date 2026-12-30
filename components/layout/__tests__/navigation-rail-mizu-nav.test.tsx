import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Mizu, r7c, 22.12.2026): in the design Mizu the phone's bottom bar floats and
// is always open. Shimo (any other design) keeps the fixed bar.

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, params?: Record<string, unknown>) =>
    key === 'name_unread' && params ? `${params.name}, ${params.count} unread` : key,
  useLocale: () => 'en',
}));
vi.mock('../account-switcher', () => ({ AccountSwitcher: () => null }));
vi.mock('@/components/plugins/plugin-slot', () => ({ PluginSlot: () => null }));
vi.mock('@/components/keyboard-shortcuts-modal', () => ({ KeyboardShortcutsModal: () => null }));
vi.mock('@/components/search/search-box', () => ({ SearchBox: () => null }));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ appName: 'Mail' }) }));
vi.mock('@/hooks/use-stalwart-admin', () => ({ useStalwartAdmin: () => false }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

const { NavigationRail } = await import('../navigation-rail');
const { useUpdateStore } = await import('@/stores/update-store');
const { useEmailStore } = await import('@/stores/email-store');
const { useSettingsStore } = await import('@/stores/settings-store');

const nav = () => document.querySelector('nav[data-mobile-navigation]') as HTMLElement;
const toggle = () => document.querySelector('[data-kito-mz-toggle]') as HTMLButtonElement | null;

beforeEach(() => {
  useUpdateStore.setState({ startPolling: vi.fn() } as never);
  useEmailStore.setState({ mailboxes: [{ id: 'a', role: 'inbox', unreadEmails: 3 }] } as never);
  useSettingsStore.setState({ unreadCountStyle: 'count' });
});

afterEach(() => {
  cleanup();
  localStorage.removeItem('kito-mz-nav-pinned');
  document.body.removeAttribute('data-theme-skin');
});

describe('bottom bar in Shimo', () => {
  it('keeps the fixed bar: no floating button, entries reachable', () => {
    document.body.setAttribute('data-theme-skin', 'kitomail');
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(toggle()).toBeNull();
    expect(nav().hasAttribute('data-kito-mz-nav')).toBe(false);
    expect(nav().querySelector('[data-mobile-navigation-scroll]')?.hasAttribute('inert')).toBe(false);
  });
});

describe('bottom bar in Mizu', () => {
  beforeEach(() => { document.body.setAttribute('data-theme-skin', 'mizu'); });
  const mail = () => nav().querySelector('[data-tour="nav-mail"]') as HTMLElement;
  const settings = () => nav().querySelector('[data-tour="nav-settings"]') as HTMLElement;

  it('is always open: every entry reachable, no button to fold it', () => {
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-nav')).toBe(true);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
    expect(toggle()).toBeNull();
    expect(screen.queryByRole('button', { name: 'nav_label' })).toBeNull();
    expect(nav().querySelector('[inert]')).toBeNull();
    expect(mail()).toBeTruthy();
    expect(settings()).toBeTruthy();
  });

  it('stays open after an entry was chosen and on Escape', () => {
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    fireEvent.click(settings());
    fireEvent.keyDown(nav(), { key: 'Escape' });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
  });

  it('shows the unread count on the mail entry: number, dot or nothing', () => {
    const { unmount } = render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(mail().textContent).toContain('3');
    unmount();
    useSettingsStore.setState({ unreadCountStyle: 'dot' });
    const second = render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(screen.getByTestId('rail-unread-dot')).toBeTruthy();
    second.unmount();
    useSettingsStore.setState({ unreadCountStyle: 'hidden' });
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(screen.queryByTestId('rail-unread-dot')).toBeNull();
    expect(mail().textContent).not.toContain('3');
  });

  it('says when it is kept in place, and follows the switch in Settings (same device setting)', async () => {
    const { setMizuNavPinned } = await import('@/hooks/use-mizu-nav-pinned');
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(false);
    act(() => { setMizuNavPinned(true); });
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(true);
    act(() => { setMizuNavPinned(false); });
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(false);
  });

  it('means nothing in Shimo', () => {
    localStorage.setItem('kito-mz-nav-pinned', '1');
    document.body.setAttribute('data-theme-skin', 'kitomail');
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(false);
  });

  it('follows a switch of design while open', async () => {
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-nav')).toBe(true);
    await act(async () => { document.body.setAttribute('data-theme-skin', 'kitomail'); await Promise.resolve(); });
    expect(nav().hasAttribute('data-kito-mz-nav')).toBe(false);
  });
});
