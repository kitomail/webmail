import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEmailStore } from '@/stores/email-store';
import { useSettingsStore } from '@/stores/settings-store';

// kitomail (Style Guide, Ordner & Tags, 09.12.2026).

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'en' }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { OrganizeSettings } = await import('@/components/settings/organize-settings');

const rights = { mayRename: true, mayDelete: true, mayCreateChild: true };
const box = (id: string, name: string, role: string | null, parentId: string | null = null, sortOrder = 0) =>
  ({ id, name, role, parentId, sortOrder, isSubscribed: true, myRights: rights, totalEmails: 0, unreadEmails: 0 });

beforeEach(() => {
  useEmailStore.setState({
    mailboxes: [box('in', 'Inbox', 'inbox'), box('tr', 'Trash', 'trash'), box('p', 'Projekte', null, null, 1), box('r', 'Rechnungen', null, 'p', 1)] as never,
  });
  useSettingsStore.setState({ emailKeywords: [{ id: 'test', label: 'Test', color: 'red' }] });
});

describe('Folders and tags on the phone', () => {
  it('keeps system folders fixed and gives own folders a form and a grip', () => {
    render(<OrganizeSettings />);
    const inbox = screen.getByTestId('kito-folder-in');
    expect(inbox.hasAttribute('data-kito-folder-system')).toBe(true);
    expect(inbox.querySelector('[data-kito-grip]')).toBeNull();
    expect(inbox.querySelector('button')).toBeNull();
    const own = screen.getByTestId('kito-folder-r');
    expect(own.querySelector('[data-kito-grip]')).toBeTruthy();
    expect(own.getAttribute('style')).toContain('--kito-depth: 1');
  });

  it('leaves out what is fixed now', () => {
    render(<OrganizeSettings />);
    for (const label of ['hide_unsubscribed.label', 'standard_roles', 'nesting.label', 'sort_az', 'select_hint']) {
      expect(screen.queryByText(label)).toBeNull();
    }
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('opens a form sheet with the name and delete for an own folder', () => {
    render(<OrganizeSettings />);
    fireEvent.click(within(screen.getByTestId('kito-folder-p')).getByRole('button', { name: /Projekte/ }));
    const form = screen.getByTestId('kito-folder-form');
    expect((within(form).getByTestId('kito-folder-name') as HTMLInputElement).value).toBe('Projekte');
    expect(within(form).getByTestId('kito-folder-delete')).toBeTruthy();
  });

  it('creates a folder with the name only', () => {
    render(<OrganizeSettings />);
    fireEvent.click(screen.getByTestId('kito-folder-new'));
    const form = screen.getByTestId('kito-folder-form');
    expect(within(form).getByTestId('kito-folder-name')).toBeTruthy();
    expect(within(form).queryByTestId('kito-folder-delete')).toBeNull();
  });

  it('new tag: the name only; a tag: name, colour, visibility, delete', () => {
    render(<OrganizeSettings />);
    fireEvent.click(screen.getByTestId('kito-tag-new'));
    let form = screen.getByTestId('kito-tag-form');
    expect(within(form).queryByTestId('kito-tag-color')).toBeNull();
    fireEvent.change(within(form).getByTestId('kito-tag-name'), { target: { value: 'Neu' } });
    fireEvent.keyDown(within(form).getByTestId('kito-tag-name'), { key: 'Enter' });
    expect(useSettingsStore.getState().emailKeywords.map((k) => k.label)).toEqual(['Test', 'Neu']);

    fireEvent.click(screen.getByTestId('kito-tag-test'));
    form = screen.getByTestId('kito-tag-form');
    expect(within(form).getByTestId('kito-tag-color')).toBeTruthy();
    expect(within(form).getByTestId('kito-tag-visibility')).toBeTruthy();
    expect(within(form).getByTestId('kito-tag-delete')).toBeTruthy();
  });
});

describe('Settings search', () => {
  it('finds no folder roles, subscriptions or nested tags', async () => {
    const { tabSearchEntries } = await import('@/lib/settings-search');
    const labels = tabSearchEntries.organize.map((e) => e.label);
    expect(labels).toEqual(['settings.folders.folder_list', 'settings.keywords.title']);
  });
});
