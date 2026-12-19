import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';

// kitomail (r5x, 18.12.2026): a phone held on its side keeps the phone's preview in Files.
// The bars start hidden and come and go with a tap (which no longer closes the preview); only a
// photo has the bar with ‹ ›, and only to the other photos; a PDF, a text, a video or a file
// without a preview is shown alone, without the bar (variant A).

const { PreviewShell } = await import('../preview-shell');
const { ZoomableImage } = await import('../zoomable-image');
const { KitoQuerContext, KITO_QUER_ATTR, KITO_QUER_TAP_MS, kitoQuerSwipeNames, useKitoQuerMark } = await import('@/hooks/use-kito-quer');
const { useKitoPhone } = await import('@/hooks/use-kito-phone');

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const quer = (node: ReactNode) => <KitoQuerContext.Provider value>{node}</KitoQuerContext.Provider>;
const photo = () => <div style={{ width: 300, height: 300 }}><ZoomableImage src="data:image/png;base64,AA==" alt="b.png" /></div>;

describe('preview on its side (r5x)', () => {
  it('keeps the phone view; a photo has only ‹ › in the bar, no tools', () => {
    render(quer(
      <PreviewShell name="b.png" onClose={vi.fn()} onDownload={vi.fn()} neighbours={{ previous: 'a.png', next: 'c.png', onGo: vi.fn() }}>
        {photo()}
      </PreviewShell>,
    ));
    const shell = screen.getByRole('dialog');
    expect(shell).toHaveAttribute('data-kito-preview');
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'off');
    const bar = screen.getByTestId('kito-preview-bar');
    expect(within(bar).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['previous_file', 'next_file']);
    const head = document.querySelector('[data-window-top-row]') as HTMLElement;
    expect(within(head).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['download', 'close_preview']);
  });

  it('upright (no mark) it stays as it was', () => {
    render(
      <PreviewShell name="b.png" onClose={vi.fn()} neighbours={{ previous: null, next: 'c.png', onGo: vi.fn() }}>
        {photo()}
      </PreviewShell>,
    );
    expect(screen.getByRole('dialog')).not.toHaveAttribute('data-kito-quer-bars');
  });

  it('a file without neighbours (PDF, text, video) is shown alone, without the bar', () => {
    render(quer(
      <PreviewShell name="a.pdf" onClose={vi.fn()} onDownload={vi.fn()} actions={<button type="button" aria-label="print">P</button>}>
        <pre>text</pre>
      </PreviewShell>,
    ));
    expect(screen.queryByTestId('kito-preview-bar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'print' })).toBeNull();
  });

  it('a tap shows and hides the bars and never closes; a double tap changes nothing', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(quer(<PreviewShell name="a.txt" onClose={onClose}><pre>text</pre></PreviewShell>));
    const shell = screen.getByRole('dialog');
    fireEvent.click(screen.getByText('text'));
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'off');
    act(() => { vi.advanceTimersByTime(KITO_QUER_TAP_MS); });
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'on');
    fireEvent.click(shell);
    act(() => { vi.advanceTimersByTime(KITO_QUER_TAP_MS); });
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'off');
    fireEvent.click(shell);
    fireEvent.click(shell);
    act(() => { vi.advanceTimersByTime(KITO_QUER_TAP_MS * 2); });
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'off');
    // A tap in the bar is the bar's own.
    fireEvent.click(within(document.querySelector('[data-window-top-row]') as HTMLElement).getByRole('heading'));
    act(() => { vi.advanceTimersByTime(KITO_QUER_TAP_MS); });
    expect(shell).toHaveAttribute('data-kito-quer-bars', 'off');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('useKitoPhone is true under the mark', () => {
    const { result } = renderHook(() => useKitoPhone(), { wrapper: ({ children }) => quer(children) });
    expect(result.current).toBe(true);
  });

  it('marks <html> while active, for kitomail.css', () => {
    const { rerender, unmount } = renderHook(({ on }) => useKitoQuerMark(on), { initialProps: { on: true } });
    expect(document.documentElement.hasAttribute(KITO_QUER_ATTR)).toBe(true);
    rerender({ on: false });
    expect(document.documentElement.hasAttribute(KITO_QUER_ATTR)).toBe(false);
    rerender({ on: true });
    unmount();
    expect(document.documentElement.hasAttribute(KITO_QUER_ATTR)).toBe(false);
  });

  it('‹ › and swipes go from photo to photo; anything else has none', () => {
    const isPhoto = (n: string) => /\.(jpe?g|png|heic)$/i.test(n);
    const names = ['a.jpg', 'b.pdf', 'c.png', 'd.txt', 'e.heic', 'f.zip'];
    expect(kitoQuerSwipeNames(names, 'c.png', isPhoto)).toEqual(['a.jpg', 'c.png', 'e.heic']);
    expect(kitoQuerSwipeNames(names, 'b.pdf', isPhoto)).toBeNull();
    expect(kitoQuerSwipeNames(names, 'f.zip', isPhoto)).toBeNull();
  });
});
