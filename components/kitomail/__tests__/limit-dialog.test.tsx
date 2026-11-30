import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KitomailLimitDialog, showKitomailLimit } from '../limit-dialog';

// kitomail: a plan limit (Stalwart's overQuota) opens a window in the middle of
// the page instead of a toast at the bottom.

describe('KitomailLimitDialog', () => {
  it('stays closed until a limit is reported', () => {
    render(<KitomailLimitDialog />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('opens for the kind of item and closes with its one button', () => {
    render(<KitomailLimitDialog />);
    act(() => showKitomailLimit('folders'));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog.textContent).toMatch(/folders/);
    const buttons = dialog.querySelectorAll('button');
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
