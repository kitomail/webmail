import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Blatt › Bewegung): on the phone a dialog sheet slides down before it
// goes, like the menu and action sheets: it stays 0.25 s with data-closing (kitomail.css
// animates it), then it is gone. With reduced motion it goes at once.

const motion = vi.hoisted(() => ({ reduced: false }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { Dialog } = await import('../dialog');

beforeEach(() => {
  vi.useFakeTimers();
  motion.reduced = false;
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('prefers-reduced-motion') ? motion.reduced : false,
    media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const sheet = () => document.querySelector('[data-kito-dialog-sheet]');

describe('closing a dialog sheet on the phone', () => {
  it('stays 0.25 s marked as closing, then goes', () => {
    const { rerender } = render(<Dialog isOpen onClose={vi.fn()} title="Account">body</Dialog>);
    expect(sheet()?.hasAttribute('data-closing')).toBe(false);
    rerender(<Dialog isOpen={false} onClose={vi.fn()} title="Account">body</Dialog>);
    expect(sheet()?.hasAttribute('data-closing')).toBe(true);
    expect(document.querySelector('[data-kito-sheet-backdrop]')?.hasAttribute('data-closing')).toBe(true);
    act(() => { vi.advanceTimersByTime(249); });
    expect(sheet()).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1); });
    expect(sheet()).toBeNull();
  });

  it('goes at once with reduced motion', () => {
    motion.reduced = true;
    const { rerender } = render(<Dialog isOpen onClose={vi.fn()} title="Account">body</Dialog>);
    rerender(<Dialog isOpen={false} onClose={vi.fn()} title="Account">body</Dialog>);
    expect(sheet()).toBeNull();
  });

  it('opening again while it closes shows it at once', () => {
    const { rerender } = render(<Dialog isOpen onClose={vi.fn()} title="Account">body</Dialog>);
    rerender(<Dialog isOpen={false} onClose={vi.fn()} title="Account">body</Dialog>);
    rerender(<Dialog isOpen onClose={vi.fn()} title="Account">body</Dialog>);
    expect(sheet()?.hasAttribute('data-closing')).toBe(false);
    act(() => { vi.advanceTimersByTime(300); });
    expect(sheet()).toBeTruthy();
  });
});
