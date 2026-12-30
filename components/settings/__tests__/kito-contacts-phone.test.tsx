import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import type { AddressBook } from '@/lib/jmap/types';

// kitomail (Style Guide „Kontakte“, Patch r2q, 10.12.2026).

vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key} ${Object.values(values).join(' ')}` : key);
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('../mail-apps-setup', () => ({ MailAppsSetup: () => <div data-testid="mail-apps-setup" /> }));

const { ContactsSettings } = await import('../contacts-settings');
const { KitoAddressBooks } = await import('../kito-address-books');
const { AddressBookManagementSettings } = await import('../address-book-management-settings');
const { useContactStore } = await import('@/stores/contact-store');

const book = (id: string, name: string, extra: Partial<AddressBook> = {}) => ({ id, name, ...extra }) as AddressBook;

function books(overrides: Partial<React.ComponentProps<typeof KitoAddressBooks>> = {}) {
  const props: React.ComponentProps<typeof KitoAddressBooks> = {
    books: [book('b1', 'Kontakte', { isDefault: true }), book('b2', 'Familie')],
    nameOf: (b) => b.name,
    canCreate: true,
    isLoading: false,
    canRename: () => true,
    canSetDefault: (b) => !b.isDefault,
    canDelete: (b) => !b.isDefault,
    onRename: vi.fn(async () => {}),
    onCreate: vi.fn(async () => {}),
    onSetDefault: vi.fn(async () => {}),
    onDelete: vi.fn(async () => {}),
    ...overrides,
  };
  render(<KitoAddressBooks {...props} />);
  return props;
}

describe('Contacts settings on the phone', () => {
  it('keeps sorting, import and export; no grouping switch, no directory', () => {
    render(<ContactsSettings />);
    const page = screen.getByTestId('kito-contacts-settings');
    expect(within(page).getByTestId('kito-contacts-sort')).toBeTruthy();
    expect(within(page).getByTestId('kito-contacts-import')).toBeTruthy();
    expect((within(page).getByTestId('kito-contacts-export') as HTMLButtonElement).disabled).toBe(true);
    expect(within(page).queryByText('group_by_letter_label')).toBeNull();
    expect(within(page).queryByText('show_directory_label')).toBeNull();
    expect(document.querySelector('[data-settings-section]')).toBeNull();
  });

  it('lists the books with „Standard“ under the default one, New address book and other apps', () => {
    books();
    expect(screen.getByTestId('kito-book-b1').textContent).toContain('default');
    expect(screen.getByTestId('kito-book-b2').textContent).not.toContain('default');
    expect(screen.getByTestId('kito-book-new')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kito-contacts-other-apps'));
    expect(screen.getByTestId('mail-apps-setup')).toBeTruthy();
  });

  it('the default book shows only its name', () => {
    books();
    fireEvent.click(screen.getByTestId('kito-book-b1'));
    expect((screen.getByTestId('kito-book-name') as HTMLInputElement).value).toBe('Kontakte');
    expect(screen.queryByTestId('kito-book-default')).toBeNull();
    expect(screen.queryByTestId('kito-book-delete')).toBeNull();
  });

  it('Delete address book asks in an action sheet, then deletes', async () => {
    const props = books();
    fireEvent.click(screen.getByTestId('kito-book-b2'));
    expect(screen.getByTestId('kito-book-default')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kito-book-delete'));
    fireEvent.click(within(screen.getByTestId('kito-book-delete-sheet')).getByText('delete'));
    await waitFor(() => expect(props.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'b2' })));
  });

  it('New address book creates with the name typed', () => {
    const props = books();
    fireEvent.click(screen.getByTestId('kito-book-new'));
    fireEvent.change(screen.getByTestId('kito-book-name'), { target: { value: 'Verein' } });
    fireEvent.keyDown(screen.getByTestId('kito-book-name'), { key: 'Enter' });
    expect(props.onCreate).toHaveBeenCalledWith('Verein');
  });

  it('leaves the „Trusted Senders“ book out of the list', () => {
    useContactStore.setState({
      addressBooks: [book('b1', 'Kontakte', { isDefault: true }), book('ts', 'Trusted Senders')],
    });
    render(<AddressBookManagementSettings />);
    expect(screen.getByTestId('kito-book-b1')).toBeTruthy();
    expect(screen.queryByTestId('kito-book-ts')).toBeNull();
  });
});
