import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MobileHeader } from '../mobile-header';

// kitomail: ticked rows turn the phone bar into the selection's header (as on web1).
describe('MobileHeader selection (kitomail)', () => {
  it('shows the count, clears and selects all', () => {
    const onClear = vi.fn();
    const onSelectAll = vi.fn();
    const { container } = render(
      <MobileHeader
        title="Inbox"
        selection={{ label: '2 emails selected', clearLabel: 'Clear selection', selectAllLabel: 'Select all', onClear, onSelectAll }}
      />,
    );
    expect(container.querySelector('header[data-kito-select-head]')).not.toBeNull();
    expect(screen.getByText('2 emails selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(onSelectAll).toHaveBeenCalledTimes(1);
  });

  it('leaves out Select all when nothing more can be selected', () => {
    render(
      <MobileHeader title="Inbox" selection={{ label: '1 email selected', clearLabel: 'Clear selection', selectAllLabel: 'Select all', onClear: () => {} }} />,
    );
    expect(screen.queryByRole('button', { name: 'Select all' })).toBeNull();
  });

  it('is the normal bar without a selection', () => {
    const { container } = render(<MobileHeader title="Inbox" />);
    expect(container.querySelector('[data-kito-select-head]')).toBeNull();
  });
});
