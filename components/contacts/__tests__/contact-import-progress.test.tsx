import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';
import { ContactImportDialog } from '../contact-import-dialog';

// kitomail r4t: while the cards go up one by one, a bar and the count under
// the list say how far the import is (variant B).

const VCARD = ['Ada Lovelace', 'Bob Byte', 'Cy Code']
  .map((n) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${n}`, 'END:VCARD'].join('\r\n'))
  .join('\r\n') + '\r\n';

const vcf = () => {
  const file = new File([VCARD], 'people.vcf', { type: 'text/vcard' });
  if (typeof file.text !== 'function') Object.defineProperty(file, 'text', { value: async () => VCARD });
  return file;
};

describe('ContactImportDialog progress (r4t)', () => {
  it('shows a bar and "done of total" while importing, and the selection again after', async () => {
    let report: ((done: number) => void) | undefined;
    let finish: ((n: number) => void) | undefined;
    const onImport = vi.fn((_cards: ContactCard[], _book?: string, _onNotImported?: unknown, onProgress?: (done: number) => void) => {
      report = onProgress;
      return new Promise<number>((resolve) => { finish = resolve; });
    });
    render(<ContactImportDialog existingContacts={[]} onImport={onImport} onClose={vi.fn()} initialFile={vcf()} />);
    await screen.findByText('Ada Lovelace');
    fireEvent.click(screen.getByRole('button', { name: 'import.import_button' }));
    await waitFor(() => expect(onImport).toHaveBeenCalled());

    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuemax', '3');
    expect(bar).toHaveAttribute('aria-valuenow', '0');

    act(() => report?.(2));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    expect((screen.getByRole('progressbar').firstElementChild as HTMLElement).style.width).toBe('66.7%');
    expect(screen.getAllByText('import.progress').length).toBeGreaterThan(0);

    await act(async () => { finish?.(3); });
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('lets Cancel stop a running import; what is in stays and is counted (r4u)', async () => {
    let signal: AbortSignal | undefined;
    let finish: ((n: number) => void) | undefined;
    const onImport = vi.fn((_cards: ContactCard[], _book?: string, _onNotImported?: unknown, _onProgress?: (done: number) => void, s?: AbortSignal) => {
      signal = s;
      return new Promise<number>((resolve) => { finish = resolve; });
    });
    const onImported = vi.fn();
    const onClose = vi.fn();
    render(<ContactImportDialog existingContacts={[]} onImport={onImport} onImported={onImported} onClose={onClose} initialFile={vcf()} />);
    await screen.findByText('Ada Lovelace');
    fireEvent.click(screen.getByRole('button', { name: 'import.import_button' }));
    await waitFor(() => expect(onImport).toHaveBeenCalled());

    const cancel = screen.getByRole('button', { name: 'form.cancel' });
    expect(cancel).not.toBeDisabled();
    fireEvent.click(cancel);
    expect(signal?.aborted).toBe(true);
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => { finish?.(1); });
    expect(onImported).toHaveBeenCalledWith(1, undefined);
  });
});
