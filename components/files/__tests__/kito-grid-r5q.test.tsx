import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// kitomail (r5q, 17.12.2026, variant B, ticked like the list): the phone's grid as in Apple's
// Files - names on at most two lines, cut in the middle; a long press ticks a tile as in the list.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { FileGridView } = await import('../file-views');
const { twoLineName } = await import('../kito-two-line-name');

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const r = (name: string, dir = false) => ({ id: name, name, path: `/${name}`, isDirectory: dir, isSymlink: false, contentLength: 1000, lastModified: '2026-12-17T13:00:00Z', contentType: '' });
const handlers = { onSelectClick: vi.fn(), onToggleSelect: vi.fn(), onOpen: vi.fn(), onContextMenu: vi.fn(), onShare: vi.fn(), canShare: () => true, dragProps: () => ({}), onFocusItem: vi.fn() };
const grid = (selected: string[]) => render(
  <FileGridView resources={[r('Test1', true), r('a.jpg'), r('b.pdf')] as never} selected={new Set(selected)} focusedName={null} tabStopName={null}
    dropTarget={null} cutNames={new Set()} starredPaths={new Set()} pathOf={(x) => (x as unknown as { path: string }).path} touch
    iconOptions={{ showIcons: true, coloredIcons: false } as never} getImageUrl={async (n) => n} handlers={handlers as never} />,
);

describe('the grid on the phone', () => {
  it('ticks a tile with the small round box at the bottom right, without Bulwark\'s small boxes (r5r)', () => {
    grid(['Test1', 'b.pdf']);
    expect(document.querySelector('[data-kito-file-grid]')).not.toBeNull();
    const rings = [...document.querySelectorAll('[data-kito-ring]')];
    expect(rings).toHaveLength(3);
    const ticked = rings.filter((el) => el.hasAttribute('data-checked')).map((el) => el.closest('[data-resource]')!.getAttribute('data-resource'));
    expect(ticked).toEqual(['Test1', 'b.pdf']);
    expect(screen.queryAllByRole('button', { name: 'select_item' })).toHaveLength(0);
  });

  it('shows no round boxes outside the selection mode, and all of them in it with nothing ticked (r5r)', () => {
    grid([]);
    expect(document.querySelectorAll('[data-kito-ring]')).toHaveLength(0);
    cleanup();
    render(
      <FileGridView resources={[r('Test1', true), r('a.jpg')] as never} selected={new Set()} focusedName={null} tabStopName={null}
        dropTarget={null} cutNames={new Set()} starredPaths={new Set()} pathOf={(x) => (x as unknown as { path: string }).path} touch
        iconOptions={{ showIcons: true, coloredIcons: false } as never} getImageUrl={async (n) => n} handlers={handlers as never} selectMode />,
    );
    expect(document.querySelectorAll('[data-kito-ring]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-kito-ring][data-checked]')).toHaveLength(0);
  });

  it('shows the names in the two-line form', () => {
    grid([]);
    expect(document.querySelectorAll('[data-kito-two-line]')).toHaveLength(3);
    expect(document.querySelector('[data-resource="a.jpg"] [data-kito-two-line]')!.textContent).toBe('a.jpg');
  });
});

describe('a name on two lines', () => {
  const ten = (t: string) => t.length * 10;
  it('stays whole when it fits', () => {
    expect(twoLineName('abcdefghij', 50, ten)).toBe('abcdefghij');
  });
  it('is cut in the middle and keeps its end', () => {
    const cut = twoLineName('113535-orange-geometry-gradient-2560x1440.jpg', 100, ten);
    expect(cut).toBe('113535-oran…1440.jpg');
    expect(cut.length * 10).toBeLessThanOrEqual(200);
  });
});
