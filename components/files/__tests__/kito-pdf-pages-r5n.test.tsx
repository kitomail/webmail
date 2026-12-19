import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

// kitomail (r5n, 17.12.2026): on the phone a PDF is shown like the photos - page by page,
// each whole between the bands; up and down turns the page, sideways goes to the other files.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const destroyed: string[] = [];
vi.mock('@/lib/kito-pdf-pages', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/kito-pdf-pages')>()),
  openKitoPdf: async (blob: Blob) => {
    const name = await blob.text();
    return {
      pages: 3,
      render: async (n: number) => ({ url: `blob:${name}/${n}`, size: { w: 800, h: 1131 } }),
      destroy: () => { destroyed.push(name); },
    };
  },
}));

const { ImagePreviewModal } = await import('../image-preview-modal');
const { pageRenderScale, KITO_PDF_MAX_CANVAS_AREA } = await import('@/lib/kito-pdf-pages');

beforeEach(() => {
  destroyed.length = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(performance.now()); return 1; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const setup = (name = 'doc.pdf', previous: string | null = 'a.png', next: string | null = 'c.pdf') => {
  const getImageUrl = vi.fn(async (n: string) => `blob:test/${n}`);
  const getPdfBlob = vi.fn(async (n: string) => new Blob([n]));
  const onGo = vi.fn();
  const utils = render(<ImagePreviewModal name={name} onClose={vi.fn()} getImageUrl={getImageUrl} getPdfBlob={getPdfBlob} neighbours={{ previous, next, onGo }} />);
  return { getImageUrl, getPdfBlob, onGo, ...utils };
};
const count = () => document.querySelector<HTMLElement>('[data-kito-pdf-page]');
const page = () => document.querySelector<HTMLElement>('[data-kito-page="current"]')!;
const swipe = (img: HTMLElement, dx: number, dy: number, up = true) => {
  const box = img.parentElement as HTMLElement;
  fireEvent.pointerDown(img, { pointerId: 1, clientX: 200, clientY: 300, pointerType: 'touch', button: 0 });
  fireEvent.pointerMove(box, { pointerId: 1, clientX: 200 + dx, clientY: 300 + dy, pointerType: 'touch' });
  if (up) fireEvent.pointerUp(box, { pointerId: 1, clientX: 200 + dx, clientY: 300 + dy, pointerType: 'touch' });
};

describe('PDF pages in the phone preview', () => {
  it('opens on the first page, whole, with "1 of 3" in the bar instead of Fit and Rotate', async () => {
    const { getPdfBlob } = setup();
    const img = await screen.findByAltText('doc.pdf');
    expect(img).toHaveAttribute('src', 'blob:doc.pdf/1');
    expect(getPdfBlob).toHaveBeenCalledWith('doc.pdf');
    const bar = screen.getByTestId('kito-preview-bar');
    await waitFor(() => expect(count()).not.toBeNull());
    expect(bar.contains(count())).toBe(true);
    expect(count()!.dataset).toMatchObject({ page: '1', pages: '3' });
    expect(count()!.textContent).toBe('mv_position');
    expect(bar.querySelector('[data-viewer-controls]')).toBeNull();
  });

  it('an up swipe turns to the next page, which slides in from below', async () => {
    setup();
    const img = await screen.findByAltText('doc.pdf');
    swipe(img, 2, -100);
    expect(page().style.transform).toBe(`translateY(${-(window.innerHeight + 20)}px)`);
    expect(document.querySelector<HTMLElement>('[data-kito-page="next"]')!.style.transform)
      .toBe(`translateY(calc(100% + 20px + ${-(window.innerHeight + 20)}px))`);
    fireEvent.transitionEnd(page(), { propertyName: 'transform' });
    await waitFor(() => expect(screen.getByAltText('doc.pdf')).toHaveAttribute('src', 'blob:doc.pdf/2'));
    expect(count()!.dataset.page).toBe('2');
    // At rest only the one page is there - no strip between the pages.
    expect(document.querySelector('[data-kito-page="next"]')).toBeNull();
    expect(document.querySelector('[data-kito-page="previous"]')).toBeNull();
  });

  it('on the first page a pull down gives like a rubber band (c = 0.55) and springs back', async () => {
    setup();
    const img = await screen.findByAltText('doc.pdf');
    swipe(img, 0, 120, false);
    const h = window.innerHeight;
    const expected = (1 - 1 / ((120 * 0.55) / h + 1)) * h;
    const shown = Number(/translateY\((-?[\d.]+)px\)/.exec(page().style.transform)![1]);
    expect(shown).toBeCloseTo(expected, 3);
    fireEvent.pointerCancel(img.parentElement as HTMLElement, { pointerId: 1, clientX: 200, clientY: 420, pointerType: 'touch' });
    expect(page().style.transform).toBe('translateY(0px)');
    expect(count()!.dataset.page).toBe('1');
  });

  it('a sideways drag on a page still moves the file, not the page', async () => {
    setup();
    const img = await screen.findByAltText('doc.pdf');
    swipe(img, -30, 3, false);
    expect(document.querySelector<HTMLElement>('[data-kito-slide="current"]')!.style.transform).toBe('translateX(-30px)');
    expect(page().style.transform).toBe('');
  });

  it('a PDF beside a photo comes in as its first page, and is let go when it is no longer a neighbour', async () => {
    const { rerender, getImageUrl, getPdfBlob, onGo } = setup('a.png', null, 'b.pdf');
    await waitFor(() => expect(document.querySelector('[data-kito-slide="next"] img')).toHaveAttribute('src', 'blob:b.pdf/1'));
    rerender(<ImagePreviewModal name="z.png" onClose={vi.fn()} getImageUrl={getImageUrl} getPdfBlob={getPdfBlob} neighbours={{ previous: null, next: null, onGo }} />);
    expect(destroyed).toContain('b.pdf');
  });
});

describe('how large a page is drawn', () => {
  it('fits the box, sharp on the screen, with room to zoom in twice', () => {
    // A4 (595 x 842 pt) into 393 x 582 px at 2x: fitted to the width, drawn 4x.
    const scale = pageRenderScale({ w: 595, h: 842 }, { w: 393, h: 582 }, 2);
    expect(scale).toBeCloseTo((393 / 595) * 2 * 2, 6);
  });
  it('stays below the canvas limit of iOS', () => {
    const scale = pageRenderScale({ w: 595, h: 842 }, { w: 1200, h: 1700 }, 3);
    expect(595 * scale * 842 * scale).toBeLessThanOrEqual(KITO_PDF_MAX_CANVAS_AREA + 1);
  });
});
