import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';

// kitomail (r6c, 18.12.2026): a picture attached to a mail opens on the phone in the same picture
// view as a photo in Files (fitted between the bands; Fit and Rotate, no Print), upright and on its side.

const h = vi.hoisted(() => ({ phone: true, quer: false }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/hooks/use-device-policy', () => ({
  useDevicePolicy: () => ({ noDownloads: false, noPrint: false }),
  useStrictestDevices: () => ({ noDownloads: false, noPrint: false }),
}));
vi.mock('@/hooks/use-kito-phone', async (o) => {
  const real = await o<typeof import('@/hooks/use-kito-phone')>();
  const { useKitoQuer } = await import('@/hooks/use-kito-quer');
  return { ...real, useKitoPhone: () => h.phone || useKitoQuer(), isKitoPhone: () => h.phone };
});
vi.mock('@/hooks/use-kito-quer', async (o) => ({ ...(await o<typeof import('@/hooks/use-kito-quer')>()), useKitoQuerScreen: () => h.quer }));

const { KitoAttachmentPreview } = await import('../kito-attachment-preview');

const png = async () => ({ blob: new Blob(['x'], { type: 'image/png' }), contentType: 'image/png' });

afterEach(() => { cleanup(); h.phone = true; h.quer = false; vi.restoreAllMocks(); });

describe('mail picture attachment (r6c)', () => {
  it('upright on the phone: the picture view of Files, its own URL, no Print', async () => {
    const url = vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:pic');
    render(<KitoAttachmentPreview name="IMG_6102.png" onClose={() => {}} onDownload={() => {}} getFileContent={png} />);
    expect(document.querySelector('[data-kito-slides]')).not.toBeNull();
    await waitFor(() => expect(url).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'print' })).toBeNull();
    expect(screen.queryByLabelText('previous_file')).toBeNull();
  });

  it('on its side: the same picture view, bars by tap, no bar below', () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:pic');
    h.phone = false; h.quer = true;
    render(<KitoAttachmentPreview name="IMG_6102.png" onClose={() => {}} onDownload={() => {}} getFileContent={png} />);
    expect(document.querySelector('[data-kito-slides]')).not.toBeNull();
    expect(screen.getByRole('dialog')).toHaveAttribute('data-kito-quer-bars', 'off');
    expect(screen.queryByTestId('kito-preview-bar')).toBeNull();
  });

  it('on its side: none of the desktop\'s zoom tools over the picture (r7h)', async () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:pic');
    h.phone = false; h.quer = true;
    render(<KitoAttachmentPreview name="IMG_6102.png" onClose={() => {}} onDownload={() => {}} getFileContent={png} />);
    await waitFor(() => expect(document.querySelector('img[src="blob:pic"]')).not.toBeNull());
    expect(document.querySelector('[data-viewer-controls]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'zoom_in' })).toBeNull();
  });

  it('on the desktop Bulwark\'s preview as before', () => {
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:pic');
    h.phone = false;
    render(<KitoAttachmentPreview name="IMG_6102.png" onClose={() => {}} onDownload={() => {}} getFileContent={png} />);
    expect(document.querySelector('[data-kito-slides]')).toBeNull();
  });
});
