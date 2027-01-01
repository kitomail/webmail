import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Einstellungen › Account › Your addresses): on the phone the address
// list is a sub-page of the Account sheet: ← back, title, X closes both. The addresses are
// rows in one card (tap to edit, "Primary" grey on the right), "Add address" a card below.
// Set as primary, Delete and "offer for new mail" move under the edit form.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/stores/toast-store', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const { IdentityManagerModal } = await import('@/components/identity/identity-manager-modal');
const { KITO_CLOSE_SETTINGS_SHEET } = await import('@/lib/kito-settings-sheet');
const { useAuthStore } = await import('@/stores/auth-store');
const { useIdentityStore } = await import('@/stores/identity-store');
const { useAccountStore } = await import('@/stores/account-store');

const initial = { auth: useAuthStore.getState(), identity: useIdentityStore.getState(), account: useAccountStore.getState() };
beforeEach(() => {
  useAuthStore.setState({ client: null, refreshIdentities: vi.fn(), syncIdentities: vi.fn() } as never);
  useAccountStore.setState({ activeAccountId: 'acc' });
  useIdentityStore.setState({
    identities: [
      { id: 'i1', name: 'Ann', email: 'ann@example.com', mayDelete: true },
      { id: 'i2', name: 'Shop', email: 'shop@example.com', mayDelete: true },
    ],
  } as never);
});
afterEach(() => {
  useAuthStore.setState(initial.auth, true);
  useIdentityStore.setState(initial.identity, true);
  useAccountStore.setState(initial.account, true);
});

describe('Your email addresses on the phone', () => {
  it('is a sub-page: back on the left, the title without an icon, X on the right', () => {
    const onClose = vi.fn();
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={onClose} />);
    const head = baseElement.querySelector('[data-kito-sheet-head]') as HTMLElement;
    expect(head.querySelector('[data-kito-sheet-back]')?.getAttribute('aria-label')).toBe('back');
    expect(head.querySelector('[data-kito-sheet-title]')?.textContent).toBe('modal_title');
    fireEvent.click(head.querySelector('[data-kito-sheet-back]') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('the X closes it and asks the settings sheet to close too', () => {
    const onClose = vi.fn();
    const sheetClosed = vi.fn();
    window.addEventListener(KITO_CLOSE_SETTINGS_SHEET, sheetClosed);
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={onClose} />);
    fireEvent.click(baseElement.querySelector('[data-kito-sheet-close]') as HTMLElement);
    return vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(sheetClosed).toHaveBeenCalledTimes(1);
      window.removeEventListener(KITO_CLOSE_SETTINGS_SHEET, sheetClosed);
    });
  });

  it('lists the addresses as rows in one card, the primary one marked, Add address below', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    const list = baseElement.querySelector('[data-kito-ident-list]') as HTMLElement;
    const rows = list.querySelectorAll('[data-kito-ident-item]');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('[data-kito-ident-value]')?.textContent).toBe('primary_identity');
    expect(rows[1].querySelector('[data-kito-ident-value]')).toBeNull();
    // No icon buttons on the rows.
    expect(screen.queryByRole('button', { name: 'delete_button' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'set_as_primary' })).toBeNull();
    const add = baseElement.querySelector('[data-kito-ident-add]') as HTMLElement;
    expect(list.contains(add)).toBe(false);
    expect(add.textContent).toBe('add');
  });

  it('a tap on an address opens its form, with set as primary and delete under it', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    const rows = baseElement.querySelectorAll('[data-kito-ident-item]');
    fireEvent.click(rows[1]);
    expect(baseElement.querySelector('[data-kito-ident-list]')).toBeNull();
    const actions = baseElement.querySelector('[data-kito-ident-actions]') as HTMLElement;
    expect(within(actions).getByRole('button', { name: /set_as_primary/ })).toBeTruthy();
    expect(within(actions).getByRole('button', { name: /delete_button/ })).toBeTruthy();
    expect(within(actions).getByRole('switch')).toBeTruthy();
  });

  it('the primary address offers neither set as primary nor delete', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    fireEvent.click(baseElement.querySelectorAll('[data-kito-ident-item]')[0]);
    expect(baseElement.querySelector('[data-kito-ident-actions]')).toBeNull();
  });

  it('Add address opens the empty form', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    fireEvent.click(baseElement.querySelector('[data-kito-ident-add]') as HTMLElement);
    expect(baseElement.querySelector('[data-kito-ident-form]')).toBeTruthy();
    expect(baseElement.querySelector('[data-kito-ident-list]')).toBeNull();
  });
});

describe('the address form on the phone (form sheet)', () => {
  it('has X on the left and the check mark on the right, titled Add address; no Cancel/Save buttons', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    fireEvent.click(baseElement.querySelector('[data-kito-ident-add]') as HTMLElement);
    const head = baseElement.querySelector('[data-kito-sheet-head]') as HTMLElement;
    expect(head.querySelector('[data-kito-sheet-title]')?.textContent).toBe('add');
    expect(head.querySelector('[data-kito-sheet-cancel]')).toBeTruthy();
    expect(head.querySelector('[data-kito-sheet-save]')).toBeTruthy();
    expect(head.querySelector('[data-kito-sheet-back]')).toBeNull();
    const form = baseElement.querySelector('form[data-kito-idf]') as HTMLElement;
    expect(within(form).queryByRole('button', { name: 'save' })).toBeNull();
    expect(within(form).queryByRole('button', { name: 'cancel' })).toBeNull();
  });

  it('the X closes the form and goes back to the list', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    fireEvent.click(baseElement.querySelectorAll('[data-kito-ident-item]')[1]);
    expect(baseElement.querySelector('[data-kito-sheet-title]')?.textContent).toBe('edit');
    fireEvent.click(baseElement.querySelector('[data-kito-sheet-cancel]') as HTMLElement);
    return vi.waitFor(() => expect(baseElement.querySelector('[data-kito-ident-list]')).toBeTruthy());
  });

  it('the check mark submits the form', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    fireEvent.click(baseElement.querySelectorAll('[data-kito-ident-item]')[1]);
    const form = baseElement.querySelector('form[data-kito-idf]') as HTMLFormElement;
    const submitted = vi.fn((e: Event) => e.preventDefault());
    form.addEventListener('submit', submitted);
    fireEvent.click(baseElement.querySelector('[data-kito-sheet-save]') as HTMLElement);
    expect(submitted).toHaveBeenCalledTimes(1);
  });

  it('shows no Auto BCC field, and the name hint stands under the card', () => {
    const { baseElement } = render(<IdentityManagerModal isOpen onClose={vi.fn()} />);
    fireEvent.click(baseElement.querySelectorAll('[data-kito-ident-item]')[1]);
    expect(baseElement.querySelector('#identity-bcc')).toBeNull();
    const hint = baseElement.querySelector('[data-kito-idf-hint]') as HTMLElement;
    expect(hint.querySelector('#identity-name-hint')).toBeTruthy();
    expect(baseElement.querySelector('[data-kito-idf-card] #identity-name-hint')).toBeNull();
  });
});
