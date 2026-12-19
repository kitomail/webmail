import { render, screen, within, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DirectoryPickerDialog } from '../directory-picker-dialog';
import { useContactStore } from '@/stores/contact-store';
import { useSettingsStore } from '@/stores/settings-store';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail r1p: on a phone the recipient picker is a sheet (Style Guide "Add recipients").

const client = { supportsPrincipals: () => true, getPrincipals: vi.fn() } as unknown as IJMAPClient;
const realMatchMedia = window.matchMedia;

function phone(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const anna: ContactCard = { id: 'c1', addressBookIds: {}, accountId: 'a', name: { full: 'Anna' }, emails: { e0: { address: 'anna@example.com' } } } as unknown as ContactCard;
const ben: ContactCard = { id: 'c2', addressBookIds: {}, accountId: 'a', name: { full: 'Ben' }, emails: { e0: { address: 'ben@example.com' } } } as unknown as ContactCard;

describe('DirectoryPickerDialog as a phone sheet', () => {
  beforeEach(() => {
    phone(true);
    useContactStore.setState({ contacts: [anna, ben], directoryPrincipals: [{ name: 'Other', email: 'other@example.com' }], directoryStatus: 'ready' });
    useSettingsStore.setState({ showContactsDirectory: false });
  });
  afterEach(() => {
    window.matchMedia = realMatchMedia;
    useSettingsStore.setState({ showContactsDirectory: true });
  });

  it('offers no directory where the setting keeps it off, and no select-all or count', () => {
    render(<DirectoryPickerDialog client={client} onClose={vi.fn()} onAdd={vi.fn()} />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Other')).toBeNull();
    expect(screen.queryByLabelText('select_page')).toBeNull();
    expect(screen.queryByText('range')).toBeNull();
    expect(screen.queryByText('selected_count')).toBeNull();
  });

  it('selects with a tap on the row and asks To, Cc or Bcc behind the check mark', () => {
    vi.useFakeTimers();
    try {
      const onAdd = vi.fn();
      const onClose = vi.fn();
      const { baseElement } = render(<DirectoryPickerDialog client={client} onClose={onClose} onAdd={onAdd} />);
      const save = baseElement.querySelector('[data-kito-sheet-save]') as HTMLButtonElement;
      expect(save.disabled).toBe(true);
      const list = within(screen.getByRole('list'));
      fireEvent.click(list.getAllByRole('listitem')[1]);
      const circle = list.getAllByRole('checkbox')[1];
      expect(circle).toHaveAttribute('aria-checked', 'true');
      expect(circle).toHaveAttribute('data-kito-pick-circle');
      expect(save.disabled).toBe(false);
      fireEvent.click(save);
      const sheet = baseElement.querySelector('[data-kito-action-sheet]') as HTMLElement;
      expect(sheet).not.toBeNull();
      fireEvent.click(within(sheet).getByText('add_cc'));
      act(() => { vi.runAllTimers(); });
      expect(onAdd).toHaveBeenCalledWith('cc', [expect.objectContaining({ email: 'ben@example.com' })]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the directory tab where the setting allows it', () => {
    useSettingsStore.setState({ showContactsDirectory: true });
    render(<DirectoryPickerDialog client={client} onClose={vi.fn()} onAdd={vi.fn()} />);
    expect(screen.getByRole('tablist')).toBeInTheDocument();
  });
});
