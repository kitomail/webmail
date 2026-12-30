import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useKitoSearchScrollLock } from "../use-kito-search-scroll-lock";

function touch(type: "touchstart" | "touchmove", target: EventTarget, clientY: number) {
  const event = new Event(type, { bubbles: true, cancelable: true }) as Event & { touches: Array<{ clientY: number }> };
  Object.defineProperty(event, "touches", { value: [{ clientY }] });
  target.dispatchEvent(event);
  return event;
}

function scroller(scrollTop: number) {
  const el = document.createElement("div");
  Object.defineProperty(el, "scrollHeight", { value: 1000 });
  Object.defineProperty(el, "clientHeight", { value: 400 });
  el.scrollTop = scrollTop;
  const row = document.createElement("div");
  el.appendChild(row);
  document.body.appendChild(el);
  return { el, row };
}

describe("useKitoSearchScrollLock", () => {
  it("marks <html> while active and cleans up", () => {
    const { unmount } = renderHook(() => useKitoSearchScrollLock(true, null));
    expect(document.documentElement.hasAttribute("data-kito-search-open")).toBe(true);
    unmount();
    expect(document.documentElement.hasAttribute("data-kito-search-open")).toBe(false);
  });

  it("stops drags outside the suggestions", () => {
    renderHook(() => useKitoSearchScrollLock(true, null));
    touch("touchstart", document.body, 300);
    expect(touch("touchmove", document.body, 250).defaultPrevented).toBe(true);
  });

  it("lets the suggestions scroll while they have room, not past their top", () => {
    const { el, row } = scroller(100);
    renderHook(() => useKitoSearchScrollLock(true, el));
    touch("touchstart", row, 300);
    expect(touch("touchmove", row, 250).defaultPrevented).toBe(false);
    el.scrollTop = 0;
    touch("touchstart", row, 300);
    expect(touch("touchmove", row, 350).defaultPrevented).toBe(true);
  });

  it("does nothing while inactive", () => {
    renderHook(() => useKitoSearchScrollLock(false, null));
    expect(document.documentElement.hasAttribute("data-kito-search-open")).toBe(false);
    touch("touchstart", document.body, 300);
    expect(touch("touchmove", document.body, 250).defaultPrevented).toBe(false);
  });
});
