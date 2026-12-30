import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';

// kitomail (r5s, 17.12.2026): "Select" first in ⋮; the mode ends by itself at 0 once something was ticked.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/hooks/use-media-query', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-media-query')>()),
  useMediaQuery: () => true,
  useIsMobile: () => true,
  useIsDesktop: () => false,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { KitoFilesHead } = await import('../kito-files-head');
const { useKitoSelectMode } = await import('../kito-select-mode');

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const props = () => {
  const noop = vi.fn();
  return {
    crumbs: [{ id: null, name: 'my_files', path: '/' }], onNavigateCrumb: noop, onDropOnCrumb: noop, onMenuClick: noop,
    searchQuery: '', onSearchChange: vi.fn(), searchInputRef: { current: null }, sortKey: 'name' as const, sortDir: 'asc' as const,
    onSortChange: noop, viewMode: 'grid' as const, onViewModeChange: noop, showDetails: false, onToggleDetails: noop,
    clipboardCount: 0, onPaste: noop, onRefresh: noop, isLoading: false, compact: true,
  };
};

describe('⋮ on the phone', () => {
  it('shows Select first, before Sort by', () => {
    render(<KitoFilesHead {...props()} selection={null} onSelect={vi.fn()} />);
    fireEvent.click(screen.getAllByRole('button').find((b) => b.getAttribute('aria-haspopup') === 'menu')!);
    const select = screen.getByText('filters.select');
    const sort = screen.getByText('sort_by');
    expect(select.compareDocumentPosition(sort) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the selection mode', () => {
  const setup = () => renderHook(({ n, path }) => useKitoSelectMode(n, path), { initialProps: { n: 0, path: '/' } });

  it('ends by itself when the last tick goes', () => {
    const h = setup();
    h.rerender({ n: 2, path: '/' });
    expect(h.result.current[0]).toBe(true);
    h.rerender({ n: 1, path: '/' });
    expect(h.result.current[0]).toBe(true);
    h.rerender({ n: 0, path: '/' });
    expect(h.result.current[0]).toBe(false);
  });

  it('started with Select stays open with nothing ticked', () => {
    const h = setup();
    act(() => { h.result.current[1](true); });
    h.rerender({ n: 0, path: '/' });
    expect(h.result.current[0]).toBe(true);
    h.rerender({ n: 1, path: '/' });
    h.rerender({ n: 0, path: '/' });
    expect(h.result.current[0]).toBe(false);
  });

  it('ends in another folder', () => {
    const h = setup();
    act(() => { h.result.current[1](true); });
    h.rerender({ n: 0, path: '/Test1' });
    expect(h.result.current[0]).toBe(false);
  });
});
