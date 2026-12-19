import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

// kitomail (r5y, 18.12.2026): a text being read stays where it is when the page under the
// preview renders again. Files hands in a fresh getFileContent on every render; the file is loaded
// once per name, not again for each new function.

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/hooks/use-device-policy', () => ({
  useDevicePolicy: () => ({ noDownloads: false, noPrint: false }),
  useStrictestDevices: () => ({ noDownloads: false, noPrint: false }),
}));

const { FilePreviewModal } = await import('../file-preview-modal');

const text = () => ({ blob: new Blob(['Lorem ipsum dolor'], { type: 'text/plain' }), contentType: 'text/plain' });

describe('text preview (r5y)', () => {
  it('loads once per name, not again on a re-render with a new getFileContent', async () => {
    const load = vi.fn(async () => text());
    const { rerender } = render(<FilePreviewModal name="a.txt" onClose={() => {}} onDownload={() => {}} getFileContent={() => load()} />);
    await screen.findByText('Lorem ipsum dolor');
    rerender(<FilePreviewModal name="a.txt" onClose={() => {}} onDownload={() => {}} getFileContent={() => load()} />);
    rerender(<FilePreviewModal name="a.txt" onClose={() => {}} onDownload={() => {}} getFileContent={() => load()} />);
    expect(screen.getByText('Lorem ipsum dolor')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('another file loads anew, with the newest getFileContent', async () => {
    const first = vi.fn(async () => text());
    const second = vi.fn(async () => ({ blob: new Blob(['Zweite Datei'], { type: 'text/plain' }), contentType: 'text/plain' }));
    const { rerender } = render(<FilePreviewModal name="a.txt" onClose={() => {}} onDownload={() => {}} getFileContent={() => first()} />);
    await screen.findByText('Lorem ipsum dolor');
    rerender(<FilePreviewModal name="b.txt" onClose={() => {}} onDownload={() => {}} getFileContent={() => second()} />);
    await waitFor(() => expect(screen.getByText('Zweite Datei')).toBeInTheDocument());
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });
});
