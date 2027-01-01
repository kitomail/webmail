import { fireEvent, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IdentityForm } from '@/components/identity/identity-form';

// kitomail (08.12.2026): "Auto BCC" is hidden on every device. An address that
// already has one keeps it when it is saved: hidden, not dropped.

describe('Auto BCC hidden', () => {
  it('has no Auto BCC field', () => {
    const { container } = render(<IdentityForm onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(container.querySelector('#identity-bcc')).toBeNull();
    expect(container.querySelector('#identity-reply-to')).toBeTruthy();
  });

  it('keeps the BCC an address already has when it is saved', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <IdentityForm
        identity={{ id: 'i1', name: 'Ann', email: 'ann@example.com', mayDelete: true, bcc: [{ name: null, email: 'arch@example.com' }] } as never}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].bcc).toEqual([{ email: 'arch@example.com' }].map((a) => expect.objectContaining(a)));
  });
});
