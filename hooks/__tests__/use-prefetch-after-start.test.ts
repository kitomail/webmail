import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('usePrefetchAfterStart', () => {
  it('lets links on "/" prefetch after the timeout when the address never moves on', async () => {
    const { usePrefetchAfterStart, START_PREFETCH_TIMEOUT_MS } = await import('../use-prefetch-after-start');
    const { result } = renderHook(() => usePrefetchAfterStart('/'));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(START_PREFETCH_TIMEOUT_MS));
    expect(result.current).toBe(true);
  });

  it('lets links prefetch at once on any other page', async () => {
    const { usePrefetchAfterStart } = await import('../use-prefetch-after-start');
    const { result } = renderHook(() => usePrefetchAfterStart('/calendar'));
    expect(result.current).toBe(true);
  });
});

// kitomail (r9j): the rail's links fetch whole pages ahead and keep them fresh.
describe('usePagesAhead', () => {
  const view = (state: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  afterEach(() => view('visible'));

  async function rail(path: string) {
    const { usePagesAhead, PAGES_LOOK_MS } = await import('../use-prefetch-after-start');
    const seen: boolean[] = [];
    const hook = renderHook(() => { const ahead = usePagesAhead(path); seen.push(ahead); return ahead; });
    return { ...hook, seen, PAGES_LOOK_MS };
  }

  it('waits on "/" like the links do', async () => {
    const { result } = await rail('/');
    expect(result.current).toBe(false);
  });

  it('lets the links start over every minute in view', async () => {
    const { result, seen, PAGES_LOOK_MS } = await rail('/mail');
    expect(seen).toEqual([true]);
    act(() => vi.advanceTimersByTime(PAGES_LOOK_MS));
    expect(seen).toEqual([true, false, true]);
    act(() => vi.advanceTimersByTime(PAGES_LOOK_MS));
    expect(seen).toEqual([true, false, true, false, true]);
    expect(result.current).toBe(true);
  });

  it('not out of view, but at once when the app comes back', async () => {
    const { seen, PAGES_LOOK_MS } = await rail('/mail');
    act(() => view('hidden'));
    act(() => vi.advanceTimersByTime(PAGES_LOOK_MS * 10));
    expect(seen).toEqual([true]);
    act(() => view('visible'));
    expect(seen).toEqual([true, false, true]);
  });

  it('stops with the rail', async () => {
    const { unmount, seen, PAGES_LOOK_MS } = await rail('/mail');
    unmount();
    act(() => view('visible'));
    act(() => vi.advanceTimersByTime(PAGES_LOOK_MS * 3));
    expect(seen).toEqual([true]);
  });
});
