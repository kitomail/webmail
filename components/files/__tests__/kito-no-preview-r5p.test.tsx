import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// kitomail (r5p, 17.12.2026, variant A): on the phone a file without a preview has Download
// at the top, as every other preview, and shows like the placeholder of a file sliding in.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { FileNoPreview } = await import('../file-no-preview');

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const resource = { id: 'r1', name: 'Lorem Ipsum.rtf', path: '/Lorem Ipsum.rtf', isDirectory: false, isSymlink: false, contentLength: 2400, lastModified: '', contentType: 'application/rtf' } as never;

describe('a file without a preview on the phone', () => {
  it('has Download once, at the top, and a one-colour icon', () => {
    const onDownload = vi.fn();
    render(<FileNoPreview resource={resource} onClose={vi.fn()} onDownload={onDownload} />);
    const downloads = screen.getAllByRole('button', { name: 'download' });
    expect(downloads).toHaveLength(1);
    expect(downloads[0].closest('[data-window-top-row]')).not.toBeNull();
    downloads[0].click();
    expect(onDownload).toHaveBeenCalled();
    const icon = screen.getByTestId('file-no-preview').querySelector('svg')!;
    expect(icon.getAttribute('class')).toContain('text-muted-foreground');
    expect(icon.getAttribute('class')).toContain('w-10');
  });
});
