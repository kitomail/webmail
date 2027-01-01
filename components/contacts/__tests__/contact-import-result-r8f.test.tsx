import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';
import { ContactImportDialog } from '../contact-import-dialog';
import { ContactsSettings } from '@/components/settings/contacts-settings';
import { useContactStore } from '@/stores/contact-store';

// kitomail (r8f): a check mark only when every contact is in, and the import from Settings has the
// bar and Cancel as well.

const VCARD = ['Ada Lovelace', 'Bob Byte', 'Cy Code']
  .map((n) => ['BEGIN:VCARD', 'VERSION:3.0', `FN:${n}`, 'END:VCARD'].join('\r\n')).join('\r\n') + '\r\n';
const vcf = () => {
  const file = new File([VCARD], 'people.vcf', { type: 'text/vcard' });
  if (typeof file.text !== 'function') Object.defineProperty(file, 'text', { value: async () => VCARD });
  return file;
};
const short = () => document.querySelector('[data-kito-import-short]');
const go = async () => {
  await screen.findByText('Ada Lovelace');
  fireEvent.click(screen.getByRole('button', { name: 'import.import_button' }));
};

describe('the import\'s result (kitomail r8f)', () => {
  it('says how many of how many when some are missing, also where a toast says the rest', async () => {
    const onImported = vi.fn();
    const onClose = vi.fn();
    render(<ContactImportDialog existingContacts={[]} onImport={async () => 2} onImported={onImported} onClose={onClose} initialFile={vcf()} />);
    await go();
    await waitFor(() => expect(short()).not.toBeNull());
    expect(screen.getByText('import.progress')).toBeInTheDocument();
    expect(screen.queryByText('import.success')).toBeNull();
    expect(onImported).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('has the check mark when all are in', async () => {
    render(<ContactImportDialog existingContacts={[]} onImport={async (c) => c.length} onClose={vi.fn()} initialFile={vcf()} />);
    await go();
    expect(await screen.findByText('import.success')).toBeInTheDocument();
    expect(short()).toBeNull();
  });
});

describe('the import from Settings (kitomail r8f)', () => {
  let report: ((done: number) => void) | undefined;
  let signal: AbortSignal | undefined;
  let finish: ((n: number) => void) | undefined;
  beforeEach(() => {
    useContactStore.setState({
      contacts: [], supportsSync: false,
      importContacts: (_client, _contacts: ContactCard[], _book, _onNotImported, onProgress, s) => {
        report = onProgress;
        signal = s;
        return new Promise<number>((resolve) => { finish = resolve; });
      },
    });
  });

  it('shows how far it is, and Cancel stops it', async () => {
    const { container } = render(<ContactsSettings />);
    fireEvent.click(screen.getAllByRole('button', { name: /import\.title/ })[0]);
    const input = (container.querySelector('input[type="file"]') ?? document.querySelector('input[type="file"]')) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [vcf()] } });
    await go();
    await waitFor(() => expect(report).toBeDefined());
    act(() => report?.(2));
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');
    // In the row of the buttons, not in the scrolled list: a phone shows it without scrolling.
    expect(screen.getByRole('progressbar').parentElement).toContainElement(screen.getByRole('button', { name: 'form.cancel' }));
    expect(screen.getByRole('progressbar').parentElement).not.toContainElement(screen.getByText('Ada Lovelace'));
    fireEvent.click(screen.getByRole('button', { name: 'form.cancel' }));
    expect(signal?.aborted).toBe(true);
    await act(async () => { finish?.(2); });
    expect(screen.getByText('import.progress')).toBeInTheDocument();
  });
});
