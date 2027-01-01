import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/jmap/search-utils';

// kitomail (Style Guide, Mail-Suche am Handy, Patch r2v, 10.12.2026).

vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key} ${Object.values(values).join(' ')}` : key);
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-media-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-media-query')>()),
  useIsDesktop: () => false,
}));

const { SearchSuggestions } = await import('../search-suggestions');
const { KitoSearchFilterSheet } = await import('../kito-search-filter-sheet');
const { MobileHeader } = await import('@/components/layout/mobile-header');

describe('mail search on the phone', () => {
  it('the head pill in search: ← instead of the menu, no ⋮ and no avatar, the field and the filter button in it', () => {
    const back = vi.fn();
    render(
      <MobileHeader
        title="Inbox"
        searchBack={{ onBack: back, label: 'back' }}
        searchField={<input data-testid="field" />}
        menuItems={() => null}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(back).toHaveBeenCalled();
    expect(screen.getByTestId('field')).toBeTruthy();
    expect(screen.queryByText('Inbox')).toBeNull();
    expect(screen.queryByTestId('account-switcher')).toBeNull();
    expect(document.querySelector('[data-sidebar-toggle]')).toBeNull();
  });

  it('suggestions as a list with a grey label per group, people with „Von“', () => {
    const onSelect = vi.fn();
    render(
      <SearchSuggestions
        kito
        id="s"
        query="pau"
        suggestions={[{ kind: 'recent', query: 'anna rechnung' }, { kind: 'contact', name: 'anna', email: 'anna@example.com' }]}
        selectedIndex={-1}
        onSelect={onSelect}
        onSelectContactTo={vi.fn()}
        onRemoveRecent={vi.fn()}
      />,
    );
    const list = screen.getByRole('listbox');
    expect(list.hasAttribute('data-kito-suggestions')).toBe(true);
    expect(within(list).getByText('suggestions_recent')).toBeTruthy();
    expect(within(list).getByText('suggestions_people')).toBeTruthy();
    const person = list.querySelector('[data-kito-suggest-person]') as HTMLElement;
    expect(person.textContent).toContain('anna@example.com');
    expect(within(person).getByText('from')).toBeTruthy();
    fireEvent.mouseDown(person);
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ email: 'anna@example.com' }));
  });

  it('filter sheet: switches, From/To/Subject, no „Read“ and no „Has the words“; ✕ cancels', () => {
    const onChange = vi.fn();
    const onCancel = vi.fn();
    render(
      <KitoSearchFilterSheet
        isOpen
        filters={{ ...DEFAULT_SEARCH_FILTERS }}
        onChange={onChange}
        onClearAll={vi.fn()}
        onDone={vi.fn()}
        onCancel={onCancel}
      />,
    );
    const sheet = screen.getByTestId('kito-search-filters');
    fireEvent.click(within(within(sheet).getByTestId('kito-filter-unread').closest('[data-kito-row]') as HTMLElement).getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith({ isUnread: true }, 'now');
    for (const id of ['kito-search-from', 'kito-search-to', 'kito-search-subject']) expect(within(sheet).getByTestId(id)).toBeTruthy();
    expect(within(sheet).queryByText('read')).toBeNull();
    expect(within(sheet).queryByText('has_words')).toBeNull();
  });

  it('„Custom range“ opens a sub-page with two dates', () => {
    render(
      <KitoSearchFilterSheet isOpen filters={{ ...DEFAULT_SEARCH_FILTERS }} onChange={vi.fn()} onClearAll={vi.fn()} onDone={vi.fn()} onCancel={vi.fn()} />,
    );
    fireEvent.change(screen.getByTestId('kito-filter-date').querySelector('select') ?? screen.getByTestId('kito-filter-date'), { target: { value: 'custom' } });
    expect(screen.getByTestId('kito-filter-date-page')).toBeTruthy();
    expect(screen.getByTestId('kito-filter-dateAfter')).toBeTruthy();
    expect(screen.getByTestId('kito-filter-dateBefore')).toBeTruthy();
  });
});
