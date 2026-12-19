import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { MIZU_KLAR_ATTR, MIZU_KLAR_KEY, MIZU_KLAR_WELCOME_EVENT, useMizuKlarTitleTaps } from '../use-mizu-klar';
import { KITO_BODY_SKIN_SCRIPT } from '@/lib/boot-skeleton/kito-body-skin';

// kitomail r5v (Mizu 2.0, 17.12.2026): five quick taps on the title "Appearance" switch the
// insider extra; kept on this device; the boot script sets its mark before the first frame.

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.removeItem(MIZU_KLAR_KEY);
  document.documentElement.removeAttribute(MIZU_KLAR_ATTR);
});

function Sheet({ enabled = true }: { enabled?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useMizuKlarTitleTaps(enabled, ref);
  return (
    <div data-kito-dialog-sheet="">
      <div data-kito-sheet-head=""><h2 data-kito-sheet-title="">Appearance</h2></div>
      <div ref={ref}>page</div>
    </div>
  );
}

const title = () => document.querySelector('[data-kito-sheet-title]')!;
const tap = (n: number) => { for (let i = 0; i < n; i++) fireEvent.click(title()); };
const on = () => document.documentElement.hasAttribute(MIZU_KLAR_ATTR);

describe('Mizu 2.0 by five taps on the title', () => {
  it('turns on after five quick taps and off after five more', () => {
    render(<Sheet />);
    tap(4);
    expect(on()).toBe(false);
    tap(1);
    expect(on()).toBe(true);
    expect(localStorage.getItem(MIZU_KLAR_KEY)).toBe('1');
    tap(5);
    expect(on()).toBe(false);
    expect(localStorage.getItem(MIZU_KLAR_KEY)).toBeNull();
  });

  it('greets only when it turns on', () => {
    const greet = vi.fn();
    window.addEventListener(MIZU_KLAR_WELCOME_EVENT, greet);
    render(<Sheet />);
    tap(5);
    expect(greet).toHaveBeenCalledTimes(1);
    tap(5);
    expect(greet).toHaveBeenCalledTimes(1);
    window.removeEventListener(MIZU_KLAR_WELCOME_EVENT, greet);
  });

  it('ignores slow taps', () => {
    vi.useFakeTimers();
    render(<Sheet />);
    for (let i = 0; i < 5; i++) { tap(1); vi.advanceTimersByTime(600); }
    expect(on()).toBe(false);
  });

  it('does nothing outside Mizu on the phone', () => {
    render(<Sheet enabled={false} />);
    tap(5);
    expect(on()).toBe(false);
  });

  it('is set by the boot script from this device\'s choice', () => {
    localStorage.setItem(MIZU_KLAR_KEY, '1');
    new Function(KITO_BODY_SKIN_SCRIPT)();
    expect(on()).toBe(true);
  });
});
