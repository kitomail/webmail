import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (r9h, 01.01.2027): on a wider screen too, only the contacts around the screen are on
// the page. The list keeps its length and its letters; the keyboard still finds its row.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => false,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { ContactList } = await import('../contact-list');
const { useSettingsStore } = await import('@/stores/settings-store');

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const many: ContactCard[] = Array.from({ length: 1040 }, (_, i) => ({
  id: `c${i}`,
  addressBookIds: {},
  name: { components: [{ kind: 'given', value: `${LETTERS[Math.floor(i / 40)]}name ${String(i).padStart(4, '0')}` }], isOrdered: true },
  emails: { e0: { address: `c${i}@example.com` } },
}));

const props = (extra: Partial<Parameters<typeof ContactList>[0]> = {}): Parameters<typeof ContactList>[0] => ({
  contacts: many, selectedContactId: null, searchQuery: '', onSearchChange: vi.fn(), onSelectContact: vi.fn(), onCreateNew: vi.fn(),
  selectedContactIds: new Set<string>(), onToggleSelection: vi.fn(), onSelectRangeContacts: vi.fn(), onSelectAll: vi.fn(), onClearSelection: vi.fn(),
  onBulkDelete: vi.fn(), onBulkAddToGroup: vi.fn(), onBulkExport: vi.fn(), onEditContact: vi.fn(), onDeleteContact: vi.fn(), onAddContactToGroup: vi.fn(),
  ...extra,
});

const ids = () => [...document.querySelectorAll<HTMLElement>('[data-contact-id]')].map((row) => row.dataset.contactId);
const sections = () => [...document.querySelectorAll<HTMLElement>('section[role="group"]')];
/** Rows and empty boxes of a section, in px (a row is 65 px, unmeasured in jsdom). */
const tall = (section: HTMLElement) => [...section.children].slice(1).reduce((sum, child) => sum
  + (child.querySelector('[data-contact-id]') ? 65 : parseFloat((child as HTMLElement).style.height)), 0);

beforeEach(() => {
  useSettingsStore.setState({ groupContactsByLetter: true, sortContactsByLastName: false, density: 'regular' });
});

describe('the contact list on a wider screen draws only what is on screen', () => {
  it('has few rows, all letters in their order, and its full length', () => {
    render(<ContactList {...props()} />);
    expect(ids()[0]).toBe('c0');
    expect(ids().length).toBeGreaterThan(8);
    expect(ids().length).toBeLessThan(60);
    expect(sections().map((section) => section.firstElementChild?.textContent).join('')).toBe(LETTERS);
    for (const section of sections()) expect(tall(section)).toBeCloseTo(40 * 65, 0);
  });

  it('keeps the open contact\'s row on the page, in its place, however far away', () => {
    render(<ContactList {...props({ selectedContactId: 'c630' })} />);
    expect(ids()).toContain('c0');
    const row = document.querySelector<HTMLElement>('[data-contact-id="c630"]')!;
    expect(row.tabIndex).toBe(0);
    const section = row.closest<HTMLElement>('section')!;
    expect(section.getAttribute('aria-label')).toBe('P');
    // c600 is the first P: 30 rows above it, 9 below.
    const boxes = [...section.children].slice(1);
    expect(boxes.map((box) => (box.contains(row) ? 'row' : parseFloat((box as HTMLElement).style.height)))).toEqual([30 * 65, 'row', 9 * 65]);
  });

  it('draws a kept row once, and right where the drawn rows end', () => {
    const { rerender } = render(<ContactList {...props()} />);
    const last = ids().at(-1)!;
    const next = `c${Number(last.slice(1)) + 1}`;
    rerender(<ContactList {...props({ selectedContactId: next })} />);
    expect(ids().filter((id) => id === next)).toHaveLength(1);
    expect(tall(sections()[0])).toBeCloseTo(40 * 65, 0);
    expect(ids()).toEqual([...new Set(ids())]);
  });

  it('goes on from its row with the arrow keys, and to the end of the list', async () => {
    const onSelectContact = vi.fn();
    render(<ContactList {...props({ selectedContactId: 'c630', onSelectContact })} />);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowDown' });
    expect(onSelectContact).toHaveBeenLastCalledWith('c631');
    await act(async () => { fireEvent.keyDown(screen.getByRole('listbox'), { key: 'End' }); });
    expect(onSelectContact).toHaveBeenLastCalledWith('c1039');
    expect(ids()).toContain('c1039');
  });

  it('says how many there are and which one a row is', () => {
    render(<ContactList {...props()} />);
    const row = document.querySelector('[data-contact-id="c2"]')!;
    expect(row.getAttribute('aria-posinset')).toBe('3');
    expect(row.getAttribute('aria-setsize')).toBe('1040');
  });

  it('selects all of them, drawn or not', () => {
    const onSelectAll = vi.fn();
    render(<ContactList {...props({ onSelectAll })} />);
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'a', ctrlKey: true });
    expect(onSelectAll.mock.calls[0][0]).toHaveLength(1040);
  });

  it('has no letters where the setting is off', () => {
    useSettingsStore.setState({ groupContactsByLetter: false });
    render(<ContactList {...props()} />);
    expect(sections()).toHaveLength(0);
    expect(ids().length).toBeLessThan(60);
  });

  it('shows the hits of a search from the first on', () => {
    render(<ContactList {...props({ searchQuery: 'pname 0630' })} />);
    expect(ids()).toEqual(['c630']);
  });
});
