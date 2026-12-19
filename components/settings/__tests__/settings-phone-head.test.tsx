import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Einstellungen): on the phone the settings list has a
// head pill like the mail list: the search, then ⋮ and the avatar. No back to
// mail and no gear in the head; the groups stand in cards.

const phone = vi.hoisted(() => ({ on: true }));

vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string) => (ns ? `${ns}.${key}` : key),
  useMessages: () => ({}),
  useLocale: () => 'en',
  useFormatter: () => ({ dateTime: String, relativeTime: String, number: String }),
}));
vi.mock('@/hooks/use-media-query', async (importOriginal) => ({
  atLeast: (await importOriginal<typeof import('@/hooks/use-media-query')>()).atLeast,
  PHONE_BELOW: (await importOriginal<typeof import('@/hooks/use-media-query')>()).PHONE_BELOW,
  useIsDesktop: () => false,
  useIsMobile: () => true,
  useMediaQuery: () => false,
  useDeviceDetection: () => ({ isMobile: true, isCompact: false, isDesktop: false }),
}));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.on,
}));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ appName: 'Mail', stalwartFeaturesEnabled: false }) }));
vi.mock('@/components/layout/navigation-rail', () => ({ NavigationRail: () => null }));
vi.mock('@/components/layout/sidebar-apps-modal', () => ({ SidebarAppsModal: () => null }));
vi.mock('@/components/plugins/app-top-banner-slot', () => ({ AppTopBannerSlot: () => null }));
vi.mock('@/components/layout/phone-header-actions', () => ({ PhoneHeaderActions: () => <div data-testid="phone-actions" /> }));

const { SettingsApp } = await import('../settings-app');
const { useAuthStore } = await import('@/stores/auth-store');
const { usePluginStore } = await import('@/stores/plugin-store');
const { useThemeStore } = await import('@/stores/theme-store');

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected network request')));
  try { localStorage.removeItem('settings-active-tab'); } catch { /* ignore */ }
  window.history.replaceState(null, '', '/settings');
  const client = new Proxy({}, {
    get: (_t, prop) => (prop === 'then' ? undefined : (prop === 'getAccountId' ? () => 'acc' : () => null)),
  });
  useAuthStore.setState({ isAuthenticated: true, isLoading: false, client: client as never });
  usePluginStore.setState({ initializePlugins: vi.fn().mockResolvedValue(undefined) });
  useThemeStore.setState({ syncServerThemes: vi.fn().mockResolvedValue(undefined) } as never);
});
afterEach(() => {
  phone.on = true;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('settings list head on the phone', () => {
  it('holds the search, then the actions; no back to mail and no gear', () => {
    const { container } = render(<SettingsApp linkSegments={[]} />);
    const head = container.querySelector('[data-kito-settings-head]') as HTMLElement;
    expect(head).toBeTruthy();
    const search = screen.getByRole('searchbox');
    expect(head.contains(search)).toBe(true);
    expect(search.getAttribute('placeholder')).toBe('settings.search_placeholder');
    expect(head.contains(screen.getByTestId('phone-actions'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'settings.back_to_mail' })).toBeNull();
    // The title stays for screen readers only.
    expect(head.querySelector('h1.sr-only')?.textContent).toBe('settings.title');
    // One search field, not a second one in the list.
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
  });

  it('puts each group\'s pages in a card, and the search still filters them', () => {
    const { container } = render(<SettingsApp linkSegments={[]} />);
    const cards = container.querySelectorAll('[data-kito-settings-card]');
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0].querySelector('[data-testid^="settings-tab-"]')).toBeTruthy();
    expect(container.querySelector('[data-kito-settings-signout]')).toBeTruthy();
    expect(container.querySelector('[data-kito-settings-extras]')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'appearance' } });
    expect(screen.getByTestId('settings-tab-appearance')).toBeTruthy();
    expect(screen.queryByTestId('settings-tab-notifications')).toBeNull();
  });

  it('"/" still goes to the search in the head', () => {
    render(<SettingsApp linkSegments={[]} />);
    fireEvent.keyDown(document.body, { key: '/' });
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  });

  it('keeps Bulwark\'s head off the phone (tablet)', () => {
    phone.on = false;
    const { container } = render(<SettingsApp linkSegments={[]} />);
    expect(container.querySelector('[data-kito-settings-head]')).toBeNull();
    expect(screen.getByRole('button', { name: 'settings.back_to_mail' })).toBeTruthy();
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
  });
});

describe('settings pages on the phone open as a sheet', () => {
  it('opens a page as a sheet over the list, titled with the page', async () => {
    const { container } = render(<SettingsApp linkSegments={[]} />);
    fireEvent.click(screen.getByTestId('settings-tab-appearance'));
    const sheet = await screen.findByTestId('kito-settings-sheet');
    expect(sheet.getAttribute('role')).toBe('dialog');
    expect(sheet.textContent).toContain('settings.tabs.appearance');
    expect(sheet.querySelector('[data-kito-settings-page="appearance"]')).toBeTruthy();
    // The list stays underneath, with its head pill.
    expect(container.querySelector('[data-kito-settings-head]')).toBeTruthy();
    expect(screen.getByTestId('settings-tab-account')).toBeTruthy();
  });

  it('the X goes back one step, which closes the sheet', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    render(<SettingsApp linkSegments={[]} />);
    fireEvent.click(screen.getByTestId('settings-tab-appearance'));
    const sheet = await screen.findByTestId('kito-settings-sheet');
    fireEvent.click(sheet.querySelector('[data-kito-sheet-close]') as HTMLElement);
    expect(back).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(screen.queryByTestId('kito-settings-sheet')).toBeNull());
  });

  it('a link to a page opens it as a sheet straight away', async () => {
    render(<SettingsApp linkSegments={['appearance']} />);
    expect(await screen.findByTestId('kito-settings-sheet')).toBeTruthy();
  });

  it('keeps Bulwark\'s page off the phone (tablet)', () => {
    phone.on = false;
    render(<SettingsApp linkSegments={['appearance']} />);
    expect(screen.queryByTestId('kito-settings-sheet')).toBeNull();
    expect(screen.getByRole('button', { name: 'settings.back_to_settings' })).toBeTruthy();
  });
});
