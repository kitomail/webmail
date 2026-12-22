import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { useSearchHistoryStore } from '@/stores/search-history-store';
import { SearchBox } from '../search-box';

// kitomail (r7j, 22.12.2026, variant B): on the phone the list under the pill starts with a row that
// runs the mail search. Before, mail was searched on Enter only and nothing said so; without a recent
// search or a person to match, the page under the pill was empty.

vi.mock('@/components/ui/avatar', () => ({ Avatar: () => null }));
vi.mock('@/stores/contact-store', () => {
  const state = {
    contacts: [], recentRecipients: [], directoryPrincipals: [],
    getAutocomplete: (query: string) => [{ name: 'Alice Doe', email: 'alice@example.com' }].filter((c) => c.name.toLowerCase().includes(query.toLowerCase())),
  };
  const hook = (sel?: (s: typeof state) => unknown) => (typeof sel === 'function' ? sel(state) : state);
  hook.getState = () => state;
  return { useContactStore: hook };
});

function Page({ phone = true, onSubmit = () => {} }: { phone?: boolean; onSubmit?: (query: string) => void }) {
  const [host, setHost] = React.useState<HTMLElement | null>(null);
  return (
    <>
      <SearchBox value="" onChange={() => {}} onSubmit={onSubmit} onClear={() => {}} onSelectContact={() => {}} suggestionsHost={phone ? host : undefined} />
      <div ref={setHost} data-testid="host" />
    </>
  );
}

const type = (text: string) => {
  const input = screen.getByRole('combobox');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: text } });
};
const row = () => screen.queryByTestId('kito-suggest-search');

describe('the search row in the phone\'s mail search', () => {
  beforeEach(() => useSearchHistoryStore.setState({ recentSearches: ['invoice'] }));

  it('comes first, above recent searches and people', () => {
    render(<Page />);
    type('i');
    const options = screen.getAllByRole('option');
    expect(options[0]).toBe(row());
    expect(options[0].textContent).toBe('search');
    expect(options.length).toBe(3);
  });

  it('is there when nothing else matches, and searches for the typed text', () => {
    const onSubmit = vi.fn();
    render(<Page onSubmit={onSubmit} />);
    type('zzz');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.mouseDown(row()!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith('zzz');
    expect(row()).toBeNull();
  });

  it('is not there without text: the recent searches alone', () => {
    render(<Page />);
    fireEvent.focus(screen.getByRole('combobox'));
    expect(row()).toBeNull();
    type('   ');
    expect(row()).toBeNull();
    expect(screen.getByText('invoice')).toBeTruthy();
  });

  it('is the phone\'s alone: the dropdown elsewhere stays as it is', () => {
    render(<Page phone={false} />);
    type('zzz');
    expect(screen.queryByRole('listbox')).toBeNull();
    type('i');
    expect(row()).toBeNull();
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });
});
