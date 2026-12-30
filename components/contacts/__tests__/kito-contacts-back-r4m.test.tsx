import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';
import type { IJMAPClient } from '@/lib/jmap/client-interface';

// kitomail (r4m, 13.12.2026): on the phone the back swipe (browser Back) goes one level back
// in Contacts, as ← does: from a contact to the list. The step is made on the tap.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
  isKitoPhone: () => true,
}));
vi.mock('@/hooks/use-media-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-media-query')>()),
  useIsMobile: () => true,
  useIsFullDesktop: () => false,
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), back: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/en/contacts',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/components/contacts/contact-activity', () => ({ ContactActivity: () => null }));
vi.mock('@/components/layout/navigation-rail', () => ({ NavigationRail: () => <nav data-testid="rail" /> }));
vi.mock('@/components/layout/sidebar-apps-modal', () => ({ SidebarAppsModal: () => null }));
vi.mock('@/components/layout/inline-app-view', () => ({ InlineAppView: () => null }));
vi.mock('@/components/layout/mv-top-bar', () => ({ MvTopBar: () => null }));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));
vi.mock('@/components/plugins/app-top-banner-slot', () => ({ AppTopBannerSlot: () => null }));
vi.mock('@/hooks/use-sidebar-apps', () => ({
  useSidebarApps: () => ({
    showAppsModal: false, inlineApp: null, handleManageApps: vi.fn(),
    handleInlineApp: vi.fn(), closeInlineApp: vi.fn(), closeAppsModal: vi.fn(),
  }),
}));

import { ContactsApp } from '../contacts-app';
import { useAuthStore } from '@/stores/auth-store';
import { useContactStore } from '@/stores/contact-store';

const alice: ContactCard = {
  id: 'c-alice', addressBookIds: {},
  name: { components: [{ kind: 'given', value: 'Alice' }, { kind: 'surname', value: 'Smith' }], isOrdered: true },
  emails: { e0: { address: 'alice@example.com' } },
};
const bob: ContactCard = {
  id: 'c-bob', addressBookIds: {},
  name: { components: [{ kind: 'given', value: 'Bob' }, { kind: 'surname', value: 'Jones' }], isOrdered: true },
  emails: { e0: { address: 'bob@example.com' } },
};

function renderContacts() {
  act(() => {
    useAuthStore.setState({ isAuthenticated: true, client: { supportsPrincipals: () => false } as unknown as IJMAPClient, isLoading: false });
    useContactStore.setState({
      contacts: [alice, bob], addressBooks: [], selectedContactId: null, selectedContactIds: new Set(),
      searchQuery: '', supportsSync: false, contactsLoaded: true,
    });
  });
  return render(<ContactsApp />);
}

// r8h: the steps of lib/kito-steps.ts.
const layerEntry = () => ((window.history.state as Record<string, unknown> | null)?.__kitoLayers as string[] | undefined)?.length;

afterEach(() => {
  act(() => {
    useAuthStore.setState({ isAuthenticated: false, client: null });
    useContactStore.setState({ contacts: [], selectedContactId: null, selectedContactIds: new Set() });
  });
});

describe('Contacts on the phone: back goes one level back (r4m)', () => {
  it('makes the step on the tap, and Back returns to the list', async () => {
    renderContacts();
    const before = window.history.length;
    fireEvent.click(screen.getAllByText(/Alice/)[0]);
    // Made in the tap itself, before anything is drawn.
    expect(layerEntry()).toBeTruthy();
    expect(window.history.length).toBe(before + 1);
    await screen.findByTestId('kito-contact-view');
    // The open contact takes the step as its own: still one.
    await new Promise((r) => setTimeout(r, 20));
    expect(window.history.length).toBe(before + 1);
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByTestId('kito-contact-view')).toBeNull());
    expect(screen.getAllByText(/Bob/).length).toBeGreaterThan(0);
  });
  it('Back from the form goes to the contact, which keeps its step', async () => {
    renderContacts();
    fireEvent.click(screen.getAllByText(/Alice/)[0]);
    const view = await screen.findByTestId('kito-contact-view');
    const edit = view.querySelector<HTMLButtonElement>('[data-kito-cv-edit], button[aria-label*="dit"]');
    expect(edit).toBeTruthy();
    fireEvent.click(edit!);
    await screen.findByRole('dialog');
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByTestId('kito-contact-view')).toBeTruthy();
    await waitFor(() => expect(layerEntry()).toBeTruthy());
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByTestId('kito-contact-view')).toBeNull());
  });
});
