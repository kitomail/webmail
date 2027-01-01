import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// kitomail (r5r, 17.12.2026, variant A): on the phone "Select" in ⋮ starts the selection mode.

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

describe('Select in ⋮ on the phone', () => {
  it('starts the selection mode', () => {
    const onKitoSelect = vi.fn();
    render(<KitoFilesHead {...props()} selection={null} onSelect={onKitoSelect} />);
    fireEvent.click(screen.getAllByRole('button').find((b) => b.getAttribute('aria-haspopup') === 'menu')!);
    fireEvent.click(screen.getByText('filters.select'));
    expect(onKitoSelect).toHaveBeenCalled();
  });

  it('is not there without something to select', () => {
    render(<KitoFilesHead {...props()} selection={null} />);
    fireEvent.click(screen.getAllByRole('button').find((b) => b.getAttribute('aria-haspopup') === 'menu')!);
    expect(screen.queryByText('filters.select')).toBeNull();
  });
});
