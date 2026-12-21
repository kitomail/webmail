import { fireEvent } from '@testing-library/react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FileResource } from '@/stores/file-store';
import { FilesSidebar, type FilesSidebarProps } from '../files-sidebar';

// SR-09: the Files sidebar claimed tree roles without arrow keys. It is a
// list of buttons now, like the mail folders, with the open folder marked.

const folder = (id: string, name: string, parentId: string | null = null) =>
  ({ id, name, parentId, isDirectory: true, blobId: null }) as unknown as FileResource;

function renderSidebar(overrides: Partial<FilesSidebarProps> = {}) {
  const noop = vi.fn();
  const props = {
    currentParentId: 'docs',
    currentPath: '/Docs',
    allFolders: [folder('docs', 'Docs'), folder('old', 'Old', 'docs'), folder('pics', 'Pictures')],
    sharedRoots: [],
    favorites: [],
    recentFiles: [],
    canCreate: false,
    onNavigate: noop, onOpenRecent: noop, onUploadFiles: noop, onUploadFolder: noop, onNewFolder: noop,
    onNewTextFile: noop, onToggleFavorite: noop, onDropItems: noop, canShare: () => false, onShare: noop,
    onCreateIn: noop, onRenameFolder: noop, onDeleteFolder: noop, onRevealRecent: noop,
    onDownloadRecent: noop, onRemoveRecent: noop,
    ...overrides,
  } as FilesSidebarProps;
  return render(<FilesSidebar {...props} />);
}

describe('Files sidebar semantics', () => {
  it('has no tree roles', () => {
    renderSidebar();
    expect(screen.queryByRole('tree')).toBeNull();
    expect(screen.queryByRole('treeitem')).toBeNull();
  });

  it('marks the open folder as current, and only that one', () => {
    renderSidebar();
    const current = screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent('Docs');
  });

  it('tells whether an expander is open', () => {
    renderSidebar();
    for (const toggle of screen.getAllByRole('button', { name: /expand_folder|collapse_folder/ })) {
      expect(toggle).toHaveAttribute('aria-expanded');
    }
  });
});

describe('Files sidebar - the phone drawer like Mail (kitomail r6s)', () => {
  it('keeps Bulwark\'s head without kitoDrawer', () => {
    const { container } = renderSidebar({ canCreate: true });
    expect(container.querySelector('[data-kito-drawer]')).toBeNull();
    expect(container.querySelector('[data-kito-drawer-head]')).toBeNull();
  });

  it('has Mail\'s head with the app\'s name, a + with the New menu, the X, and marks the chosen row', () => {
    const onClose = vi.fn();
    const { container } = renderSidebar({ canCreate: true, kitoDrawer: { onClose, onOpenAbout: vi.fn() } });
    expect(container.querySelector('[data-kito-drawer]')).not.toBeNull();
    expect(container.querySelector('[data-kito-drawer-login]')?.textContent).toBe('title');
    expect(container.querySelector('[data-kito-drawer-body]')).not.toBeNull();
    const plus = container.querySelector('[data-kito-drawer-create]') as HTMLElement;
    fireEvent.click(plus);
    expect(screen.getAllByRole('menuitem').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    const chosen = container.querySelectorAll('[data-kito-row][data-selected="true"]');
    expect(chosen).toHaveLength(1);
    expect(chosen[0].textContent).toContain('Docs');
  });

  it('has no + when nothing can be made here', () => {
    const { container } = renderSidebar({ canCreate: false, kitoDrawer: { onClose: vi.fn(), onOpenAbout: vi.fn() } });
    expect(container.querySelector('[data-kito-drawer-create]')).toBeNull();
  });
});
