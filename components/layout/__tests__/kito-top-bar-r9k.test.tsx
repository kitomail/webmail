import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeClientDouble } from '@/lib/__tests__/helpers/client-double';

// kitomail (r9k): the desktop's top bar has no button for the keyboard shortcuts, and the
// app menu names the apps only: four of them two by two, three in one row.

vi.mock('../account-switcher', () => ({ AccountSwitcher: () => null }));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ appName: 'Mail' }) }));
vi.mock('@/hooks/use-stalwart-admin', () => ({ useStalwartAdmin: () => false }));
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/calendar',
  Link: ({ children, href, ...rest }: { children: React.ReactNode; href: string }) => <a href={href} {...rest}>{children}</a>,
}));

const { MvTopBar } = await import('../mv-top-bar');
const { useAuthStore } = await import('@/stores/auth-store');
const { usePolicyStore } = await import('@/stores/policy-store');
const { DEFAULT_POLICY } = await import('@/lib/admin/types');

const signedIn = (files: boolean) => {
  useAuthStore.setState({
    client: makeClientDouble({ supportsCalendars: () => true, supportsContacts: () => true, supportsFiles: () => files }),
  } as never);
};

function openApps() {
  render(<MvTopBar showMenuButton={false} />);
  fireEvent.click(screen.getByRole('button', { name: 'add_app' }));
  return screen.getByRole('menu');
}

beforeEach(() => {
  usePolicyStore.setState({ policy: DEFAULT_POLICY });
});

describe('kitomail: the desktop top bar', () => {
  it('has no button for the keyboard shortcuts, but the gear', () => {
    signedIn(true);
    render(<MvTopBar showMenuButton={false} />);
    expect(screen.queryByRole('button', { name: 'keyboard_shortcuts' })).toBeNull();
    expect(screen.getByRole('link', { name: 'settings' })).toHaveAttribute('href', '/settings');
  });

  it('shows four apps two by two, without Settings', () => {
    signedIn(true);
    const menu = openApps();
    expect(within(menu).getAllByRole('menuitem').map((tile) => tile.textContent)).toEqual(['mail', 'calendar', 'contacts', 'files']);
    expect(menu).toHaveAttribute('data-mv-app-menu', '2');
  });

  it('shows three apps in one row where the account has no files', () => {
    signedIn(false);
    const menu = openApps();
    expect(within(menu).getAllByRole('menuitem').map((tile) => tile.textContent)).toEqual(['mail', 'calendar', 'contacts']);
    expect(menu).toHaveAttribute('data-mv-app-menu', '3');
  });
});
