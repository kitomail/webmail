"use client";

import { useEffect } from "react";

/** kitomail: how far the keyboard must cover the page before it counts as open. */
const KEYBOARD_MIN = 120;
const PHONE_QUERY = "(max-width: 767px)";

/**
 * kitomail: iOS does not shrink the page when the keyboard opens, it only
 * scrolls it, and CSS can't tell where the keyboard starts. This marks
 * `<html data-kito-kb>` while the on-screen keyboard (or the bar above a
 * hardware keyboard) covers the page, and keeps `--kito-vv-bottom` at the
 * visible area's lower edge, measured from the top of the layout viewport -
 * where a `position: fixed` footer has to end to sit just above it.
 */
export function computeKeyboard(
  layoutHeight: number,
  vv: { height: number; offsetTop: number } | null,
): { open: boolean; bottom: number } {
  if (!vv) return { open: false, bottom: layoutHeight };
  const bottom = vv.offsetTop + vv.height;
  const covered = layoutHeight - vv.height;
  return { open: covered >= KEYBOARD_MIN, bottom: Math.round(bottom) };
}

export function KitoKeyboardHost() {
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport || !window.matchMedia) return;
    const vv = window.visualViewport;
    const root = document.documentElement;
    let frame = 0;
    // The page's height without a keyboard: iOS 26 shrinks innerHeight part of
    // the way while the keyboard is up, so the height seen before typing counts.
    let baseline = window.innerHeight;
    const apply = () => {
      frame = 0;
      const phone = window.matchMedia(PHONE_QUERY).matches;
      const active = document.activeElement;
      const typing = !!active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || (active as HTMLElement).isContentEditable);
      if (!typing) baseline = window.innerHeight;
      const { open, bottom } = computeKeyboard(Math.max(baseline, window.innerHeight), vv);
      // The raw numbers too, so the stylesheet can be tuned without a new build.
      root.style.setProperty("--kito-vv-top", `${Math.round(vv.offsetTop)}px`);
      root.style.setProperty("--kito-vv-h", `${Math.round(vv.height)}px`);
      root.style.setProperty("--kito-ih", `${window.innerHeight}px`);
      if (phone && typing && open) {
        root.setAttribute("data-kito-kb", "");
        root.style.setProperty("--kito-vv-bottom", `${bottom}px`);
      } else {
        root.removeAttribute("data-kito-kb");
        root.style.removeProperty("--kito-vv-bottom");
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(apply); };
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    apply();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      root.removeAttribute("data-kito-kb");
      for (const name of ["--kito-vv-bottom", "--kito-vv-top", "--kito-vv-h", "--kito-ih"]) root.style.removeProperty(name);
    };
  }, []);
  return null;
}
