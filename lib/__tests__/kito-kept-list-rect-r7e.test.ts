import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeKeptRect } from '@/lib/virtual-row-measure';

// kitomail (r7e, 22.12.2026, phone): the mail list keeps its rows while an open message
// hides it, so coming back does not show an empty list for a moment.

let resized: () => void = () => {};
const original = globalThis.ResizeObserver;

beforeEach(() => {
  globalThis.ResizeObserver = class {
    constructor(cb: () => void) { resized = cb; }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Object.defineProperty(window, 'ResizeObserver', { configurable: true, value: globalThis.ResizeObserver });
});
afterEach(() => { globalThis.ResizeObserver = original; Object.defineProperty(window, 'ResizeObserver', { configurable: true, value: original }); });

function watch(keep: boolean, first = { width: 390, height: 800 }) {
  const element = document.createElement('div');
  const size = (width: number, height: number) => {
    Object.defineProperty(element, 'clientWidth', { configurable: true, value: width });
    Object.defineProperty(element, 'clientHeight', { configurable: true, value: height });
  };
  size(first.width, first.height);
  const onRect = vi.fn();
  observeKeptRect(() => keep)({ scrollElement: element, targetWindow: window, options: {} } as never, onRect);
  return { onRect, size: (w: number, h: number) => { size(w, h); resized(); } };
}

describe('kitomail: a hidden list keeps its size (r7e)', () => {
  it('ignores "no size" while hidden and hears the next real one', () => {
    const { onRect, size } = watch(true);
    expect(onRect).toHaveBeenLastCalledWith({ width: 390, height: 800 });
    size(0, 0);
    expect(onRect).toHaveBeenCalledTimes(1);
    size(800, 390);
    expect(onRect).toHaveBeenLastCalledWith({ width: 800, height: 390 });
  });

  it('a list hidden from the start says so', () => {
    const { onRect } = watch(true, { width: 0, height: 0 });
    expect(onRect).toHaveBeenLastCalledWith({ width: 0, height: 0 });
  });

  it('elsewhere (no phone) nothing changes', () => {
    const { onRect, size } = watch(false);
    size(0, 0);
    expect(onRect).toHaveBeenLastCalledWith({ width: 0, height: 0 });
  });
});
