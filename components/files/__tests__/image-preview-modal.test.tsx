import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ImagePreviewModal } from '../image-preview-modal';

async function renderViewer() {
  const onClose = vi.fn();
  render(
    <ImagePreviewModal
      name="photo.jpg"
      onClose={onClose}
      onDownload={async () => {}}
      getImageUrl={async () => 'data:image/png;base64,AAAA'}
    />,
  );
  const img = await screen.findByAltText('photo.jpg');
  return { onClose, img, box: img.parentElement! };
}

function tap(el: Element, x = 10, y = 10) {
  fireEvent.pointerDown(el, { pointerId: 1, button: 0, clientX: x, clientY: y, pointerType: 'mouse' });
  fireEvent.pointerUp(el, { pointerId: 1, button: 0, clientX: x, clientY: y, pointerType: 'mouse' });
}

describe('ImagePreviewModal', () => {
  it('closes when the area around the image is clicked', async () => {
    const { onClose, box } = await renderViewer();
    // Not in the first 400 ms: that is still the click that opened it (pim-3).
    const later = Date.now() + 1000;
    const now = vi.spyOn(Date, 'now').mockReturnValue(later);
    tap(box);
    now.mockRestore();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open when the image itself is clicked', async () => {
    const { onClose, img } = await renderViewer();
    tap(img);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not close after a drag that starts beside the image', async () => {
    const { onClose, box } = await renderViewer();
    fireEvent.pointerDown(box, { pointerId: 1, button: 0, clientX: 10, clientY: 10, pointerType: 'mouse' });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 80, clientY: 60, pointerType: 'mouse' });
    fireEvent.pointerUp(box, { pointerId: 1, button: 0, clientX: 80, clientY: 60, pointerType: 'mouse' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('zooms with the buttons and resets to fit', async () => {
    const { img } = await renderViewer();
    fireEvent.click(screen.getByRole('button', { name: 'zoom_in' }));
    expect(img.style.transform).toContain('scale(1.5)');
    act(() => { fireEvent.keyDown(window, { key: '0' }); });
    expect(img.style.transform).toContain('scale(1)');
  });

  it('closes on Back instead of leaving Files, like the other previews', async () => {
    const push = vi.spyOn(window.history, 'pushState');
    const { onClose } = await renderViewer();
    // The history entry is added a tick after opening.
    await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
    expect(push).toHaveBeenCalledTimes(1);

    act(() => { window.dispatchEvent(new PopStateEvent('popstate', { state: null })); });
    expect(onClose).toHaveBeenCalledTimes(1);
    push.mockRestore();
  });

  it('frees an image that arrives after the preview moved on', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    let arrive: (url: string) => void = () => {};
    const getImageUrl = (name: string) => new Promise<string>((resolve) => { if (name === 'big.jpg') arrive = resolve; });
    const { rerender } = render(<ImagePreviewModal name="big.jpg" onClose={() => {}} getImageUrl={getImageUrl} />);
    rerender(<ImagePreviewModal name="next.jpg" onClose={() => {}} getImageUrl={getImageUrl} />);
    await act(async () => { arrive('blob:big'); });
    expect(revoke).toHaveBeenCalledWith('blob:big');
    revoke.mockRestore();
  });
});

describe('gestures with the motion building block (kitomail r5l, 17.12.2026)', () => {
  it('gives like a rubber band past the edge while dragging and settles back on letting go', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(performance.now()); return 1; });
    // the picture's box: 400 x 400 (jsdom lays nothing out)
    const w = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
    const h = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
    const { img, box } = await renderViewer();
    Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 400 });
    Object.defineProperty(img, 'naturalHeight', { configurable: true, value: 400 });
    act(() => { fireEvent.load(img); });
    fireEvent.click(screen.getByRole('button', { name: 'zoom_in' })); // 1.5x: 600 px, 100 px each side to pan
    fireEvent.transitionEnd(img);
    const x = () => Number(/translate\((-?[\d.]+)px/.exec(img.style.transform.split(') ')[1] ?? '')?.[1] ?? NaN);
    fireEvent.pointerDown(box, { pointerId: 1, button: 0, clientX: 100, clientY: 100, pointerType: 'mouse' });
    fireEvent.pointerMove(box, { pointerId: 1, clientX: 400, clientY: 100, pointerType: 'mouse' });
    // the finger moved 300 px: 100 to the edge, then less than the remaining 200
    expect(x()).toBeGreaterThan(100);
    expect(x()).toBeLessThan(300);
    expect(img.style.transition).toBe('');
    fireEvent.pointerUp(box, { pointerId: 1, button: 0, clientX: 400, clientY: 100, pointerType: 'mouse' });
    expect(x()).toBe(100);
    expect(img.style.transition).toBe('transform 350ms cubic-bezier(0.32, 0.72, 0, 1)');
    raf.mockRestore(); w.mockRestore(); h.mockRestore();
  });
});
