import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FileResource } from '@/stores/file-store';

// kitomail (Style Guide, Files; 12.12.2026): on the phone the list has no column row and no
// ⋮ per row; a ticked file shows a check mark on its picture; selecting turns the head into
// Mail's selection head with the actions floating at the bottom; the search has ← in front.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/hooks/use-media-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-media-query')>()),
  useIsDesktop: () => false,
  useIsMobile: () => true,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { FileListView } = await import('../file-views');
const { KitoFilesHead } = await import('../kito-files-head');

const file = (name: string): FileResource => ({
  id: name, name, serverName: name, isDirectory: false, contentType: 'text/plain', contentLength: 10,
  lastModified: '2026-10-01T00:00:00Z', blobId: `b-${name}`, parentId: null,
} as FileResource);

const handlers = () => ({
  onSelectClick: vi.fn(), onToggleSelect: vi.fn(), onOpen: vi.fn(), onContextMenu: vi.fn(), onDownload: vi.fn(),
  onShare: vi.fn(), canShare: () => true, dragProps: () => ({}), onFocusItem: vi.fn(),
});

function renderList(selected: string[] = []) {
  return render(
    <FileListView
      resources={[file('a.txt'), file('b.txt')]} selected={new Set(selected)} focusedName={null} tabStopName={null}
      dropTarget={null} cutNames={new Set()} starredPaths={new Set()} pathOf={(r) => `/${r.name}`} touch
      iconOptions={{ showIcons: true, coloredIcons: false, showThumbnails: false }}
      getImageUrl={async () => ''} handlers={handlers()} sortKey="name" sortDir="asc" onSort={vi.fn()}
      allSelected={false} someSelected={selected.length > 0} onToggleAll={vi.fn()}
    />,
  );
}

const headerProps = () => {
  const noop = vi.fn();
  return {
    crumbs: [{ id: null, name: 'my_files', path: '/' }], onNavigateCrumb: noop, onDropOnCrumb: noop, onMenuClick: noop,
    searchQuery: '', onSearchChange: vi.fn(), searchInputRef: { current: null }, sortKey: 'name' as const, sortDir: 'asc' as const,
    onSortChange: noop, viewMode: 'list' as const, onViewModeChange: noop, showDetails: false, onToggleDetails: noop,
    clipboardCount: 0, onPaste: noop, onRefresh: noop, isLoading: false, compact: true,
  };
};

const selection = (extra = {}) => {
  const noop = vi.fn();
  return {
    count: 2, fileCount: 2, canOpen: false, canRename: false, canShare: false, onOpen: noop, onDownload: noop,
    onShare: noop, onRename: noop, onMoveTo: noop, onCut: noop, onCopy: noop, onDelete: vi.fn(), onClear: vi.fn(),
    onSelectAll: vi.fn(), pluginFiles: [], ...extra,
  };
};

afterEach(() => cleanup());

describe('files list on the phone', () => {
  it('has no column row, no select box and no ⋮ per row', () => {
    renderList();
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
    expect(screen.queryByLabelText(/more_actions/)).toBeNull();
    expect(document.querySelector('[data-kito-file-list]')).not.toBeNull();
    expect(document.querySelectorAll('[data-kito-file-row]')).toHaveLength(2);
  });

  it('shows a ticked file with a round box in front of its picture (r5r, 17.12.2026)', () => {
    renderList(['a.txt']);
    const rows = document.querySelectorAll('[data-kito-file-row]');
    expect(rows[0].hasAttribute('data-checked')).toBe(true);
    // Something is ticked: every row shows its round box, the ticked one filled; the picture stays free.
    expect(rows[0].querySelector('[data-kito-tick]')!.hasAttribute('data-checked')).toBe(true);
    expect(rows[1].querySelector('[data-kito-tick]')!.hasAttribute('data-checked')).toBe(false);
    expect(rows[0].querySelector('[data-kito-file-check]')).toBeNull();
  });

  it('shows no focus frame on a row (r4c)', () => {
    render(
      <FileListView
        resources={[file('a.txt')]} selected={new Set(['a.txt'])} focusedName="a.txt" tabStopName="a.txt"
        dropTarget={null} cutNames={new Set()} starredPaths={new Set()} pathOf={(r) => `/${r.name}`} touch
        iconOptions={{ showIcons: true, coloredIcons: false, showThumbnails: false }}
        getImageUrl={async () => ''} handlers={handlers()} sortKey="name" sortDir="asc" onSort={vi.fn()}
        allSelected={false} someSelected onToggleAll={vi.fn()}
      />,
    );
    expect(document.querySelector('[data-kito-file-row]')!.className).not.toContain('ring-');
  });
});

describe('files head on the phone', () => {
  it('turns into Mail\'s selection head with the actions floating at the bottom', () => {
    const sel = selection();
    render(<KitoFilesHead {...headerProps()} selection={sel} />);
    const head = document.querySelector('header[data-kito-select-head]') as HTMLElement;
    expect(head).not.toBeNull();
    fireEvent.click(within(head).getByText('select_all'));
    expect(sel.onSelectAll).toHaveBeenCalled();
    fireEvent.click(within(head).getByLabelText('clear_selection'));
    expect(sel.onClear).toHaveBeenCalled();
    const bar = screen.getByTestId('kito-files-select-bar');
    // r4c: two layers as in Mail - kitomail.css puts the glass on the outer one.
    expect(bar.parentElement!.parentElement!.hasAttribute('data-kito-select-bar')).toBe(true);
    const labels = within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['move_to', 'download', 'delete', 'more']);
    fireEvent.click(within(bar).getByLabelText('delete'));
    expect(sel.onDelete).toHaveBeenCalled();
    expect(screen.queryByRole('toolbar', { name: 'selection_actions' })).toBeNull();
  });

  it('the selection mode with nothing ticked shows "0 selected" and ✕ but no bar (r5r)', () => {
    render(<KitoFilesHead {...headerProps()} selection={selection({ count: 0, fileCount: 0 })} />);
    expect(document.querySelector('header[data-kito-select-head]')).not.toBeNull();
    expect(screen.queryByTestId('kito-files-select-bar')).toBeNull();
  });

  it('leaves Select all out once everything is ticked', () => {
    render(<KitoFilesHead {...headerProps()} selection={selection({ onSelectAll: undefined })} />);
    expect(screen.queryByText('select_all')).toBeNull();
  });

  it('keeps the trash on its own bar', () => {
    render(<KitoFilesHead {...headerProps()} selection={selection({ trash: true })} />);
    expect(document.querySelector('header[data-kito-select-head]')).toBeNull();
    expect(screen.getByRole('toolbar', { name: 'selection_actions' })).not.toBeNull();
  });

  it('opens the search in the same pill: no ←, ☰ and ⋮ stay, ✕ empties and closes (r4e)', () => {
    const props = headerProps();
    render(<KitoFilesHead {...props} selection={null} onMenuClick={vi.fn()} />);
    fireEvent.click(screen.getByLabelText('search_placeholder'));
    const head = document.querySelector('[data-kito-files-head]') as HTMLElement;
    expect(head.hasAttribute('data-kito-files-searching')).toBe(true);
    expect(head.hasAttribute('data-kito-files-search')).toBe(false);
    expect(document.querySelector('[data-kito-files-back]')).toBeNull();
    expect(within(head).getByRole('searchbox')).toBeInTheDocument();
    expect(within(head).getByLabelText('open_folder_tree')).toBeInTheDocument();
    expect(head.querySelector('nav')).toBeNull();
    fireEvent.click(within(head).getByTestId('search-clear'));
    expect(props.onSearchChange).toHaveBeenCalledWith('');
    expect(document.querySelector('[data-kito-files-searching]')).toBeNull();
  });
});

describe('files pill on the phone like Mail (r6r)', () => {
  it('holds ☰, a search field, ⋮ and no path or magnifier button', () => {
    render(<KitoFilesHead {...headerProps()} crumbs={[{ id: null, name: 'my_files', path: '/' }, { id: 't1', name: 'Test1', path: '/Test1' }]} selection={null} />);
    const head = document.querySelector('[data-kito-files-head]') as HTMLElement;
    expect(head.hasAttribute('data-kito-files-mailstyle')).toBe(true);
    expect(head.querySelector('nav')).toBeNull();
    expect(within(head).queryByText('Test1')).toBeNull();
    expect(within(head).getByLabelText('open_folder_tree')).toBeInTheDocument();
    const field = head.querySelector('[data-kito-files-search-open]') as HTMLElement;
    expect(field.textContent).toContain('search_placeholder');
    expect(within(head).getAllByLabelText('search_placeholder')).toHaveLength(1);
  });

  it('has no Paste or Empty trash button in the pill', () => {
    render(<KitoFilesHead {...headerProps()} clipboardCount={2} emptyTrash={{ onEmpty: vi.fn(), disabled: false }} selection={null} />);
    const head = document.querySelector('[data-kito-files-head]') as HTMLElement;
    expect(within(head).queryByTitle('paste_here')).toBeNull();
    expect(within(head).queryByTitle('empty_trash')).toBeNull();
  });

  it('offers Paste on top and Empty trash at the bottom of the ⋮, only while they apply', () => {
    const onPaste = vi.fn();
    const onEmpty = vi.fn();
    render(<KitoFilesHead {...headerProps()} clipboardCount={2} onPaste={onPaste} emptyTrash={{ onEmpty, disabled: false }} selection={null} />);
    fireEvent.click(screen.getAllByLabelText('more')[0]);
    const items = screen.getAllByRole('menuitem').map((el) => el.textContent ?? '');
    expect(items[0]).toContain('paste_count');
    // The shell's own entry (Notifications, 'title') follows the app's entries.
    expect(items[items.length - 2]).toContain('empty_trash');
    expect(items[items.length - 1]).toContain('title');
    fireEvent.click(screen.getByText('empty_trash'));
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });

  it('leaves them out of the ⋮ when there is nothing to paste and no trash', () => {
    render(<KitoFilesHead {...headerProps()} selection={null} />);
    fireEvent.click(screen.getAllByLabelText('more')[0]);
    expect(screen.queryByText('paste_count')).toBeNull();
    expect(screen.queryByText('empty_trash')).toBeNull();
  });
});

