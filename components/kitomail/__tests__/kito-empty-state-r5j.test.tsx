import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Inbox } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

describe('EmptyState', () => {
  it('is marked for the phone, like the filters\' empty state (kitomail r5j)', () => {
    const { container } = render(
      <EmptyState icon={Inbox} title="No contacts yet" description="Add one." actions={<Button size="sm">New contact</Button>} />,
    );
    const panel = container.firstElementChild!;
    expect(panel).toHaveAttribute('data-kito-empty-panel');
    expect(panel.querySelector('[data-kito-empty-state] > [data-kito-empty-icon] svg')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'No contacts yet' })).toHaveAttribute('data-kito-empty-title');
    expect(screen.getByText('Add one.')).toHaveAttribute('data-kito-empty-text');
    expect(screen.getByRole('button', { name: 'New contact' }).parentElement).toHaveAttribute('data-kito-empty-actions');
  });
});
