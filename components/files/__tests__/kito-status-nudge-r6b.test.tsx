import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

// kitomail (r6b, 18.12.2026): closing a preview upright on the phone lays a band of the status
// bar's colour at the top edge for a moment, so iOS colours the bar from the page again (it kept the
// preview's black after the phone was turned with the preview open).

const h = vi.hoisted(() => ({ phone: true }));
vi.mock('@/hooks/use-kito-phone', async (o) => ({
  ...(await o<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => h.phone,
  isKitoPhone: () => h.phone,
}));

const { PreviewShell } = await import('../preview-shell');
const { KITO_STATUS_NUDGE_MS, KITO_STATUS_NUDGE_PX } = await import('@/lib/kito-status-bar');

afterEach(() => { cleanup(); vi.useRealTimers(); h.phone = true; document.body.style.removeProperty('--mz-statusleiste'); });

const band = () => document.querySelector<HTMLElement>('[data-kito-status-nudge]');

describe('status bar after a preview (r6b)', () => {
  it('closing upright on the phone lays a 30 px band in the status bar colour for a moment', () => {
    vi.useFakeTimers();
    document.body.style.setProperty('--mz-statusleiste', '#0A0A0C');
    const { unmount } = render(<PreviewShell name="a.pdf" onClose={() => {}}><div /></PreviewShell>);
    expect(band()).toBeNull();
    unmount();
    const b = band();
    expect(b).not.toBeNull();
    expect(b!.style.height).toBe(`${KITO_STATUS_NUDGE_PX}px`);
    expect(b!.style.top).toBe('0px');
    expect(b!.style.pointerEvents).toBe('none');
    expect(b!.style.background).toMatch(/#0A0A0C|rgb\(10, 10, 12\)/i);
    act(() => { vi.advanceTimersByTime(KITO_STATUS_NUDGE_MS); });
    expect(band()).toBeNull();
  });

  it('not on the desktop or on its side', () => {
    h.phone = false;
    const { unmount } = render(<PreviewShell name="a.pdf" onClose={() => {}}><div /></PreviewShell>);
    unmount();
    expect(band()).toBeNull();
  });
});
