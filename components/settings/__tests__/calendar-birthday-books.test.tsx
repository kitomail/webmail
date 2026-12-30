import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CalendarSettings } from '@/components/settings/calendar-settings';
import { useSettingsStore } from '@/stores/settings-store';
import { useContactStore } from '@/stores/contact-store';
import { useAccountStore } from '@/stores/account-store';
import type { AddressBook } from '@/lib/jmap/types';

// kitomail: Bulwark's own defaults under test (kitomail's: components/kitomail/__tests__/kitomail-features.test.tsx).
vi.mock('@/lib/kitomail-features', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/kitomail-features')>();
  return { ...actual, KITOMAIL_FEATURES: { ...actual.KITOMAIL_FEATURES, fewSettings: false } };
});

const book = (id: string, name: string, isSubscribed: boolean): AddressBook =>
  ({
    id,
    name,
    description: null,
    sortOrder: 0,
    isDefault: id === 'ab-main',
    isSubscribed,
    shareWith: null,
    myRights: { mayRead: true, mayWrite: true, mayAdmin: false, mayDelete: false },
  } as AddressBook);

describe('CalendarSettings birthday address books', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      showBirthdayCalendar: false,
      birthdayAddressBooks: {},
    });
    useAccountStore.setState({ activeAccountId: 'acc-1' });
    useContactStore.setState({
      addressBooks: [
        book('ab-main', 'Contacts', true),
        book('ab-arch', 'Archive', false),
      ],
    });
  });

  it('hides the address book picker while showBirthdayCalendar is off', () => {
    render(<CalendarSettings />);
    expect(screen.queryByRole('group', { name: /birthday_address_books/ })).toBeNull();
  });

  it('has nothing to choose with a single address book', () => {
    useSettingsStore.setState({ showBirthdayCalendar: true });
    useContactStore.setState({ addressBooks: [book('ab-main', 'Contacts', true)] });
    render(<CalendarSettings />);
    expect(screen.queryByRole('group', { name: /birthday_address_books/ })).toBeNull();
  });

  it('shows every book pressed until the user excludes it, and persists toggles', () => {
    useSettingsStore.setState({ showBirthdayCalendar: true });
    render(<CalendarSettings />);

    const contactsBtn = screen.getByRole('button', { name: 'Contacts' });
    const archiveBtn = screen.getByRole('button', { name: 'Archive' });

    expect(contactsBtn).toHaveAttribute('aria-pressed', 'true');
    expect(archiveBtn).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(archiveBtn);
    expect(useSettingsStore.getState().birthdayAddressBooks).toEqual({
      'acc-1': { 'ab-arch': false },
    });
    expect(archiveBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(archiveBtn);
    expect(useSettingsStore.getState().birthdayAddressBooks).toEqual({
      'acc-1': { 'ab-arch': true },
    });
    expect(archiveBtn).toHaveAttribute('aria-pressed', 'true');
  });
});
