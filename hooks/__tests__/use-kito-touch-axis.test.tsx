import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kitoBounceOffset, kitoGestureAxis, useKitoTouchAxis, KITO_HOLD_MS } from '../use-kito-touch-axis';

// kitomail (12.12.2026): phone calendar — one axis per gesture; past the top or
// bottom only the content under the head bounces (curve B) and swings back.

function Grid({ enabled = true, lockAxis }: { enabled?: boolean; lockAxis?: boolean }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  useKitoTouchAxis({ rootRef, headerRef, enabled, lockAxis });
  return (
    <div ref={rootRef} data-testid="root">
      <div>
        <div data-testid="week-start-sentinel" />
        <div ref={headerRef} data-testid="head" />
        <div data-testid="body" />
      </div>
    </div>
  );
}

const touch = (type: string, el: Element, x: number, y: number) => {
  const e = new Event(type, { bubbles: true, cancelable: true }) as Event & { touches: unknown };
  Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
  el.dispatchEvent(e);
  return e;
};

let now = 0;
beforeEach(() => { now = 1000; vi.spyOn(Date, 'now').mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); });

function setup(scroll: { top: number; height: number; client: number }, lockAxis?: boolean) {
  const r = render(<Grid lockAxis={lockAxis} />);
  const root = r.getByTestId('root');
  Object.defineProperty(root, 'scrollTop', { configurable: true, get: () => scroll.top });
  Object.defineProperty(root, 'scrollHeight', { configurable: true, get: () => scroll.height });
  Object.defineProperty(root, 'clientHeight', { configurable: true, get: () => scroll.client });
  return { ...r, root, body: r.getByTestId('body'), head: r.getByTestId('head'), sentinel: r.getByTestId('week-start-sentinel') };
}

describe('curve and axis', () => {
  it('curve B is damped from the start and stays below the pane height', () => {
    expect(kitoBounceOffset(0, 400)).toBe(0);
    expect(kitoBounceOffset(100, 400)).toBeLessThan(100);
    expect(kitoBounceOffset(5000, 400)).toBeLessThan(400);
    expect(kitoBounceOffset(-100, 400)).toBeCloseTo(-kitoBounceOffset(100, 400));
  });
  it('the first movement decides the axis; sideways only within 20°', () => {
    expect(kitoGestureAxis(10, 3)).toBe('x'); // 17°
    expect(kitoGestureAxis(8, 3)).toBe('y'); // 21°: a diagonal scrolls
    expect(kitoGestureAxis(10, -7)).toBe('y'); // 35°
    expect(kitoGestureAxis(3, 8)).toBe('y');
    expect(kitoGestureAxis(0, 0)).toBeNull();
  });
});

describe('useKitoTouchAxis', () => {
  it('begun sideways, the content does not scroll up or down for the whole gesture', () => {
    const { root } = setup({ top: 300, height: 2000, client: 400 });
    touch('touchstart', root, 100, 100);
    expect(touch('touchmove', root, 110, 102).defaultPrevented).toBe(true);
    // the finger turns and circles: still no vertical scroll
    expect(touch('touchmove', root, 112, 160).defaultPrevented).toBe(true);
    expect(touch('touchmove', root, 90, 40).defaultPrevented).toBe(true);
  });

  it('begun up or down, it scrolls natively in the middle', () => {
    const { root, body } = setup({ top: 300, height: 2000, client: 400 });
    touch('touchstart', root, 100, 100);
    expect(touch('touchmove', root, 102, 120).defaultPrevented).toBe(false);
    expect(body.style.transform).toBe('');
  });

  it('pulled past the top, only the content under the head moves, then swings back', () => {
    const { root, body, head, sentinel } = setup({ top: 0, height: 2000, client: 400 });
    touch('touchstart', root, 100, 100);
    touch('touchmove', root, 100, 110);
    expect(touch('touchmove', root, 100, 200).defaultPrevented).toBe(true);
    expect(body.style.transform).toMatch(/translate3d\(0(?:px)?, \d+(\.\d+)?px, 0(?:px)?\)/);
    expect(head.style.transform).toBe('');
    expect(sentinel.style.transform).toBe('');
    touch('touchend', root, 100, 200);
    expect(body.style.transform).toBe('');
    expect(body.style.transition).toContain('350ms');
  });

  it('pulled past the bottom, the content moves up', () => {
    const { root, body } = setup({ top: 1600, height: 2000, client: 400 });
    touch('touchstart', root, 100, 300);
    touch('touchmove', root, 100, 290);
    touch('touchmove', root, 100, 200);
    expect(body.style.transform).toMatch(/translate3d\(0(?:px)?, -\d/);
  });

  it('a finger that rests first (long press) is left alone', () => {
    const { root, body } = setup({ top: 0, height: 2000, client: 400 });
    touch('touchstart', root, 100, 100);
    now += KITO_HOLD_MS + 1;
    expect(touch('touchmove', root, 140, 200).defaultPrevented).toBe(false);
    expect(body.style.transform).toBe('');
  });

  it('a diagonal (30°) scrolls up and down instead of locking sideways', () => {
    const { root } = setup({ top: 300, height: 2000, client: 400 });
    touch('touchstart', root, 100, 100);
    expect(touch('touchmove', root, 112, 93).defaultPrevented).toBe(false);
    expect(touch('touchmove', root, 160, 60).defaultPrevented).toBe(false);
  });

  it('Week (lockAxis false): a sideways gesture is left to iOS, the bounce stays', () => {
    const { root, body } = setup({ top: 0, height: 2000, client: 400 }, false);
    touch('touchstart', root, 100, 100);
    expect(touch('touchmove', root, 110, 102).defaultPrevented).toBe(false);
    expect(touch('touchmove', root, 160, 100).defaultPrevented).toBe(false);
    touch('touchend', root, 160, 100);
    touch('touchstart', root, 100, 100);
    touch('touchmove', root, 100, 110);
    touch('touchmove', root, 100, 200);
    expect(body.style.transform).toMatch(/translate3d\(0(?:px)?, \d/);
  });

  it('does nothing when disabled (desktop)', () => {
    const r = render(<Grid enabled={false} />);
    const root = r.getByTestId('root');
    touch('touchstart', root, 100, 100);
    expect(touch('touchmove', root, 120, 101).defaultPrevented).toBe(false);
  });
});
