import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Mizu, A4/E1, 15.12.2026): in the design Mizu the phone's bottom bar
// folds into one floating button. Shimo (any other design) keeps the fixed bar.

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
  vi.useRealTimers();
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

  it('starts folded: one button named Navigation, the entries inert', () => {
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    const button = screen.getByRole('button', { name: 'nav_label' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(nav().hasAttribute('data-kito-mz-nav')).toBe(true);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
    expect(nav().querySelector('[data-mobile-navigation-scroll]')?.hasAttribute('inert')).toBe(true);
    expect(nav().querySelector('[data-tour="nav-settings"]')?.hasAttribute('inert')).toBe(true);
  });

  it('shows the unread count on the folded button, not when unfolded', () => {
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(screen.getByTestId('mz-nav-count').textContent).toBe('3');
    fireEvent.click(toggle()!);
    expect(screen.queryByTestId('mz-nav-count')).toBeNull();
  });

  it('shows a dot instead when the count style is a dot, nothing when hidden', () => {
    useSettingsStore.setState({ unreadCountStyle: 'dot' });
    const { unmount } = render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(screen.getByTestId('mz-nav-dot')).toBeTruthy();
    unmount();
    useSettingsStore.setState({ unreadCountStyle: 'hidden' });
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(screen.queryByTestId('mz-nav-dot')).toBeNull();
    expect(screen.queryByTestId('mz-nav-count')).toBeNull();
  });

  it('unfolds on a tap and folds again on the button (after the double-tap wait), an entry or Escape', () => {
    vi.useFakeTimers();
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    fireEvent.click(toggle()!);
    expect(toggle()!.getAttribute('aria-expanded')).toBe('true');
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
    expect(nav().querySelector('[data-mobile-navigation-scroll]')?.hasAttribute('inert')).toBe(false);

    fireEvent.click(toggle()!);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
    act(() => { vi.advanceTimersByTime(300); });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);

    fireEvent.click(toggle()!);
    fireEvent.click(nav().querySelector('[data-tour="nav-settings"]')!);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);

    fireEvent.click(toggle()!);
    fireEvent.keyDown(nav(), { key: 'Escape' });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
  });

  it('two taps on ✕ keep the bar open; entries and Escape leave it open', () => {
    vi.useFakeTimers();
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    fireEvent.click(toggle()!);
    fireEvent.click(toggle()!);
    fireEvent.click(toggle()!);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(true);
    expect(localStorage.getItem('kito-mz-nav-pinned')).toBe('1');
    expect(toggle()!.getAttribute('aria-expanded')).toBe('true');
    expect(screen.queryByTestId('mz-nav-count')).toBeNull();

    fireEvent.click(nav().querySelector('[data-tour="nav-settings"]')!);
    fireEvent.keyDown(nav(), { key: 'Escape' });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);

    // One tap on ··· does nothing while kept open.
    fireEvent.click(toggle()!);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
  });

  it('two taps on ··· let go and fold', () => {
    vi.useFakeTimers();
    localStorage.setItem('kito-mz-nav-pinned', '1');
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
    fireEvent.click(toggle()!);
    fireEvent.click(toggle()!);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(false);
    expect(localStorage.getItem('kito-mz-nav-pinned')).toBeNull();
  });

  it('follows the switch in Settings (same device setting)', async () => {
    const { setMizuNavPinned } = await import('@/hooks/use-mizu-nav-pinned');
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
    act(() => { setMizuNavPinned(true); });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(true);
    act(() => { setMizuNavPinned(false); });
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
  });

  it('ignores a kept-open bar in Shimo', () => {
    localStorage.setItem('kito-mz-nav-pinned', '1');
    document.body.setAttribute('data-theme-skin', 'kitomail');
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(nav().hasAttribute('data-kito-mz-open')).toBe(false);
    expect(nav().hasAttribute('data-kito-mz-pinned')).toBe(false);
  });

  it('follows a switch of design while open', async () => {
    render(<NavigationRail orientation="horizontal" collapsed={false} />);
    expect(toggle()).not.toBeNull();
    await act(async () => { document.body.setAttribute('data-theme-skin', 'kitomail'); await Promise.resolve(); });
    expect(toggle()).toBeNull();
  });
});
