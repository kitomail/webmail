import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FilePickerDialog } from '../file-picker-dialog';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { FileNode } from '@/lib/jmap/types';

// kitomail (11.12.2026): on the phone "Attach from Files" is a sheet like Add
// recipients: X, title, check mark; files in a card with a round choice on the right.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/lib/debug', () => ({ debug: { log: () => {}, warn: () => {}, error: () => {} } }));

const node = (id: string, name: string, parentId: string | null, extra: Partial<FileNode> = {}): FileNode => ({
  id, name, parentId, type: 'application/pdf', blobId: `blob-${id}`, size: 1000,
  created: '2026-10-01T00:00:00Z', modified: '2026-10-01T00:00:00Z', ...extra,
});
const TREE = [node('f-docs', 'Documents', null, { blobId: null, size: 0 }), node('f-report', 'report.pdf', 'f-docs'), node('f-invoice', 'invoice.pdf', null)];

describe('Attach from Files on the phone', () => {
  it('is a sheet whose check mark attaches the chosen files', async () => {
    const onPick = vi.fn();
    const client = { listAllFileNodesAcrossAccounts: vi.fn(async () => TREE) } as unknown as IJMAPClient;
    render(<FilePickerDialog client={client} onPick={onPick} onClose={vi.fn()} />);
    await screen.findByText('invoice.pdf');
    const save = document.querySelector<HTMLButtonElement>('[data-kito-sheet-save]')!;
    expect(save.disabled).toBe(true);
    expect(screen.queryByText('cancel')).toBeNull();
    const file = screen.getByRole('checkbox', { name: /invoice\.pdf/ });
    expect(file.querySelector('[data-kito-fp-choice]')).not.toBeNull();
    fireEvent.click(file);
    expect(file.getAttribute('aria-checked')).toBe('true');
    expect(save.disabled).toBe(false);
    fireEvent.click(save);
    expect(onPick).toHaveBeenCalledWith([expect.objectContaining({ id: 'f-invoice' })]);
  });

  it('opens a folder and goes back with the path', async () => {
    const client = { listAllFileNodesAcrossAccounts: vi.fn(async () => TREE) } as unknown as IJMAPClient;
    render(<FilePickerDialog client={client} onPick={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByText('Documents'));
    expect(await screen.findByText('report.pdf')).toBeTruthy();
    fireEvent.click(screen.getByText('my_files'));
    expect(await screen.findByText('invoice.pdf')).toBeTruthy();
  });
});
