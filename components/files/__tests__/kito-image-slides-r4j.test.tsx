import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

// kitomail (13.12.2026, variant B): on the phone the picture slides out and the neighbour
// slides in, like Apple Photos; both neighbours are loaded ahead, farther ones are let go.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { ImagePreviewModal } = await import('../image-preview-modal');
const { ZoomableImage } = await import('../zoomable-image');

// r5m: the finger moves the row once per frame - here every frame comes at once.
beforeEach(() => { vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(performance.now()); return 1; }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const setup = (name = 'b.png', previous: string | null = 'a.png', next: string | null = 'c.png') => {
  const getImageUrl = vi.fn(async (n: string) => `blob:test/${n}`);
  const onGo = vi.fn();
  const utils = render(<ImagePreviewModal name={name} onClose={vi.fn()} getImageUrl={getImageUrl} neighbours={{ previous, next, onGo }} />);
  return { getImageUrl, onGo, ...utils };
};

describe('image slides on the phone', () => {
  it('loads the picture and both neighbours ahead', async () => {
    const { getImageUrl } = setup();
    await waitFor(() => expect(getImageUrl).toHaveBeenCalledTimes(3));
    expect(getImageUrl.mock.calls.map((c) => c[0]).sort()).toEqual(['a.png', 'b.png', 'c.png']);
    await waitFor(() => expect(document.querySelector('[data-kito-slide="next"] img')).toHaveAttribute('src', 'blob:test/c.png'));
    expect(document.querySelector('[data-kito-slide="previous"] img')).toHaveAttribute('src', 'blob:test/a.png');
  });

  it('› slides the picture out and opens the next file when the slide ends', async () => {
    const { onGo } = setup();
    await waitFor(() => expect(screen.getByAltText('b.png')).toBeInTheDocument());
    const bar = screen.getByTestId('kito-preview-bar');
    fireEvent.click(within(bar).getByRole('button', { name: 'next_file' }));
    const current = document.querySelector<HTMLElement>('[data-kito-slide="current"]')!;
    expect(current.style.transform).toMatch(/translateX\(-\d+px\)/);
    expect(onGo).not.toHaveBeenCalled();
    fireEvent.transitionEnd(current, { propertyName: 'transform' });
    expect(onGo).toHaveBeenCalledWith('c.png');
  });

  it('the picture follows the finger and springs back on a short drag', async () => {
    const { onGo } = setup();
    const img = await screen.findByAltText('b.png');
    const box = img.parentElement as HTMLElement;
    fireEvent.pointerDown(img, { pointerId: 1, clientX: 200, clientY: 100, pointerType: 'touch', button: 0 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 170, clientY: 102, pointerType: 'touch' });
    const current = document.querySelector<HTMLElement>('[data-kito-slide="current"]')!;
    expect(current.style.transform).toBe('translateX(-30px)');
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    fireEvent.pointerUp(box, { pointerId: 1, clientX: 170, clientY: 102, pointerType: 'touch' });
    expect(current.style.transform).toBe('translateX(0px)');
    expect(onGo).not.toHaveBeenCalled();
  });

  it('at the end of the folder the picture gives like a rubber band (r5m: UIScrollView, c = 0.55)', async () => {
    setup('c.png', 'b.png', null);
    const img = await screen.findByAltText('c.png');
    const box = img.parentElement as HTMLElement;
    fireEvent.pointerDown(img, { pointerId: 1, clientX: 300, clientY: 100, pointerType: 'touch', button: 0 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 200, clientY: 100, pointerType: 'touch' });
    const w = window.innerWidth; // jsdom lays nothing out: the width falls back to the window's
    const expected = (1 - 1 / ((100 * 0.55) / w + 1)) * w;
    const shown = Number(/translateX\((-?[\d.]+)px\)/.exec(document.querySelector<HTMLElement>('[data-kito-slide="current"]')!.style.transform)![1]);
    expect(shown).toBeCloseTo(-expected, 3);
  });

  it('keeps a gap of 20 px between the pictures while they slide, like Apple Photos (r5m)', async () => {
    setup();
    await waitFor(() => expect(document.querySelector('[data-kito-slide="next"]')).not.toBeNull());
    expect(document.querySelector<HTMLElement>('[data-kito-slide="next"]')!.style.transform).toBe('translateX(calc(100% + 20px + 0px))');
    expect(document.querySelector<HTMLElement>('[data-kito-slide="previous"]')!.style.transform).toBe('translateX(calc(-100% + -20px + 0px))');
  });

  it('a slow swipe finishes gently, ‹ › at the usual pace (r5m: the rest at the finger\'s speed, 0.35 s to 0.5 s)', async () => {
    setup();
    await waitFor(() => expect(screen.getByAltText('b.png')).toBeInTheDocument());
    const bar = screen.getByTestId('kito-preview-bar');
    fireEvent.click(within(bar).getByRole('button', { name: 'next_file' }));
    const current = () => document.querySelector<HTMLElement>('[data-kito-slide="current"]')!;
    expect(current().style.transition).toBe('transform 350ms cubic-bezier(.32,.72,0,1)');
    cleanup();

    setup();
    const img = await screen.findByAltText('b.png');
    const box = img.parentElement as HTMLElement;
    const clock = vi.spyOn(performance, 'now');
    clock.mockReturnValue(1000);
    fireEvent.pointerDown(img, { pointerId: 1, clientX: 300, clientY: 100, pointerType: 'touch', button: 0 });
    for (let i = 1; i <= 8; i++) {
      clock.mockReturnValue(1000 + i * 40);
      fireEvent.pointerMove(box, { pointerId: 1, clientX: 300 - i * 10, clientY: 100, pointerType: 'touch' }); // 0.25 px/ms
    }
    fireEvent.pointerUp(box, { pointerId: 1, clientX: 220, clientY: 100, pointerType: 'touch' });
    expect(current().style.transition).toBe('transform 500ms cubic-bezier(.32,.72,0,1)');
  });

  it('lets go of pictures that are no longer neighbours', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const { rerender, getImageUrl, onGo } = setup();
    await waitFor(() => expect(document.querySelector('[data-kito-slide="next"] img')).not.toBeNull());
    rerender(<ImagePreviewModal name="c.png" onClose={vi.fn()} getImageUrl={getImageUrl} neighbours={{ previous: 'b.png', next: 'd.png', onGo }} />);
    expect(revoke).toHaveBeenCalledWith('blob:test/a.png');
    await waitFor(() => expect(getImageUrl).toHaveBeenCalledWith('d.png'));
    // The pictures already there are not loaded again.
    expect(getImageUrl.mock.calls.filter((c) => c[0] === 'c.png')).toHaveLength(1);
    revoke.mockRestore();
  });
  it('a quick flick goes on even when it is short', async () => {
    const { onGo } = setup();
    const img = await screen.findByAltText('b.png');
    const box = img.parentElement as HTMLElement;
    fireEvent.pointerDown(img, { pointerId: 1, clientX: 200, clientY: 100, pointerType: 'touch', button: 0 });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 160, clientY: 101, pointerType: 'touch' });
    fireEvent.pointerUp(box, { pointerId: 1, clientX: 160, clientY: 101, pointerType: 'touch' });
    const current = document.querySelector<HTMLElement>('[data-kito-slide="current"]')!;
    fireEvent.transitionEnd(current, { propertyName: 'transform' });
    expect(onGo).toHaveBeenCalledWith('c.png');
  });
  it('keeps the slides out of the room for the bar (padded box around them)', async () => {
    setup();
    await screen.findByAltText('b.png');
    const stage = document.querySelector('[data-kito-slides]') as HTMLElement;
    const box = stage.parentElement as HTMLElement;
    expect(box.parentElement).toHaveAttribute('data-kito-preview');
    expect(box.className).toContain('flex-1');
    expect(stage.className).toContain('h-full');
  });

  it('shows a picture decoded ahead in its own shape at once, not as a square', () => {
    render(<div style={{ width: 300, height: 300 }}><ZoomableImage src="blob:test/x.png" alt="x" naturalSize={{ w: 400, h: 800 }} /></div>);
    const img = screen.getByAltText('x');
    expect(img.style.width).toBe('400px');
    expect(img.style.height).toBe('800px');
    cleanup();
    render(<div style={{ width: 300, height: 300 }}><ZoomableImage src="blob:test/y.png" alt="y" /></div>);
    const sq = screen.getByAltText('y');
    expect(sq.style.width).toBe(sq.style.height);
  });
  it('the picture at rest has no transform (iOS drew the glass bar black over a moved layer)', async () => {
    setup();
    await screen.findByAltText('b.png');
    expect(document.querySelector<HTMLElement>('[data-kito-slide="current"]')!.style.transform).toBe('');
  });
});
