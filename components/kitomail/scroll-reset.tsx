'use client';

import { useEffect } from 'react';

/**
 * kitomail: iOS (web app on the home screen) leaves the page scrolled by the
 * status bar's height after turning the phone to landscape and back. The app
 * locks page scrolling on phones, so the page can't scroll back by itself and
 * stays shifted up, with an empty strip at the bottom. After a turn, put it
 * back at the top. Only on a turn, and not while a text field has focus:
 * iOS scrolls the page to show a field above the keyboard.
 */
function isTyping(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

export function resetTurnShift(): void {
  if (isTyping()) return;
  if (window.scrollY !== 0 || document.documentElement.scrollTop !== 0) {
    window.scrollTo(0, 0);
  }
}

export function KitomailScrollReset() {
  useEffect(() => {
    const timers: number[] = [];
    const onTurn = () => {
      for (const ms of [100, 400, 1000]) timers.push(window.setTimeout(resetTurnShift, ms));
    };
    const orientation = typeof screen !== 'undefined' ? screen.orientation : undefined;
    window.addEventListener('orientationchange', onTurn);
    orientation?.addEventListener?.('change', onTurn);
    return () => {
      window.removeEventListener('orientationchange', onTurn);
      orientation?.removeEventListener?.('change', onTurn);
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);
  return null;
}
