import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';

// kitomail (r5u, 17.12.2026): on touch a double tap opens nothing (Safari counted long press + tap
// to untick as a double tap and opened the file); with a mouse a double click still opens.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { FileGridView, FileListView } = await import('../file-views');

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const r = (name: string) => ({ id: name, name, path: `/${name}`, isDirectory: false, isSymlink: false, contentLength: 1000, lastModified: '2026-12-17T13:00:00Z', contentType: '' });
const mkHandlers = () => ({ onSelectClick: vi.fn(), onToggleSelect: vi.fn(), onOpen: vi.fn(), onContextMenu: vi.fn(), onShare: vi.fn(), canShare: () => true, dragProps: () => ({}), onFocusItem: vi.fn() });
const props = (handlers: ReturnType<typeof mkHandlers>, touch: boolean) => ({
  resources: [r('a.txt')] as never, selected: new Set<string>(), focusedName: null, tabStopName: null, dropTarget: null,
  cutNames: new Set<string>(), starredPaths: new Set<string>(), pathOf: (x: unknown) => (x as { path: string }).path, touch,
  iconOptions: { showIcons: true, coloredIcons: false } as never, getImageUrl: async (n: string) => n, handlers: handlers as never,
  sortKey: 'name' as const, sortDir: 'asc' as const, onSort: vi.fn(), allSelected: false, someSelected: false, onToggleAll: vi.fn(),
});

describe.each([['grid', FileGridView], ['list', FileListView]] as const)('a double tap in the %s', (_, View) => {
  it('opens nothing on touch', () => {
    const h = mkHandlers();
    render(<View {...props(h, true)} />);
    fireEvent.doubleClick(document.querySelector('[data-resource="a.txt"]')!);
    expect(h.onOpen).not.toHaveBeenCalled();
  });

  it('still opens with a mouse', () => {
    const h = mkHandlers();
    render(<View {...props(h, false)} />);
    fireEvent.doubleClick(document.querySelector('[data-resource="a.txt"]')!);
    expect(h.onOpen).toHaveBeenCalledTimes(1);
  });
});
