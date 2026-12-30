import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// kitomail (r5u, 17.12.2026): "Move to" shows a file with an arrow to the right everywhere
// (Mail, Files, Contacts, Tasks), no longer the folder with the arrow down that looked like Download.

vi.mock('@/hooks/use-kito-phone', async (o) => ({ ...(await o<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => true }));
vi.mock('@/hooks/use-media-query', async (o) => ({ ...(await o<typeof import('@/hooks/use-media-query')>()), useMediaQuery: () => true, useIsMobile: () => true, useIsDesktop: () => false }));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { MoveTo } = await import('@/components/icons');
const { FilesHeader } = await import('../files-header');

afterEach(() => cleanup());

describe('the Move to icon', () => {
  it('is the file with the arrow to the right', () => {
    const { container } = render(<MoveTo />);
    expect(container.querySelector('svg')!.getAttribute('class')).toContain('tabler-icon-file-arrow-right');
  });

  it('is used by the bar in Files on the phone, next to Download', () => {
    const noop = vi.fn();
    render(<FilesHeader crumbs={[{ id: null, name: 'my_files', path: '/' }]} onNavigateCrumb={noop} onDropOnCrumb={noop} onMenuClick={noop}
      searchQuery="" onSearchChange={noop} searchInputRef={{ current: null }} sortKey="name" sortDir="asc" onSortChange={noop} viewMode="grid"
      onViewModeChange={noop} showDetails={false} onToggleDetails={noop} clipboardCount={0} onPaste={noop} onRefresh={noop} isLoading={false} compact
      selection={{ count: 1, fileCount: 1, canOpen: true, canRename: true, canShare: true, onOpen: noop, onDownload: noop, onShare: noop, onRename: noop, onMoveTo: noop, onCut: noop, onCopy: noop, onDelete: noop, onClear: noop, onSelectAll: noop, pluginFiles: [] } as never} />);
    const move = screen.getByRole('button', { name: 'move_to' });
    expect(move.querySelector('svg')!.getAttribute('class')).toContain('tabler-icon-file-arrow-right');
    expect(move.querySelector('svg')!.getAttribute('class')).not.toContain('folder-down');
  });
});
