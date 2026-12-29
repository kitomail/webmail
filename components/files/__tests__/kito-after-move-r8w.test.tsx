import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { FileBrowser } from '../file-browser';
import { useFileStore, type FileResource } from '@/stores/file-store';
import { useSettingsStore } from '@/stores/settings-store';
import { DEFAULT_FILES_SETTINGS } from '@/lib/files-settings';
import type { IJMAPClient } from '@/lib/jmap/client-interface';

// kitomail r8w (29.12.2026): on the phone, the file next to one that was moved or deleted came up
// ticked. The next tap on the bin took it, a file nobody had picked.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/lib/debug', () => ({ debug: { log: () => {}, warn: () => {}, error: () => {} } }));
vi.mock('@/components/settings/share-collection-dialog', () => ({ ShareCollectionDialog: () => null }));
vi.mock('@/lib/standalone-display', () => ({ canOpenUrlInNewWindow: () => false }));

const file = (name: string) => ({
  id: name, name, serverName: name, isDirectory: false, contentType: 'text/plain', contentLength: 10,
  lastModified: '2026-10-01T00:00:00Z', blobId: `b-${name}`, parentId: null,
} as FileResource);

const client = { listAllFileNodesAcrossAccounts: vi.fn(async () => []) } as unknown as IJMAPClient;
const onSetSelection = vi.fn();

function browser(resources: FileResource[], currentPath = '/') {
  const noop = vi.fn(async () => {});
  return (
    <FileBrowser
      currentPath={currentPath} resources={resources} isLoading={false} error={null} selectedResources={new Set()} uploadProgress={null}
      clipboard={null} onNavigate={vi.fn()} onToggleSelect={vi.fn()} onCreateFolder={noop} onUploadFolder={noop}
      onCancelUpload={vi.fn()} onDelete={noop} onBatchDelete={noop} onRename={noop} onBatchDownload={noop} onRefresh={noop}
      onClearSelection={vi.fn()} onCut={vi.fn()} onCopy={vi.fn()} onPaste={noop} onMoveTo={noop} onCreateFile={noop}
      onDuplicate={noop} getImageUrl={async () => ''} favorites={[]} recentFiles={[]} onToggleFavorite={vi.fn()}
      onOpenRecent={vi.fn()} onRenameNode={noop} onDeleteNode={noop} onDownloadNode={noop} onRevealNode={noop}
      onRemoveRecent={vi.fn()} client={client} ownAccountId="a" onPreviewImage={vi.fn()} onDownload={noop}
      onShowFileInfo={vi.fn()} onUploadFiles={noop} onPreviewFile={vi.fn()} onSetSelection={onSetSelection}
    />
  );
}

const row = (name: string) => document.querySelector<HTMLElement>(`[data-resource="${name}"]`)!;

beforeEach(() => {
  localStorage.clear();
  onSetSelection.mockClear();
  act(() => {
    useSettingsStore.setState({ filesSettings: DEFAULT_FILES_SETTINGS });
    useFileStore.setState({ client, sharedRoots: [], allFolders: [], currentParentId: null, pathStack: [{ id: null, name: '' }], hasListed: true });
  });
});
afterEach(() => cleanup());

describe('after a file is moved or deleted on the phone', () => {
  it('ticks no other file', () => {
    const a = file('a.txt'), b = file('b.txt'), c = file('c.txt');
    const view = render(browser([a, b, c]));
    act(() => { row('b.txt').focus(); });
    view.rerender(browser([a, c]));
    expect(onSetSelection).not.toHaveBeenCalled();
    // Nor later, when the list changes again.
    view.rerender(browser([a]));
    expect(onSetSelection).not.toHaveBeenCalled();
  });
});
