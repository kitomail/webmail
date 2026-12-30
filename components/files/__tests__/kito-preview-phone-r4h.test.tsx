import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';

// kitomail (13.12.2026): on the phone the file preview has no bar on top - the name, Download
// and ✕ - and a floating glass bar at the bottom: ‹, Fit to screen, Rotate, ›. No zoom buttons
// (two fingers zoom). A sideways swipe on the unzoomed image goes to the next or previous file.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { PreviewShell } = await import('../preview-shell');
const { ZoomableImage } = await import('../zoomable-image');

afterEach(() => cleanup());

const shell = (extra: Record<string, unknown> = {}) => {
  const neighbours = { previous: 'a.png', next: 'c.png', onGo: vi.fn() };
  render(
    <PreviewShell name="b.png" onClose={vi.fn()} onDownload={vi.fn()} neighbours={neighbours} {...extra}>
      <div style={{ width: 300, height: 300 }}>
        <ZoomableImage src="data:image/png;base64,AA==" alt="b.png" onSwipe={(d) => neighbours.onGo(d === 'next' ? 'c.png' : 'a.png')} />
      </div>
    </PreviewShell>,
  );
  return neighbours;
};

describe('file preview on the phone', () => {
  it('puts ‹, Fit, Rotate and › into the bottom bar; Download and ✕ stay on top', () => {
    shell();
    const bar = screen.getByTestId('kito-preview-bar');
    const labels = within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(labels).toEqual(['previous_file', 'zoom_reset', 'rotate', 'next_file']);
    expect(screen.queryByRole('button', { name: 'zoom_in' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'zoom_out' })).toBeNull();
    // The image's own control card is gone; its tools are in the bar.
    expect([...document.querySelectorAll('[data-viewer-controls]')].every((el) => bar.contains(el))).toBe(true);
    const head = document.querySelector('[data-window-top-row]') as HTMLElement;
    const headLabels = within(head).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(headLabels).toEqual(['download', 'close_preview']);
  });

  it('puts the header extras (Print, Open in new tab) into the bar too', () => {
    shell({ menuActions: [{ id: 'print', label: 'print', icon: () => null, onClick: vi.fn() }] });
    const bar = screen.getByTestId('kito-preview-bar');
    expect(within(bar).getByRole('button', { name: 'print' })).toBeInTheDocument();
  });

  it('Fit and Rotate do not close the preview (r4i)', () => {
    const onClose = vi.fn();
    const neighbours = { previous: null, next: null, onGo: vi.fn() };
    render(
      <PreviewShell name="b.png" onClose={onClose} neighbours={neighbours}>
        <div><ZoomableImage src="data:image/png;base64,AA==" alt="b.png" onBackgroundClick={onClose} /></div>
      </PreviewShell>,
    );
    const bar = screen.getByTestId('kito-preview-bar');
    const rotate = within(bar).getByRole('button', { name: 'rotate' });
    vi.useFakeTimers();
    vi.advanceTimersByTime(1000); // past the backdrop grace time
    fireEvent.pointerDown(rotate, { pointerId: 1, pointerType: 'touch', button: 0 });
    fireEvent.pointerUp(rotate, { pointerId: 1, pointerType: 'touch' });
    fireEvent.click(rotate);
    vi.useRealTimers();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a sideways swipe goes to the next or previous file', () => {
    const n = shell();
    const img = screen.getByAltText('b.png');
    const box = img.parentElement as HTMLElement;
    const swipe = (from: number, to: number) => {
      fireEvent.pointerDown(img, { pointerId: 1, clientX: from, clientY: 100, pointerType: 'touch', button: 0 });
      fireEvent.pointerMove(box, { pointerId: 1, clientX: to, clientY: 104, pointerType: 'touch' });
      fireEvent.pointerUp(box, { pointerId: 1, clientX: to, clientY: 104, pointerType: 'touch' });
    };
    swipe(250, 100);
    expect(n.onGo).toHaveBeenLastCalledWith('c.png');
    swipe(100, 250);
    expect(n.onGo).toHaveBeenLastCalledWith('a.png');
    // A short drag is no swipe.
    n.onGo.mockClear();
    swipe(150, 130);
    expect(n.onGo).not.toHaveBeenCalled();
  });
  it('keeps a swipe from the screen edge from iOS, so it turns pictures (r4n)', () => {
    shell();
    const touch = (x: number) => {
      const e = new Event('touchstart', { bubbles: true, cancelable: true }) as Event & { touches: { clientX: number }[] };
      Object.defineProperty(e, 'touches', { value: [{ clientX: x }] });
      document.body.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(touch(8)).toBe(true);
    expect(touch(window.innerWidth - 5)).toBe(true);
    expect(touch(200)).toBe(false);
    cleanup();
    expect(touch(8)).toBe(false);
  });
});
