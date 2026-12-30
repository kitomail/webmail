import { renderHook, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Email } from '@/lib/jmap/types';
import type { IJMAPClient } from '@/lib/jmap/client-interface';

// kitomail (12.12.2026): on a phone "Export as .eml" is gone from every message menu and
// from "E-Mail-Quelltext"; there Copy is a round button in the header beside the X (Variante B).

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { useMessageActionList } = await import('../message-actions');
const { KitoSourceSheet } = await import('../kito-source-sheet');

const email = {
  id: 'e1', threadId: 't1', mailboxIds: { inbox: true }, keywords: { $seen: true },
  subject: 'Hello', from: [{ name: 'Ann', email: 'ann@example.org' }], to: [], receivedAt: '2026-10-01T10:00:00Z',
  blobId: 'b1', size: 100, hasAttachment: false, preview: '',
} as unknown as Email;

describe('phone: no export, Copy in the header', () => {
  it('the message menu has no "Export as .eml" on a phone', () => {
    const { result } = renderHook(() => useMessageActionList({ email, onExport: () => {}, onPrint: () => {}, onViewSource: () => {} }));
    const keys = result.current.flatMap((entry) => (entry.kind === 'item' ? [entry.key] : []));
    expect(keys).not.toContain('export');
    expect(keys).toContain('print');
    expect(keys).toContain('view_source');
  });

  it('"E-Mail-Quelltext": round Copy button in the header, no footer, no export', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const fetchBlob = vi.fn().mockResolvedValue(new Blob(['Subject: Hi\r\n\r\nBody']));
    render(<KitoSourceSheet email={email} source={{ client: { fetchBlob } as unknown as IJMAPClient, accountId: undefined }} onClose={vi.fn()} />);
    await screen.findByTestId('email-source');
    const copy = screen.getByTestId('kito-source-copy');
    expect(copy.hasAttribute('data-kito-sheet-more')).toBe(true);
    expect(copy.closest('[data-kito-sheet-head]')).not.toBeNull();
    expect(screen.queryByText('export_email')).toBeNull();
    expect(document.querySelector('[data-kito-sheet-foot]')).toBeNull();
    await waitFor(() => expect(copy.hasAttribute('disabled')).toBe(false));
    fireEvent.click(copy);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Subject: Hi\r\n\r\nBody'));
    expect(screen.getByTestId('email-source').className).toContain('bg-card');
  });
});
