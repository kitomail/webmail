import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOfflineStore } from '@/lib/offline/state';
import { ContactImportDialog, CONTACT_IMPORT_MAX_BYTES, formatImportSize } from '../contact-import-dialog';

// A .vcf opened from the OS: it parses in the browser, also without a connection.

const VCARD = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:Ada Lovelace', 'EMAIL:ada@example.org', 'END:VCARD', ''].join('\r\n');
const vcf = (body = VCARD) => {
  const file = new File([body], 'people.vcf', { type: 'text/vcard' });
  // jsdom's File has no text().
  if (typeof file.text !== 'function') Object.defineProperty(file, 'text', { value: async () => body });
  return file;
};

afterEach(() => {
  useOfflineStore.setState({ browserOffline: false, downServers: [] });
});

describe('ContactImportDialog with an initial file', () => {
  it('parses it at once and offers the cards', async () => {
    render(<ContactImportDialog existingContacts={[]} onImport={vi.fn()} onClose={vi.fn()} initialFile={vcf()} />);
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('parses it offline as well', async () => {
    useOfflineStore.setState({ browserOffline: true });
    render(<ContactImportDialog existingContacts={[]} onImport={vi.fn()} onClose={vi.fn()} initialFile={vcf()} />);
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('applies the size limit to it', async () => {
    // kitomail r4s: 50 MB (photos are made small before anything goes up).
    const big = new File(['x'], 'big.vcf');
    Object.defineProperty(big, 'size', { value: CONTACT_IMPORT_MAX_BYTES + 1 });
    render(<ContactImportDialog existingContacts={[]} onImport={vi.fn()} onClose={vi.fn()} initialFile={big} />);
    expect(await screen.findByText('import.file_too_large_size')).toBeInTheDocument();
  });

  it('reads a phone address book larger than 5 MB (r4s)', async () => {
    const body = VCARD;
    const file = vcf(body);
    Object.defineProperty(file, 'size', { value: 15 * 1000 * 1000 });
    render(<ContactImportDialog existingContacts={[]} onImport={vi.fn()} onClose={vi.fn()} initialFile={file} />);
    expect(await screen.findByText('Ada Lovelace')).toBeInTheDocument();
  });

  it('shows the file input without one', async () => {
    const { container } = render(<ContactImportDialog existingContacts={[]} onImport={vi.fn()} onClose={vi.fn()} />);
    expect(container.ownerDocument.querySelector('input[type="file"]')).not.toBeNull();
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
  });

  it('says the server is needed when the import fails offline', async () => {
    const onImport = vi.fn(async () => {
      useOfflineStore.setState({ browserOffline: true });
      throw new TypeError('Failed to fetch');
    });
    render(<ContactImportDialog existingContacts={[]} onImport={onImport} onClose={vi.fn()} initialFile={vcf()} />);
    await screen.findByText('Ada Lovelace');
    fireEvent.click(screen.getByRole('button', { name: 'import.import_button' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('contacts_need_server'));
  });

  it('calls a failed import failed while online', async () => {
    const onImport = vi.fn(async () => { throw new Error('server said no'); });
    render(<ContactImportDialog existingContacts={[]} onImport={onImport} onClose={vi.fn()} initialFile={vcf()} />);
    await screen.findByText('Ada Lovelace');
    fireEvent.click(screen.getByRole('button', { name: 'import.import_button' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('import.failed'));
  });

  it('names sizes as the file manager does', () => {
    expect(formatImportSize(14_900_000, 'de')).toBe('14,9 MB');
    expect(formatImportSize(CONTACT_IMPORT_MAX_BYTES, 'en')).toBe('50 MB');
  });
});
