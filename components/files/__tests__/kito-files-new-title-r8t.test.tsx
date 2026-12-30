import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useFileStore, type FileResource } from '@/stores/file-store';
import { useSettingsStore } from '@/stores/settings-store';
import { DEFAULT_FILES_SETTINGS } from '@/lib/files-settings';
import type { IJMAPClient } from '@/lib/jmap/client-interface';

// kitomail r8t (29.12.2026): on the phone the sheet behind the round + names itself after the
// button, as it does when it is opened from the side bar.

vi.mock('@/lib/debug', () => ({ debug: { log: () => {}, warn: () => {}, error: () => {} } }));
vi.mock('@/components/settings/share-collection-dialog', () => ({ ShareCollectionDialog: () => null }));
vi.mock('@/lib/standalone-display', () => ({ canOpenUrlInNewWindow: () => false }));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { FileBrowser } = await import('../file-browser');
const realMatchMedia = window.matchMedia;

const docs = {
  id: 'd', name: 'Documents', serverName: 'Documents', isDirectory: true, contentType: '', contentLength: 0,
  lastModified: '2026-10-01T00:00:00Z', blobId: null, parentId: null,
} as unknown as FileResource;

beforeEach(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 767px') || query.includes('max-width: 1023px'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  localStorage.clear();
  act(() => { useSettingsStore.setState({ filesSettings: DEFAULT_FILES_SETTINGS }); });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.matchMedia = realMatchMedia; });

it('the sheet for new files has the title of its button', () => {
  const client = { listAllFileNodesAcrossAccounts: vi.fn(async () => []) } as unknown as IJMAPClient;
  act(() => {
    useFileStore.setState({ client, sharedRoots: [], allFolders: [docs], currentParentId: null, pathStack: [{ id: null, name: '' }], hasListed: true });
  });
  const noop = vi.fn(async () => {});
  render(
    <FileBrowser
      currentPath="/"
      resources={[docs]}
      isLoading={false}
      error={null}
      selectedResources={new Set()}
      uploadProgress={null}
      clipboard={null}
      onNavigate={vi.fn()}
      onToggleSelect={vi.fn()}
      onCreateFolder={noop}
      onUploadFolder={noop}
      onCancelUpload={vi.fn()}
      onDelete={noop}
      onBatchDelete={noop}
      onRename={noop}
      onBatchDownload={noop}
      onRefresh={noop}
      onClearSelection={vi.fn()}
      onCut={vi.fn()}
      onCopy={vi.fn()}
      onPaste={noop}
      onMoveTo={noop}
      onCreateFile={noop}
      onDuplicate={noop}
      getImageUrl={async () => ''}
      favorites={[]}
      recentFiles={[]}
      onToggleFavorite={vi.fn()}
      onOpenRecent={vi.fn()}
      onRenameNode={noop}
      onDeleteNode={noop}
      onDownloadNode={noop}
      onRevealNode={noop}
      onRemoveRecent={vi.fn()}
      client={client}
      ownAccountId="a"
      onPreviewFile={vi.fn()}
      onPreviewImage={vi.fn()}
      onDownload={noop}
      onShowFileInfo={vi.fn()}
      onSetSelection={vi.fn()}
      onUploadFiles={noop}
    />,
  );
  const plus = document.querySelector<HTMLElement>('[data-kito-plus]')!;
  expect(plus.getAttribute('aria-haspopup')).toBe('menu');
  fireEvent.click(plus);
  expect(document.querySelector('[data-kito-sheet-title]')?.textContent).toBe(plus.getAttribute('aria-label'));
});
