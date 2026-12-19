import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// kitomail (r5o, 17.12.2026, "all files"): on the phone every preview goes sideways to the
// folder's other files like the photos do; the file coming in shows as itself (a photo) or as
// its placeholder (icon, name, size), and a photo that slid in is there at once.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { FilePreviewModal } = await import('../file-preview-modal');
const { ImagePreviewModal } = await import('../image-preview-modal');

beforeEach(() => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(performance.now()); return 1; });
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:text');
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const sizes: Record<string, number> = { 'a.png': 1200, 'c.zip': 2048 };
const setup = (previous: string | null = 'a.png', next: string | null = 'c.zip') => {
  const onGo = vi.fn();
  const imageUrl = vi.fn(async (n: string) => `blob:test/${n}`);
  const neighbours = { previous, next, onGo, peek: { imageUrl, size: (n: string) => sizes[n] } };
  const utils = render(
    <FilePreviewModal name="b.txt" onClose={vi.fn()} onDownload={vi.fn()}
      getFileContent={async () => ({ blob: new Blob(['Hello'], { type: 'text/plain' }), contentType: 'text/plain' })}
      neighbours={neighbours} />,
  );
  return { onGo, imageUrl, neighbours, ...utils };
};
const stage = () => document.querySelector<HTMLElement>('[data-kito-swipe]')!;
const current = () => document.querySelector<HTMLElement>('[data-kito-swipe-current]')!;
const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => {
  const point = { clientX: x, clientY: y };
  fireEvent[type](stage(), type === 'touchEnd' ? { touches: [], changedTouches: [point] } : { touches: [point], changedTouches: [point] });
};

describe('sideways through all files on the phone', () => {
  it('shows the photo beside a text as itself and the zip as its icon, name and size', async () => {
    setup();
    await screen.findByText('Hello');
    await waitFor(() => expect(document.querySelector('[data-kito-slide="previous"] img')).toHaveAttribute('src', 'blob:test/a.png'));
    const zip = document.querySelector<HTMLElement>('[data-kito-slide="next"] [data-kito-placeholder]')!;
    expect(within(zip).getByText('c.zip')).toBeInTheDocument();
    expect(zip.querySelector('svg')).not.toBeNull();
    expect(zip.textContent).toMatch(/2(\.0|,0)? ?KB/);
  });

  it('the text follows the finger sideways and goes on to the next file on a swipe', async () => {
    const { onGo } = setup();
    await screen.findByText('Hello');
    touch('touchStart', 300, 300);
    touch('touchMove', 240, 302);
    expect(current().style.transform).toBe('translateX(-60px)');
    touch('touchMove', 200, 302);
    touch('touchEnd', 200, 302);
    expect(current().style.transform).toBe(`translateX(${-(window.innerWidth + 20)}px)`);
    expect(onGo).not.toHaveBeenCalled();
    fireEvent.transitionEnd(current(), { propertyName: 'transform' });
    expect(onGo).toHaveBeenCalledWith('c.zip');
  });

  it('up and down stays the text\'s own scrolling', async () => {
    const { onGo } = setup();
    await screen.findByText('Hello');
    touch('touchStart', 300, 300);
    touch('touchMove', 296, 200);
    touch('touchEnd', 296, 200);
    expect(current().style.transform).toBe('');
    expect(onGo).not.toHaveBeenCalled();
  });

  it('at the last file it gives like a rubber band and springs back', async () => {
    const { onGo } = setup('a.png', null);
    await screen.findByText('Hello');
    touch('touchStart', 300, 300);
    touch('touchMove', 200, 300);
    const w = window.innerWidth;
    const shown = Number(/translateX\((-?[\d.]+)px\)/.exec(current().style.transform)![1]);
    expect(shown).toBeCloseTo(-(1 - 1 / ((100 * 0.55) / w + 1)) * w, 3);
    await act(async () => { await new Promise((r) => setTimeout(r, 750)); });
    touch('touchEnd', 200, 300);
    expect(current().style.transform).toBe('translateX(0px)');
    expect(onGo).not.toHaveBeenCalled();
  });

  it('‹ slides too, and the photo that slid in is there at once, not loaded again', async () => {
    const { onGo } = setup();
    await screen.findByText('Hello');
    await waitFor(() => expect(document.querySelector('[data-kito-slide="previous"] img')).not.toBeNull());
    fireEvent.click(within(screen.getByTestId('kito-preview-bar')).getByRole('button', { name: 'previous_file' }));
    fireEvent.transitionEnd(current(), { propertyName: 'transform' });
    expect(onGo).toHaveBeenCalledWith('a.png');
    cleanup();
    const getImageUrl = vi.fn(async (n: string) => `blob:again/${n}`);
    render(<ImagePreviewModal name="a.png" onClose={vi.fn()} getImageUrl={getImageUrl} neighbours={{ previous: null, next: 'b.txt', onGo: vi.fn() }} />);
    expect(await screen.findByAltText('a.png')).toHaveAttribute('src', 'blob:test/a.png');
    expect(getImageUrl.mock.calls.map((c) => c[0])).not.toContain('a.png');
  });
});

describe('the photos\' own slides', () => {
  it('show a file without a picture as its placeholder', async () => {
    render(<ImagePreviewModal name="b.png" onClose={vi.fn()} getImageUrl={async (n) => `blob:test/${n}`}
      neighbours={{ previous: null, next: 'n.txt', onGo: vi.fn(), peek: { size: () => 512 } }} />);
    const ph = await waitFor(() => document.querySelector<HTMLElement>('[data-kito-slide="next"] [data-kito-placeholder]')!);
    expect(within(ph).getByText('n.txt')).toBeInTheDocument();
  });
});
