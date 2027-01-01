import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';

// kitomail (r5z, 18.12.2026, variant A): a mail's attachment is previewed like a file in Files -
// upright on the phone a PDF page by page (r5n), held on its side the phone's view (r5x).

const h = vi.hoisted(() => ({ phone: true, quer: false }));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/hooks/use-device-policy', () => ({
  useDevicePolicy: () => ({ noDownloads: false, noPrint: false }),
  useStrictestDevices: () => ({ noDownloads: false, noPrint: false }),
}));
vi.mock('@/hooks/use-kito-phone', async (o) => {
  const real = await o<typeof import('@/hooks/use-kito-phone')>();
  const { useKitoQuer } = await import('@/hooks/use-kito-quer');
  return { ...real, useKitoPhone: () => { const quer = useKitoQuer(); return h.phone || quer; } };
});
vi.mock('@/hooks/use-kito-quer', async (o) => ({ ...(await o<typeof import('@/hooks/use-kito-quer')>()), useKitoQuerScreen: () => h.quer }));
vi.mock('@/lib/kito-pdf-pages', () => ({ openKitoPdf: () => new Promise(() => {}) }));

const { KitoAttachmentPreview } = await import('../kito-attachment-preview');
const { KITO_QUER_ATTR } = await import('@/hooks/use-kito-quer');

const pdf = async () => ({ blob: new Blob(['%PDF-1.7'], { type: 'application/pdf' }), contentType: 'application/pdf' });
const text = async () => ({ blob: new Blob(['Lorem ipsum'], { type: 'text/plain' }), contentType: 'text/plain' });

afterEach(() => { cleanup(); h.phone = true; h.quer = false; });

describe('mail attachment preview (r5z)', () => {
  it('upright on the phone a PDF opens page by page, like in Files', async () => {
    render(<KitoAttachmentPreview name="Register.pdf" onClose={() => {}} onDownload={() => {}} getFileContent={pdf} />);
    expect(document.querySelector('[data-kito-slides]')).not.toBeNull();
    expect(screen.queryByTestId('kito-preview-bar')?.querySelectorAll('[aria-label="previous_file"]').length ?? 0).toBe(0);
  });

  it('upright a text stays Bulwark\'s preview', async () => {
    render(<KitoAttachmentPreview name="a.txt" onClose={() => {}} onDownload={() => {}} getFileContent={text} />);
    await screen.findByText('Lorem ipsum');
    expect(document.querySelector('[data-kito-slides]')).toBeNull();
  });

  it('on its side it keeps the phone view: bars by tap, a PDF fills the width (pdf.js), <html> marked', async () => {
    h.phone = false; h.quer = true;
    render(<KitoAttachmentPreview name="Register.pdf" onClose={() => {}} onDownload={() => {}} getFileContent={pdf} />);
    const shell = screen.getByRole('dialog');
    expect(shell).toHaveAttribute('data-kito-preview');
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'off');
    expect(document.documentElement.hasAttribute(KITO_QUER_ATTR)).toBe(true);
    await waitFor(() => expect(document.querySelector('[data-kito-quer-pdf]')).not.toBeNull());
    expect(screen.queryByTestId('kito-preview-bar')).toBeNull();
    cleanup();
    expect(document.documentElement.hasAttribute(KITO_QUER_ATTR)).toBe(false);
  });

  it('on the desktop it is Bulwark\'s preview as before', async () => {
    h.phone = false;
    render(<KitoAttachmentPreview name="Register.pdf" onClose={() => {}} onDownload={() => {}} getFileContent={pdf} />);
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-kito-preview');
    expect(document.querySelector('[data-kito-slides]')).toBeNull();
  });

  it('both places in Mail that preview an attachment use it', () => {
    for (const f of ['components/mail/mail-dialogs.tsx', 'components/email/in-app-blob-preview.tsx']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).toMatch(/@\/components\/files\/kito-attachment-preview/);
      expect(src, f).not.toMatch(/import\("@\/components\/files\/file-preview-modal"\)|from "@\/components\/files\/file-preview-modal"/);
    }
  });
});
