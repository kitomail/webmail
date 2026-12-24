import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (r7s, 24.12.2026): on the phone only the contacts around the screen are on the page.
// The list keeps its length, its letters and its place.

let phone = true;
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { ContactList } = await import('../contact-list');
const { kitoContactRange } = await import('../kito-contact-window');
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
  onMenuClick: vi.fn(), ...extra,
});

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-contact-id]')];
const ids = () => rows().map((row) => row.dataset.contactId);
/** The height the empty boxes and the drawn rows make together (rows are 66.72 px, unmeasured in jsdom). */
const length = () => [...document.querySelectorAll<HTMLElement>('[data-kito-contact-rows]')].reduce((sum, box) => sum
  + [...box.children].reduce((n, child) => n + (child.querySelector('[data-contact-id]') ? 66.72 : parseFloat((child as HTMLElement).style.height)), 0), 0);

beforeEach(() => {
  phone = true;
  useSettingsStore.setState({ groupContactsByLetter: true, sortContactsByLastName: false, density: 'regular' });
});

describe('the contact list on the phone draws only what is on screen', () => {
  it('has few rows, all letters, and its full length', () => {
    render(<ContactList {...props()} />);
    expect(rows().length).toBeGreaterThan(8);
    expect(rows().length).toBeLessThan(60);
    expect(ids()[0]).toBe('c0');
    expect(document.querySelectorAll('[data-kito-contact-group]')).toHaveLength(26);
    expect(length()).toBeCloseTo(1040 * 66.72, 0);
  });

  it('takes rows in blocks, within the list', () => {
    const range = (startIndex: number, endIndex: number, count = 1040) => {
      const all = kitoContactRange({ startIndex, endIndex, overscan: 8, count });
      return [all[0], all[all.length - 1]];
    };
    expect(range(0, 10)).toEqual([0, 19]);
    expect(range(20, 31)).toEqual([12, 39]);
    // The next rows on screen, the same rows on the page.
    expect(range(21, 31)).toEqual([12, 39]);
    expect(range(1030, 1039)).toEqual([1020, 1039]);
    expect(range(0, 1, 2)).toEqual([0, 1]);
    expect(kitoContactRange({ startIndex: 0, endIndex: 0, overscan: 8, count: 0 })).toEqual([]);
  });

  it('says how many there are and which one a row is', () => {
    render(<ContactList {...props()} />);
    expect(rows()[1]).toHaveAttribute('aria-posinset', '2');
    expect(rows()[1]).toHaveAttribute('aria-setsize', '1040');
  });

  it('puts a line above every row but a letter\'s first, and no classes around the rows', () => {
    render(<ContactList {...props({ selectedContactId: 'c40' })} />);
    const row = (id: string) => document.querySelector<HTMLElement>(`[data-contact-id="${id}"]`)!;
    expect(row('c39')).toHaveAttribute('data-kito-line');
    expect(row('c40')).not.toHaveAttribute('data-kito-line');
    expect(row('c41')).toHaveAttribute('data-kito-line');
    expect(row('c41').parentElement!.className).toBe('');
  });

  it('opens at the contact just closed', () => {
    render(<ContactList {...props({ selectedContactId: 'c700' })} />);
    expect(ids()).toContain('c700');
    expect(ids()).not.toContain('c0');
    expect(length()).toBeCloseTo(1040 * 66.72, 0);
    // Its row is under its own letter.
    const section = document.querySelector('[data-contact-id="c700"]')!.closest('section')!;
    expect(section).toHaveAttribute('aria-label', LETTERS[Math.floor(700 / 40)]);
  });

  it('follows the scrolling, and leaves rows already drawn alone', () => {
    render(<ContactList {...props()} />);
    const list = document.querySelector<HTMLElement>('[role="listbox"]')!.parentElement!;
    const kept = document.querySelector('[data-contact-id="c12"]');
    const go = (top: number) => act(() => { list.scrollTop = top; list.dispatchEvent(new Event('scroll')); });
    go(300);
    expect(document.querySelector('[data-contact-id="c12"]')).toBe(kept);
    go(40 * 66.72 * 20);
    expect(ids()).toContain('c800');
    expect(ids()).not.toContain('c12');
    expect(rows().length).toBeLessThan(60);
    expect(length()).toBeCloseTo(1040 * 66.72, 0);
  });

  it('searching, selecting and tapping act on all contacts', () => {
    const onSelectContact = vi.fn();
    const { rerender } = render(<ContactList {...props({ searchQuery: 'name 09', onSelectContact })} />);
    expect(ids()[0]).toBe('c900');
    fireEvent.click(rows()[3]);
    expect(onSelectContact).toHaveBeenCalledWith('c903');
    rerender(<ContactList {...props({ selectedContactIds: new Set(many.map((c) => c.id)) })} />);
    expect(rows()[0]).toHaveAttribute('aria-selected', 'true');
    expect(rows().length).toBeLessThan(60);
  });

  it('without letters: one run of rows, as long as all', () => {
    useSettingsStore.setState({ groupContactsByLetter: false });
    render(<ContactList {...props()} />);
    expect(document.querySelector('[data-kito-contact-group]')).toBeNull();
    expect(rows().length).toBeGreaterThan(8);
    expect(rows().length).toBeLessThan(60);
  });

  it('the wider layout keeps drawing all of them', () => {
    phone = false;
    render(<ContactList {...props()} />);
    expect(screen.getAllByRole('option')).toHaveLength(1040);
    expect(rows()[0]).not.toHaveAttribute('aria-posinset');
  });
});
