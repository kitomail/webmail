import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoDrawerSwipe, kitoDrawerScrim, kitoDrawerSide, kitoDrawerTarget } from '../kito-drawer-swipe';
import { KITO_SWIPE_BACK_MS } from '../kito-sheet-swipe';

// kitomail (r6n, 20.12.2026, phone): the sidebar closes when swiped towards its edge, on itself or on
// the dimming beside it (variant B). It follows the finger, closes through the dimming past a third of
// its width or when flicked, springs back otherwise; vertical moves stay the list's scrolling.

function media(phone: boolean, calm = false) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? calm : phone,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function touch(type: 'touchstart' | 'touchmove' | 'touchend', target: Element, x: number, y = 300, cancelable = type === 'touchmove') {
  const event = new TouchEvent(type, { bubbles: true, cancelable });
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }], configurable: true });
  act(() => { target.dispatchEvent(event); });
  return event;
}

/** A finger going `by` px sideways (negative = left) in steps of 20 px, 16 ms apart, lifting after `rest` ms. */
function swipe(target: Element, by: number, rest = 200, dy = 0) {
  touch('touchstart', target, 250, 300);
  const step = by < 0 ? -20 : 20;
  for (let x = step; Math.abs(x) <= Math.abs(by); x += step) {
    act(() => { vi.advanceTimersByTime(16); });
    touch('touchmove', target, 250 + x, 300 + (dy * x) / by);
  }
  act(() => { vi.advanceTimersByTime(rest); });
  touch('touchend', target, 250 + by);
}

let closed = 0;
function drawer() {
  document.body.innerHTML = `
    <div data-drawer-scrim="" data-testid="drawer-scrim"></div>
    <div data-window-drawer=""><nav><button data-row="">Inbox</button><input data-field="" /></nav></div>`;
  const panel = document.querySelector('[data-window-drawer]') as HTMLElement;
  const scrim = document.querySelector('[data-drawer-scrim]') as HTMLElement;
  Object.defineProperty(panel, 'offsetWidth', { configurable: true, value: 300 });
  scrim.addEventListener('click', () => { closed += 1; panel.setAttribute('inert', ''); scrim.remove(); });
  return { panel, scrim, row: panel.querySelector('[data-row]') as HTMLElement };
}

const shift = (el: HTMLElement) => el.style.getPropertyValue('translate');

beforeEach(() => {
  closed = 0;
  vi.useFakeTimers();
  media(true);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 0; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-kito-kb');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('kitomail: swiping the sidebar shut (r6n) - the rules', () => {
  it('takes the open sidebar and its dimming, not fields, typing or a closed sidebar', () => {
    const { panel, scrim, row } = drawer();
    expect(kitoDrawerTarget(row, document)).toEqual({ panel, scrim });
    expect(kitoDrawerTarget(scrim, document)).toEqual({ panel, scrim });
    expect(kitoDrawerTarget(panel.querySelector('[data-field]'), document)).toBeNull();
    expect(kitoDrawerTarget(document.body, document)).toBeNull();
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(kitoDrawerTarget(row, document)).toBeNull();
    document.documentElement.removeAttribute('data-kito-kb');
    panel.setAttribute('inert', '');
    expect(kitoDrawerTarget(row, document)).toBeNull();
  });

  it('closes to the left, to the right in RTL', () => {
    const { panel } = drawer();
    expect(kitoDrawerSide(panel)).toBe(-1);
    panel.style.direction = 'rtl';
    expect(kitoDrawerSide(panel)).toBe(1);
  });

  it('lets the dimming go with the way', () => {
    expect(kitoDrawerScrim(0, 300)).toBe(1);
    expect(kitoDrawerScrim(150, 300)).toBeCloseTo(0.5);
    expect(kitoDrawerScrim(300, 300)).toBe(0);
  });
});

describe('kitomail: swiping the sidebar shut (r6n) - on the phone', () => {
  it('follows the finger and closes through the dimming past a third of its width', () => {
    render(<KitoDrawerSwipe />);
    const { panel, scrim, row } = drawer();
    touch('touchstart', row, 250);
    touch('touchmove', row, 220);
    touch('touchmove', row, 150);
    expect(shift(panel)).toBe('-70px 0');
    expect(scrim.style.getPropertyValue('opacity')).toBe('0.767');
    touch('touchmove', row, 100);
    act(() => { vi.advanceTimersByTime(200); });
    touch('touchend', row, 100);
    expect(shift(panel)).toBe('-300px 0');
    act(() => { vi.advanceTimersByTime(400); });
    expect(closed).toBe(1);
    expect(shift(panel)).toBe('');
  });

  it('also on the dimming beside it (variant B)', () => {
    render(<KitoDrawerSwipe />);
    const { scrim } = drawer();
    swipe(scrim, -160);
    act(() => { vi.advanceTimersByTime(400); });
    expect(closed).toBe(1);
  });

  it('springs back short of a third, slowly let go', () => {
    render(<KitoDrawerSwipe />);
    const { panel, row } = drawer();
    swipe(row, -60, 200);
    expect(shift(panel)).toBe('0px 0');
    act(() => { vi.advanceTimersByTime(KITO_SWIPE_BACK_MS + 40); });
    expect(closed).toBe(0);
    expect(shift(panel)).toBe('');
  });

  it('closes when flicked', () => {
    render(<KitoDrawerSwipe />);
    const { row } = drawer();
    swipe(row, -100, 0);
    act(() => { vi.advanceTimersByTime(400); });
    expect(closed).toBe(1);
  });

  it('leaves vertical moves to the list and does not open further', () => {
    render(<KitoDrawerSwipe />);
    const { panel, row } = drawer();
    const move = (() => { touch('touchstart', row, 250, 300); return touch('touchmove', row, 245, 340); })();
    expect(move.defaultPrevented).toBe(false);
    touch('touchend', row, 245, 340);
    swipe(row, 120);
    act(() => { vi.advanceTimersByTime(400); });
    expect(shift(panel)).toBe('');
    expect(closed).toBe(0);
  });

  it('swallows the tap that ends a swipe', () => {
    render(<KitoDrawerSwipe />);
    const { row } = drawer();
    const tapped = vi.fn();
    row.addEventListener('click', tapped);
    swipe(row, -60, 200);
    act(() => { row.click(); });
    expect(tapped).not.toHaveBeenCalled();
  });

  it('leaves the status bar element fully grey while the sidebar is swiped (r6o)', () => {
    render(<KitoDrawerSwipe />);
    const { row } = drawer();
    const strip = document.createElement('div');
    strip.setAttribute('data-kito-status-strip', 'drawer');
    document.body.appendChild(strip);
    touch('touchstart', row, 250);
    touch('touchmove', row, 220);
    touch('touchmove', row, 100);
    expect(strip.style.getPropertyValue('opacity')).toBe('');
    expect((document.querySelector('[data-drawer-scrim]') as HTMLElement).style.getPropertyValue('opacity')).toBe('0.6');
  });

  it('stays away on the desktop', () => {
    media(false);
    render(<KitoDrawerSwipe />);
    const { panel, row } = drawer();
    swipe(row, -160);
    expect(shift(panel)).toBe('');
    expect(closed).toBe(0);
  });
});
