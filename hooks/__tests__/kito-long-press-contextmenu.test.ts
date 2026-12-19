import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type React from 'react';
import { useLongPress } from '@/hooks/use-long-press';

const touch = (x = 5, y = 5) => ({ touches: [{ clientX: x, clientY: y }], preventDefault: () => {} }) as unknown as React.TouchEvent;
const ctx = () => ({ preventDefault: vi.fn(), stopPropagation: vi.fn() });

describe('kitomail: Android contextmenu during a long press', () => {
  afterEach(() => vi.useRealTimers());

  it('fires the long press once and keeps the menu shut when contextmenu comes first', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress(onLongPress, true));
    act(() => result.current.onTouchStart(touch()));
    const e = ctx();
    let taken = false;
    act(() => { taken = result.current.takeOverContextMenu(e); });
    expect(taken).toBe(true);
    expect(e.preventDefault).toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(800); });
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('keeps the menu shut without firing again when the long press came first', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress(onLongPress, true));
    act(() => result.current.onTouchStart(touch()));
    act(() => { vi.advanceTimersByTime(600); });
    let taken = false;
    act(() => { taken = result.current.takeOverContextMenu(ctx()); });
    expect(taken).toBe(true);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });

  it('leaves a mouse right-click alone', () => {
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress(onLongPress, true));
    const e = ctx();
    expect(result.current.takeOverContextMenu(e)).toBe(false);
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
  });
});
