import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, createEvent, fireEvent, render } from '@testing-library/react';

// kitomail (r5t, 17.12.2026, variant B): on the phone a long press on a picture is left to
// Apple's menu; elsewhere on the tile, and in the selection mode, it still ticks.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { FileGridView, FileListView } = await import('../file-views');

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const r = (name: string) => ({ id: name, name, path: `/${name}`, blobId: `b-${name}`, isDirectory: false, isSymlink: false, contentLength: 1000, lastModified: '2026-12-17T13:00:00Z', contentType: 'image/jpeg' });
const mkHandlers = () => ({ onSelectClick: vi.fn(), onToggleSelect: vi.fn(), onOpen: vi.fn(), onContextMenu: vi.fn(), onShare: vi.fn(), canShare: () => true, dragProps: () => ({}), onFocusItem: vi.fn() });
const common = (handlers: ReturnType<typeof mkHandlers>, selectMode = false) => ({
  resources: [r('a.jpg')] as never, selected: new Set<string>(), focusedName: null, tabStopName: null, dropTarget: null,
  cutNames: new Set<string>(), starredPaths: new Set<string>(), pathOf: (x: unknown) => (x as { path: string }).path, touch: true,
  iconOptions: { showIcons: true, coloredIcons: false, showThumbnails: true } as never, getImageUrl: async (n: string) => `blob:${n}`,
  handlers: handlers as never, selectMode,
  sortKey: 'name' as const, sortDir: 'asc' as const, onSort: vi.fn(), allSelected: false, someSelected: false, onToggleAll: vi.fn(),
});

const press = (el: Element) => {
  fireEvent.pointerDown(el, { pointerType: 'touch' });
  act(() => { vi.advanceTimersByTime(600); });
};

describe.each([['grid', FileGridView], ['list', FileListView]] as const)('a long press in the %s on the phone', (_, View) => {
  const picture = async () => {
    const img = await vi.waitFor(() => { const el = document.querySelector('[data-resource="a.jpg"] img'); if (!el) throw new Error('no picture'); return el; });
    vi.useFakeTimers();
    return img;
  };

  it('on the picture leaves Apple\'s menu alone and ticks nothing', async () => {
    const h = mkHandlers();
    render(<View {...common(h)} />);
    const img = await picture();
    press(img);
    expect(h.onToggleSelect).not.toHaveBeenCalled();
    const menu = createEvent.contextMenu(img);
    fireEvent(img, menu);
    expect(menu.defaultPrevented).toBe(false);
  });

  it('on the tile next to the picture still ticks', async () => {
    const h = mkHandlers();
    render(<View {...common(h)} />);
    await picture();
    press(document.querySelector('[data-resource="a.jpg"]')!);
    expect(h.onToggleSelect).toHaveBeenCalledTimes(1);
  });

  it('in the selection mode ticks also on the picture', async () => {
    const h = mkHandlers();
    render(<View {...common(h, true)} />);
    const img = await picture();
    press(img);
    expect(h.onToggleSelect).toHaveBeenCalledTimes(1);
  });
});
