import { act, renderHook } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { useSwipeActions, SWIPE_REVEAL_DISTANCE, SWIPE_OPEN_OFFSET } from "@/hooks/use-swipe-actions";

/** Build a minimal React.TouchEvent-like object with one touch point. */
function touch(x: number, y: number) {
  return { touches: [{ clientX: x, clientY: y }] } as unknown as React.TouchEvent;
}

function drag(result: { current: ReturnType<typeof useSwipeActions> }, from: number, to: number, y = 0) {
  act(() => result.current.swipeHandlers.onTouchStart(touch(from, y)));
  act(() => result.current.swipeHandlers.onTouchMove(touch(to, y)));
  act(() => result.current.swipeHandlers.onTouchEnd());
}

// No row to measure in a hook test: the hook assumes a 360 px row, so a long
// swipe is anything past 180 px.
const LONG = 200;

describe("useSwipeActions", () => {
  it("fires the right action on a long swipe to the right", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    drag(result, 0, LONG);
    expect(onCommit).toHaveBeenCalledWith("right");
  });

  it("fires the left action on a long swipe to the left", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    drag(result, 300, 300 - LONG);
    expect(onCommit).toHaveBeenCalledWith("left");
  });

  it("opens the row on a short swipe without firing, and fires when its button is tapped", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    drag(result, 300, 300 - (SWIPE_REVEAL_DISTANCE + 20));
    expect(onCommit).not.toHaveBeenCalled();
    expect(result.current.open).toBe("left");
    expect(result.current.offsetX).toBe(-SWIPE_OPEN_OFFSET);
    act(() => result.current.commitOpen());
    expect(onCommit).toHaveBeenCalledWith("left");
    expect(result.current.open).toBeNull();
  });

  it("closes an open row on a tap, and the tap opens nothing", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    drag(result, 0, SWIPE_REVEAL_DISTANCE + 20);
    expect(result.current.open).toBe("right");
    result.current.consumeTap();
    act(() => result.current.swipeHandlers.onTouchStart(touch(10, 0)));
    act(() => result.current.swipeHandlers.onTouchEnd());
    expect(result.current.open).toBeNull();
    expect(result.current.offsetX).toBe(0);
    expect(result.current.consumeTap()).toBe(true);
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("does nothing on a very short drag", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    drag(result, 0, 30);
    expect(onCommit).not.toHaveBeenCalled();
    expect(result.current.open).toBeNull();
    expect(result.current.offsetX).toBe(0);
  });

  it("does not open or fire toward a side with no action", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: false, hasRight: true, onCommit }),
    );
    drag(result, 300, 300 - LONG);
    expect(onCommit).not.toHaveBeenCalled();
    expect(result.current.open).toBeNull();
  });

  it("ignores a mostly-vertical drag (list scroll)", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    act(() => result.current.swipeHandlers.onTouchStart(touch(0, 0)));
    act(() => result.current.swipeHandlers.onTouchMove(touch(8, 60)));
    act(() => result.current.swipeHandlers.onTouchEnd());
    expect(onCommit).not.toHaveBeenCalled();
    expect(result.current.offsetX).toBe(0);
  });

  it("reports a tap to consume after a swipe", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() =>
      useSwipeActions({ enabled: true, hasLeft: true, hasRight: true, onCommit }),
    );
    drag(result, 0, LONG);
    expect(result.current.consumeTap()).toBe(true);
    // Only once.
    expect(result.current.consumeTap()).toBe(false);
  });
});
