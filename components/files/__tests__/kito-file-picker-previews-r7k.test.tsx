import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { FilePickerDialog } from '../file-picker-dialog';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { FileNode } from '@/lib/jmap/types';

// kitomail (r7k, 22.12.2026): "Attach from Files" on the phone shows pictures as Files' own list does.

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.on,
}));
vi.mock('@/lib/debug', () => ({ debug: { log: () => {}, warn: () => {}, error: () => {} } }));

const file = (id: string, name: string, type: string, extra: Partial<FileNode> = {}): FileNode => ({
  id, name, parentId: null, type, blobId: `r7k-${id}`, size: 1000,
  created: '2026-10-01T00:00:00Z', modified: '2026-10-01T00:00:00Z', ...extra,
});

function open(nodes: FileNode[], fetchBlob = vi.fn(async (_id: string, _name?: string, type?: string) => new Blob(['x'], { type }))) {
  const client = { listAllFileNodesAcrossAccounts: vi.fn(async () => nodes), fetchBlob } as unknown as IJMAPClient;
  render(<FilePickerDialog client={client} onPick={vi.fn()} onClose={vi.fn()} />);
  return fetchBlob;
}
const icon = (name: string) => screen.getByRole('checkbox', { name: new RegExp(name) }).querySelector('[data-kito-fp-icon]')!;

describe('pictures in the phone\'s file picker', () => {
  beforeEach(() => {
    phone.on = true;
    // Without it every row counts as on screen (Thumbnail).
    vi.stubGlobal('IntersectionObserver', undefined);
    URL.createObjectURL = vi.fn(() => 'blob:preview');
  });

  it('a picture shows itself, another file its symbol', async () => {
    const fetchBlob = open([file('a', 'lake.jpg', 'image/jpeg'), file('b', 'report.pdf', 'application/pdf')]);
    await screen.findByText('lake.jpg');
    await waitFor(() => expect(icon('lake.jpg').querySelector('img')?.getAttribute('src')).toBe('blob:preview'));
    expect(icon('report.pdf').querySelector('img')).toBeNull();
    expect(icon('report.pdf').querySelector('svg')).not.toBeNull();
    expect(fetchBlob).toHaveBeenCalledTimes(1);
    expect(fetchBlob).toHaveBeenCalledWith('r7k-a', 'lake.jpg', 'image/jpeg');
  });

  it('keeps the symbol for a very large picture and when the picture can\'t be loaded', async () => {
    const fetchBlob = open(
      [file('c', 'huge.png', 'image/png', { size: 16 * 1024 * 1024 }), file('d', 'broken.png', 'image/png')],
      vi.fn(async () => { throw new Error('gone'); }),
    );
    await screen.findByText('broken.png');
    await waitFor(() => expect(fetchBlob).toHaveBeenCalledTimes(1));
    expect(fetchBlob).toHaveBeenCalledWith('r7k-d', 'broken.png', 'image/png');
    for (const name of ['huge.png', 'broken.png']) {
      expect(icon(name).querySelector('img')).toBeNull();
      expect(icon(name).querySelector('svg')).not.toBeNull();
    }
  });

  it('an SVG never gets an address of this site: a data: URL', async () => {
    open([file('e', 'logo.svg', 'image/svg+xml')]);
    await screen.findByText('logo.svg');
    await waitFor(() => expect(icon('logo.svg').querySelector('img')?.getAttribute('src')).toMatch(/^data:image\/svg\+xml/));
  });

  it('the dialog on wider screens stays as it is', async () => {
    phone.on = false;
    const fetchBlob = open([file('f', 'lake.jpg', 'image/jpeg')]);
    await screen.findByText('lake.jpg');
    expect(document.querySelector('[role="checkbox"] img')).toBeNull();
    expect(fetchBlob).not.toHaveBeenCalled();
  });
});
