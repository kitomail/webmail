import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type React from 'react';
import { useLongPress } from '@/hooks/use-long-press';

const touch = (x = 5, y = 5) => ({ touches: [{ clientX: x, clientY: y }], preventDefault: () => {} }) as unknown as React.TouchEvent;

describe('kitomail: the pressed look waits for a resting finger', () => {
  afterEach(() => vi.useRealTimers());

  it('shows nothing when a swipe starts on a row', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress(onLongPress, true));
    act(() => result.current.onTouchStart(touch(5, 5)));
    expect(result.current.isPressed).toBe(false);
    act(() => { vi.advanceTimersByTime(40); });
    act(() => result.current.onTouchMove(touch(5, 25)));
    act(() => { vi.advanceTimersByTime(800); });
    expect(result.current.isPressed).toBe(false);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('shows the pressed look after 150 ms at rest and opens the menu at 500 ms', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress(onLongPress, true));
    act(() => result.current.onTouchStart(touch()));
    act(() => { vi.advanceTimersByTime(149); });
    expect(result.current.isPressed).toBe(false);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.isPressed).toBe(true);
    act(() => { vi.advanceTimersByTime(350); });
    expect(onLongPress).toHaveBeenCalledTimes(1);
    expect(result.current.isPressed).toBe(false);
  });

  it('a quick tap shows nothing and fires nothing', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { result } = renderHook(() => useLongPress(onLongPress, true));
    act(() => result.current.onTouchStart(touch()));
    act(() => { vi.advanceTimersByTime(80); });
    act(() => result.current.onTouchEnd(touch()));
    act(() => { vi.advanceTimersByTime(800); });
    expect(result.current.isPressed).toBe(false);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('a cancelled touch leaves no pressed look behind', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useLongPress(vi.fn(), true));
    act(() => result.current.onTouchStart(touch()));
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current.isPressed).toBe(true);
    act(() => result.current.onTouchCancel());
    expect(result.current.isPressed).toBe(false);
  });

  it('stays off when disabled', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useLongPress(vi.fn(), false));
    act(() => result.current.onTouchStart(touch()));
    act(() => { vi.advanceTimersByTime(300); });
    expect(result.current.isPressed).toBe(false);
  });
});
