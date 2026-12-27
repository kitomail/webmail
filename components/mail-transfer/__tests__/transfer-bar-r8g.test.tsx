import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TransferBar } from '../transfer-progress';

/** kitomail (r8g): kitomail.css finds the bar, and the pause, by this attribute. */
describe('the bar of a mail import or export (r8g)', () => {
  it('names itself, and says when it waits', () => {
    const { rerender } = render(<TransferBar fraction={0.4} label="Progress" />);
    const bar = screen.getByRole('progressbar', { name: 'Progress' });
    expect(bar).toHaveAttribute('data-kito-transfer-bar', '');
    expect(bar).toHaveAttribute('aria-valuenow', '40');
    rerender(<TransferBar fraction={0.4} label="Progress" paused />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-kito-transfer-bar', 'paused');
  });
});
