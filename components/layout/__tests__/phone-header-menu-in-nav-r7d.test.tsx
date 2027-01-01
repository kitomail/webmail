import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Mizu, r7d, 22.12.2026, phone): the page's ⋮ stands at the end of the floating
// navigation, not in the pill at the top. Without that navigation it stays in the header.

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
const { PhoneHeaderMenu } = await import('../phone-header-actions');
const { ContextMenuItem } = await import('@/components/ui/context-menu');
const { useUpdateStore } = await import('@/stores/update-store');
const { useNotificationCenterStore } = await import('@/stores/notification-center-store');

const original = window.matchMedia;
function screenIs(phone: boolean) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: phone ? /max-width/.test(query) : /min-width/.test(query),
    media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

const more = () => screen.queryByRole('button', { name: /^more/ });
const inNav = () => !!more()?.closest('nav[data-mobile-navigation]');
const inHeader = () => !!more()?.closest('[data-testid="head"]');

function Page({ nav = true, items }: { nav?: boolean; items?: (close: () => void) => React.ReactNode }) {
  return (
    <>
      <div data-testid="head"><PhoneHeaderMenu menuItems={items} /></div>
      {nav && <NavigationRail orientation="horizontal" collapsed={false} />}
    </>
  );
}

beforeEach(() => {
  screenIs(true);
  document.body.setAttribute('data-theme-skin', 'mizu');
  useUpdateStore.setState({ startPolling: vi.fn() } as never);
});

afterEach(() => {
  cleanup();
  window.matchMedia = original;
  document.body.removeAttribute('data-theme-skin');
  useNotificationCenterStore.getState().clear();
  vi.restoreAllMocks();
});

describe('kitomail: the ⋮ at the end of the navigation (r7d)', () => {
  it('stands after Settings, once, and not in the header', () => {
    render(<Page />);
    expect(screen.getAllByRole('button', { name: /^more/ })).toHaveLength(1);
    expect(inNav()).toBe(true);
    const settings = document.querySelector('[data-tour="nav-settings"]')!;
    expect(settings.compareDocumentPosition(more()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens the page's own entries", () => {
    const run = vi.fn();
    render(<Page items={(close) => <ContextMenuItem label="Refresh" onClick={() => { close(); run(); }} />} />);
    fireEvent.click(more()!);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Refresh' }));
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('comes and goes with the navigation, and is not in the header meanwhile (r9f)', () => {
    const { rerender } = render(<Page />);
    expect(inNav()).toBe(true);
    rerender(<Page nav={false} />);
    expect(more()).toBeNull();
    rerender(<Page />);
    expect(inNav()).toBe(true);
  });

  it('stays in the header in Shimo and on a wider screen', async () => {
    document.body.setAttribute('data-theme-skin', 'kitomail');
    render(<Page />);
    expect(inHeader()).toBe(true);
    await act(async () => { document.body.setAttribute('data-theme-skin', 'mizu'); await Promise.resolve(); });
    expect(inNav()).toBe(true);
    cleanup();
    screenIs(false);
    render(<Page />);
    expect(inHeader()).toBe(true);
  });

  it('has no red dot on a phone in Mizu; the header keeps it elsewhere', () => {
    const { rerender } = render(<Page />);
    act(() => { useNotificationCenterStore.getState().add({ level: 'error', title: 'x', body: 'y' }); });
    expect(more()!.querySelector('.bg-red-500')).toBeNull();
    rerender(<Page nav={false} />);
    expect(document.querySelector('[data-testid="head"] .bg-red-500')).toBeNull();
    cleanup();
    document.body.setAttribute('data-theme-skin', 'kitomail');
    const shimo = render(<Page />);
    expect(more()!.querySelector('.bg-red-500')).not.toBeNull();
    shimo.unmount();
    document.body.setAttribute('data-theme-skin', 'mizu');
    screenIs(false);
    render(<Page />);
    expect(more()!.querySelector('.bg-red-500')).not.toBeNull();
  });

  it("an open contact's ⋮ stands there too; ← and the pencil stay in its head", async () => {
    const { ContactDetail } = await import('@/components/contacts/contact-detail');
    const contact = { id: 'c1', addressBookIds: { a: true }, name: { full: 'Anna Example' } } as never;
    const { rerender } = render(<><ContactDetail contact={contact} onEdit={vi.fn()} onDelete={vi.fn()} onBack={vi.fn()} isMobile /><NavigationRail orientation="horizontal" collapsed={false} /></>);
    const head = document.querySelector('[data-kito-cv-head]')!;
    expect(head.querySelectorAll('button')).toHaveLength(2);
    expect(head.querySelector('[data-testid="kito-contact-edit"]')).not.toBeNull();
    expect(document.querySelectorAll('nav [data-kito-mz-menu] button')).toHaveLength(1);
    rerender(<ContactDetail contact={contact} onEdit={vi.fn()} onDelete={vi.fn()} onBack={vi.fn()} isMobile />);
    expect(document.querySelectorAll('[data-kito-cv-head] button')).toHaveLength(3);
  });
});
