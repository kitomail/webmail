import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// kitomail (r5u, 17.12.2026): on the phone ⓘ in the selection bar opens the details of the one
// ticked item as a sheet; the ⋮ no longer offers the folder summary.

vi.mock('@/hooks/use-kito-phone', async (o) => ({ ...(await o<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => true }));
vi.mock('@/hooks/use-media-query', async (o) => ({ ...(await o<typeof import('@/hooks/use-media-query')>()), useMediaQuery: () => true, useIsMobile: () => true, useIsDesktop: () => false }));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { FilesHeader } = await import('../files-header');
const { KitoFileDetailsSheet } = await import('../kito-file-details-sheet');

afterEach(() => cleanup());

const noop = () => {};
const header = (count: number, onDetails = vi.fn()) => (
  <FilesHeader crumbs={[{ id: null, name: 'my_files', path: '/' }]} onNavigateCrumb={noop} onDropOnCrumb={noop} onMenuClick={noop}
    searchQuery="" onSearchChange={noop} searchInputRef={{ current: null }} sortKey="name" sortDir="asc" onSortChange={noop} viewMode="grid"
    onViewModeChange={noop} showDetails={false} onToggleDetails={noop} clipboardCount={0} onPaste={noop} onRefresh={noop} isLoading={false} compact
    onKitoSelect={noop}
    selection={count < 0 ? null : { count, fileCount: count, canOpen: true, canRename: true, canShare: true, onOpen: noop, onDownload: noop, onShare: noop, onRename: noop, onMoveTo: noop, onCut: noop, onCopy: noop, onDelete: noop, onClear: noop, onSelectAll: noop, pluginFiles: [], onDetails } as never} />
);

describe('ⓘ in the bar on the phone', () => {
  it('sits between Download and Delete and opens the details of the one ticked item', () => {
    const onDetails = vi.fn();
    render(header(1, onDetails));
    const labels = [...document.querySelectorAll('[data-kito-select-bar-inner] button')].map((b) => b.getAttribute('aria-label'));
    expect(labels.slice(0, 5)).toEqual(['files_share_button', 'move_to', 'download', 'details', 'delete']);
    fireEvent.click(screen.getByRole('button', { name: 'details' }));
    expect(onDetails).toHaveBeenCalledTimes(1);
  });

  it('is greyed out with more than one ticked', () => {
    render(header(2));
    expect((screen.getByRole('button', { name: 'details' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('replaces the folder summary in ⋮', () => {
    render(header(-1));
    fireEvent.click(screen.getAllByRole('button').find((b) => b.getAttribute('aria-haspopup') === 'menu')!);
    expect(screen.queryByText('details')).toBeNull();
    expect(screen.getByText('filters.select')).toBeTruthy();
  });
});

describe('the details sheet', () => {
  const file = { id: 'a', name: 'Notiz.txt', isDirectory: false, isSymlink: false, contentType: 'text/plain', contentLength: 2048, lastModified: '2026-12-17T13:00:00Z', blobId: 'b' };

  it('shows the name, kind and Bulwark\'s rows, without Bulwark\'s buttons', () => {
    render(<KitoFileDetailsSheet resource={file as never} path="/Notiz.txt" iconOptions={{ showIcons: true, coloredIcons: false, showThumbnails: true } as never} getImageUrl={async () => ''} onClose={noop} />);
    expect(document.querySelector('[data-kito-details-name]')!.textContent).toBe('Notiz.txt');
    const rows = [...document.querySelectorAll('[data-testid="kito-file-details-rows"] [data-kito-row-label]')].map((el) => el.firstChild?.textContent ?? el.textContent);
    expect(rows).toEqual(['type', 'size', 'modified', 'sharing', 'path']);
    expect(document.querySelector('[data-kito-row-sub]')!.textContent).toBe('/Notiz.txt');
    expect(screen.queryByText('download')).toBeNull();
    expect(screen.queryByText('preview')).toBeNull();
  });

  it('is closed without an item', () => {
    render(<KitoFileDetailsSheet resource={null} path="" iconOptions={{ showIcons: true } as never} getImageUrl={async () => ''} onClose={noop} />);
    expect(document.querySelector('[data-kito-details-name]')).toBeNull();
  });
});
