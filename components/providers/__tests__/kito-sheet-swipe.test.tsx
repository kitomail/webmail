import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  KitoSheetSwipe,
  kitoSwipeAwayMs,
  kitoSwipeBackdrop,
  kitoSwipeCloses,
  kitoSwipeScrim,
  kitoSwipeSheet,
  KITO_SWIPE_AWAY_MAX_MS,
  KITO_SWIPE_AWAY_MIN_MS,
  KITO_SWIPE_BACK_MS,
} from '../kito-sheet-swipe';
import { useRefreshGesture } from '@/hooks/use-refresh-gesture';

// kitomail (r6i, 19.12.2026, phone): a sheet closes when it is pulled down - menus and the
// sheets of events and contacts. It follows the finger, closes through its own X / Cancel past
// a third of its height or when flicked, springs back otherwise, and the dimming behind is gone
// at 60 % of the way. Sub-pages, typing and scrolled content keep it in place, and the page's
// pull-to-refresh never sees the pull.

function media(phone: boolean, calm = false) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query.includes('prefers-reduced-motion') ? calm : phone,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

function touch(type: 'touchstart' | 'touchmove' | 'touchend', target: Element, y: number, x = 50, cancelable = type === 'touchmove') {
  const event = new TouchEvent(type, { bubbles: true, cancelable });
  Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }], configurable: true });
  act(() => { target.dispatchEvent(event); });
  return event;
}

/** A finger going down `to` px in steps of 20 px, 16 ms apart, then lifting after `rest` ms. */
function drag(target: Element, to: number, rest = 200) {
  touch('touchstart', target, 100);
  for (let y = 20; y <= to; y += 20) {
    act(() => { vi.advanceTimersByTime(16); });
    touch('touchmove', target, 100 + y);
  }
  act(() => { vi.advanceTimersByTime(rest); });
  touch('touchend', target, 100 + to);
}

function menuSheet({ back = false, close = true } = {}) {
  document.body.innerHTML = `
    <div data-kito-sheet-backdrop="" data-no-pull-refresh=""></div>
    <div role="menu" data-kito-sheet="" data-no-pull-refresh="">
      <div data-kito-sheet-head="">${back ? '<button data-kito-sheet-back="">back</button>' : ''}<span>Title</span>${close ? '<button data-kito-sheet-close="">x</button>' : ''}</div>
      <div data-kito-sheet-body="" style="overflow-y:auto"><button data-row="">Refresh</button><input data-field="" /></div>
    </div>`;
  const sheet = document.querySelector('[role="menu"]') as HTMLElement;
  Object.defineProperty(sheet, 'offsetHeight', { configurable: true, value: 600 });
  return sheet;
}

const transform = (el: HTMLElement) => el.style.getPropertyValue('transform');

beforeEach(() => {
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

describe('kitomail: pulling a sheet down closes it (r6i) - the rules', () => {
  it('closes past a third of the height, or when flicked far enough', () => {
    expect(kitoSwipeCloses(250, 600, 0)).toBe(true);
    expect(kitoSwipeCloses(150, 600, 0)).toBe(false);
    expect(kitoSwipeCloses(60, 600, 1)).toBe(true);
    expect(kitoSwipeCloses(30, 600, 1)).toBe(false);
  });

  it('slides away at the finger\'s speed, within its bounds', () => {
    expect(kitoSwipeAwayMs(500, 0)).toBe(KITO_SWIPE_AWAY_MAX_MS);
    expect(kitoSwipeAwayMs(100, 2)).toBe(KITO_SWIPE_AWAY_MIN_MS);
    expect(kitoSwipeAwayMs(300, 1.5)).toBe(200);
  });

  it('lets the dimming go by 60 % of the way', () => {
    expect(kitoSwipeScrim(0, 600)).toBe(1);
    expect(kitoSwipeScrim(180, 600)).toBeCloseTo(0.5);
    expect(kitoSwipeScrim(400, 600)).toBe(0);
  });

  it('takes menus and dialog sheets with a way to close, not sub-pages, fields or typing', () => {
    let sheet = menuSheet();
    expect(kitoSwipeSheet(sheet.querySelector('[data-row]'), document)).toBe(sheet);
    expect(kitoSwipeSheet(sheet.querySelector('[data-field]'), document)).toBeNull();
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(kitoSwipeSheet(sheet.querySelector('[data-row]'), document)).toBeNull();
    document.documentElement.removeAttribute('data-kito-kb');

    sheet = menuSheet({ back: true });
    expect(kitoSwipeSheet(sheet.querySelector('[data-row]'), document)).toBeNull();
    sheet = menuSheet({ close: false });
    expect(kitoSwipeSheet(sheet.querySelector('[data-row]'), document)).toBeNull();

    document.body.innerHTML = `<div data-kito-sheet-backdrop=""><div data-kito-dialog-sheet=""><div data-kito-sheet-head="" data-kito-sheet-view-head=""><button data-kito-sheet-cancel="">x</button></div><p data-in="">Event</p></div></div>
      <div data-kito-action-backdrop=""><div data-kito-action-sheet=""><p data-act="">Empty trash?</p></div></div>`;
    const dialog = document.querySelector('[data-kito-dialog-sheet]') as HTMLElement;
    expect(kitoSwipeSheet(document.querySelector('[data-in]'), document)).toBe(dialog);
    expect(kitoSwipeBackdrop(dialog)).toBe(document.querySelector('[data-kito-sheet-backdrop]'));
    expect(kitoSwipeSheet(document.querySelector('[data-act]'), document)).toBeNull();
  });

  it('finds the dimming beside a menu sheet', () => {
    const sheet = menuSheet();
    expect(kitoSwipeBackdrop(sheet)).toBe(document.querySelector('[data-kito-sheet-backdrop]'));
  });
});

describe('kitomail: pulling a sheet down closes it (r6i) - on the phone', () => {
  it('follows the finger and closes through its X when pulled far', () => {
    const sheet = menuSheet();
    const x = vi.fn();
    sheet.querySelector('[data-kito-sheet-close]')!.addEventListener('click', x);
    render(<KitoSheetSwipe />);
    touch('touchstart', sheet.querySelector('[data-row]')!, 100);
    touch('touchmove', sheet.querySelector('[data-row]')!, 120);
    touch('touchmove', sheet.querySelector('[data-row]')!, 300);
    expect(transform(sheet)).toBe('translateY(180px)');
    expect(document.querySelector<HTMLElement>('[data-kito-sheet-backdrop]')!.style.getPropertyValue('--k-scrim-p')).toBe('0.500');
    touch('touchmove', sheet.querySelector('[data-row]')!, 340);
    act(() => { vi.advanceTimersByTime(200); });
    touch('touchend', sheet.querySelector('[data-row]')!, 340);
    expect(x).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(KITO_SWIPE_AWAY_MAX_MS); });
    expect(x).toHaveBeenCalledTimes(1);
  });

  it('springs back when let go early', () => {
    const sheet = menuSheet();
    const x = vi.fn();
    sheet.querySelector('[data-kito-sheet-close]')!.addEventListener('click', x);
    render(<KitoSheetSwipe />);
    drag(sheet.querySelector('[data-row]')!, 100);
    expect(transform(sheet)).toBe('translateY(0px)');
    act(() => { vi.advanceTimersByTime(KITO_SWIPE_BACK_MS + 50); });
    expect(transform(sheet)).toBe('');
    expect(x).not.toHaveBeenCalled();
  });

  it('leaves scrolled content, sub-pages and the desktop alone', () => {
    let sheet = menuSheet();
    const body = sheet.querySelector('[data-kito-sheet-body]') as HTMLElement;
    Object.defineProperty(body, 'scrollHeight', { configurable: true, value: 1000 });
    Object.defineProperty(body, 'clientHeight', { configurable: true, value: 400 });
    body.scrollTop = 50;
    const { unmount } = render(<KitoSheetSwipe />);
    drag(sheet.querySelector('[data-row]')!, 300);
    expect(transform(sheet)).toBe('');
    // The head still takes the sheet.
    touch('touchstart', sheet.querySelector('[data-kito-sheet-head] span')!, 100);
    touch('touchmove', sheet.querySelector('[data-kito-sheet-head] span')!, 140);
    touch('touchmove', sheet.querySelector('[data-kito-sheet-head] span')!, 200);
    expect(transform(sheet)).toBe('translateY(60px)');
    unmount();

    sheet = menuSheet({ back: true });
    render(<KitoSheetSwipe />);
    drag(sheet.querySelector('[data-row]')!, 300);
    expect(transform(sheet)).toBe('');
    cleanup();

    media(false);
    sheet = menuSheet();
    render(<KitoSheetSwipe />);
    drag(sheet.querySelector('[data-row]')!, 300);
    expect(transform(sheet)).toBe('');
  });

  it('does not count the end of a pull as a tap on the row under the finger', () => {
    const sheet = menuSheet();
    const row = vi.fn();
    sheet.querySelector('[data-row]')!.addEventListener('click', row);
    render(<KitoSheetSwipe />);
    drag(sheet.querySelector('[data-row]')!, 100);
    act(() => { (sheet.querySelector('[data-row]') as HTMLElement).click(); });
    expect(row).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(500); });
    act(() => { (sheet.querySelector('[data-row]') as HTMLElement).click(); });
    expect(row).toHaveBeenCalledTimes(1);
  });

  it('reads the sheet\'s height once per pull, not on every frame (r6k)', () => {
    const sheet = menuSheet();
    let reads = 0;
    Object.defineProperty(sheet, 'offsetHeight', { configurable: true, get: () => { reads += 1; return 600; } });
    render(<KitoSheetSwipe />);
    drag(sheet.querySelector('[data-row]')!, 300);
    expect(reads).toBe(1);
    act(() => { vi.advanceTimersByTime(KITO_SWIPE_AWAY_MAX_MS); });
    expect(reads).toBe(1);
  });

  it('leaves a move the browser already scrolls with to the browser (r6k)', () => {
    const sheet = menuSheet();
    render(<KitoSheetSwipe />);
    const row = sheet.querySelector('[data-row]')!;
    touch('touchstart', row, 100);
    const first = touch('touchmove', row, 140, 50, false);
    touch('touchmove', row, 220, 50, false);
    expect(first.defaultPrevented).toBe(false);
    expect(transform(sheet)).toBe('');
    touch('touchend', row, 220);
  });

  it('keeps the pull from the page: no pull-to-refresh behind a menu sheet', () => {
    const onRefresh = vi.fn();
    function Page() {
      const { indicator } = useRefreshGesture({ onRefresh });
      return <>{indicator}<KitoSheetSwipe /></>;
    }
    render(<Page />);
    const sheet = menuSheet();
    const seen = vi.fn();
    window.addEventListener('touchmove', seen);
    drag(sheet.querySelector('[data-row]')!, 300);
    act(() => { vi.advanceTimersByTime(1000); });
    window.removeEventListener('touchmove', seen);
    expect(seen).not.toHaveBeenCalled();
    expect(onRefresh).not.toHaveBeenCalled();
  });
});
