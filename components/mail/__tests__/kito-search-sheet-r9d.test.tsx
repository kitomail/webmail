import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SEARCH_FILTERS } from '@/lib/jmap/search-utils';
import { useKitoPhoneSearch, type KitoPhoneSearchProps } from '@/components/mail/kito-phone-search';

// kitomail (r9d, 01.01.2027): the filter sheet and its stylesheets come with the search, not with
// the mail list. Mounted closed at the start it kept the first mails waiting for them.

vi.mock('next/dynamic', () => ({ default: () => function Dynamic({ isOpen }: { isOpen: boolean }) {
  return <div data-testid="filter-sheet" data-open={String(isOpen)} />;
} }));
vi.mock('@/components/layout/mobile-header', () => ({ MobileHeader: () => null }));

const props = (over: Partial<KitoPhoneSearchProps>): KitoPhoneSearchProps => ({
  phone: true, pageOpen: false, setPageOpen: vi.fn(), disabled: false, query: '', setQuery: vi.fn(), onSearch: vi.fn(),
  onClear: vi.fn(), onSelectContact: vi.fn(), filters: DEFAULT_SEARCH_FILTERS, setFilters: vi.fn(), clearFilters: vi.fn(),
  filtersOpen: false, toggleFilters: vi.fn(), runNow: vi.fn(async () => {}), runSoon: vi.fn(), run: vi.fn(), isWaiting: () => false,
  ...over,
});

function Host(p: Partial<KitoPhoneSearchProps>) {
  return <>{useKitoPhoneSearch(props(p)).page('Inbox')}</>;
}

describe('the filter sheet of the phone search', () => {
  it('is not mounted while nobody has searched', () => {
    render(<Host />);
    expect(screen.queryByTestId('filter-sheet')).toBeNull();
  });

  it('comes with the search, closed, and stays for the way back', () => {
    const { rerender } = render(<Host />);
    act(() => rerender(<Host pageOpen />));
    expect(screen.getByTestId('filter-sheet')).toHaveAttribute('data-open', 'false');
    act(() => rerender(<Host pageOpen filtersOpen />));
    expect(screen.getByTestId('filter-sheet')).toHaveAttribute('data-open', 'true');
    act(() => rerender(<Host />));
    expect(screen.getByTestId('filter-sheet')).toHaveAttribute('data-open', 'false');
  });

  it('opens where only the filters are asked for', () => {
    render(<Host filtersOpen />);
    expect(screen.getByTestId('filter-sheet')).toHaveAttribute('data-open', 'true');
  });
});
