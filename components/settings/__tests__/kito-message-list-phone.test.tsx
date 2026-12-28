import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Nachrichtenliste, phone; decided 09.12.2026).

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { MessageListSettings } = await import('@/components/settings/message-list-settings');
const { useSettingsStore } = await import('@/stores/settings-store');
const { KitoPageTitleProvider } = await import('@/components/kitomail/kito-page-title');

beforeEach(() => {
  useSettingsStore.setState({ interfaceLayout: 'mountain-view' });
  useSettingsStore.getState().resetSettings(['mvInboxType', 'deleteAction', 'confirmDelete', 'disableThreading', 'groupListByDate', 'messageListOrder'] as never);
});

describe('Message list on the phone', () => {
  it('shows the short list in three groups, nothing else', () => {
    render(<MessageListSettings />);
    for (const id of ['kito-list-threads', 'kito-list-unread-first', 'kito-list-by-date', 'kito-list-preview', 'kito-list-order', 'kito-list-codes', 'kito-list-tags',
      'kito-list-swipe-right', 'kito-list-swipe-left', 'kito-list-delete-action', 'kito-list-confirm-bulk', 'kito-list-confirm-delete']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    for (const hidden of ['inbox_type.label', 'tint_list_rows.label', 'show_attachment_chips.label', 'archive_mode.label',
      'permanently_delete_junk.label', 'emails_per_page.label', 'search_default_scope.label', 'clear_search_on_folder_change.label',
      'advanced_show', 'scope.label', 'show_preview.description', 'delete_action.description']) {
      expect(screen.queryByText(hidden)).toBeNull();
    }
    expect(document.querySelector('[data-settings-section]')).toBeNull();
  });

  it('the inbox type is a switch above "Group by date" (28.12.2026)', () => {
    render(<MessageListSettings />);
    const unread = screen.getByTestId('kito-list-unread-first');
    expect(unread.getAttribute('aria-checked')).toBe('true');
    expect(unread.compareDocumentPosition(screen.getByTestId('kito-list-by-date')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The settings search knows the row by the desktop's name.
    expect(unread.closest('[data-kito-row]')?.getAttribute('data-search-label')).toBe('inbox_type.label');
    fireEvent.click(unread);
    expect(useSettingsStore.getState().mvInboxType).toBe('default');
    fireEvent.click(unread);
    expect(useSettingsStore.getState().mvInboxType).toBe('unread-first');
  });

  it('does not offer "Delete permanently" unless it is already set', () => {
    const { unmount } = render(<MessageListSettings />);
    const values = () => Array.from((screen.getByTestId('kito-list-delete-action') as HTMLSelectElement).options).map((o) => o.value);
    expect(values()).toEqual(['trash', 'trash-and-read']);
    unmount();
    useSettingsStore.getState().updateSetting('deleteAction', 'permanent');
    render(<MessageListSettings />);
    expect(values()).toContain('permanent');
  });

  it('the single-message delete confirmation can be turned on here', () => {
    render(<MessageListSettings />);
    expect(useSettingsStore.getState().confirmDelete).toBe(false);
    fireEvent.click(screen.getByTestId('kito-list-confirm-delete'));
    expect(useSettingsStore.getState().confirmDelete).toBe(true);
  });

  it('the order offers the presets only', () => {
    render(<MessageListSettings />);
    const order = screen.getByTestId('kito-list-order') as HTMLSelectElement;
    expect(Array.from(order.options).map((o) => o.value)).not.toContain('custom');
    fireEvent.change(order, { target: { value: 'unread_first' } });
    expect(useSettingsStore.getState().messageListOrder[0]?.criterion).toBe('unread');
  });

  it('a first group label that repeats the page title keeps its space but is hidden', () => {
    render(<KitoPageTitleProvider value="title"><MessageListSettings /></KitoPageTitleProvider>);
    const labels = Array.from(document.querySelectorAll('[data-kito-group-label]'));
    expect(labels[0].textContent).toBe('title');
    expect(labels[0].hasAttribute('data-kito-title-repeat')).toBe(true);
    expect(labels[0].getAttribute('aria-hidden')).toBe('true');
    expect(labels.slice(1).some((l) => l.hasAttribute('data-kito-title-repeat'))).toBe(false);
  });
});
