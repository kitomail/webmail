import { useEffect, useLayoutEffect, useRef } from 'react';
import { useFocusTrap } from '@/hooks/use-focus-trap';

interface UseEdgeDrawerOptions {
  /** Whether the drawer is open over the page. */
  open: boolean;
  /** Closes it: Escape, and whatever else the caller wires (scrim, X, a pick). */
  onClose: () => void;
  /**
   * Where the focus goes back to when the button that opened the drawer is
   * gone by then (a header that rendered again).
   */
  returnFocus?: () => HTMLElement | null | undefined;
  /**
   * kitomail: a swipe towards the end edge opens the closed drawer, on a
   * phone. It starts at least EDGE_KEEP px from the start edge: the edge
   * itself stays iOS's Back gesture. Undefined where nothing opens it so.
   */
  onSwipeOpen?: () => void;
}

/** kitomail: the strip at the start edge left to the system's Back swipe. */
export const EDGE_KEEP = 25;
/** How far the finger travels before the drawer opens. */
const SWIPE_OPEN_DISTANCE = 60;
/** Where a swipe must not open the drawer: fields, open windows, sheets, bars. */
const NO_SWIPE_OPEN =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="alertdialog"], [data-kito-sheet], [data-kito-select-bar], [data-no-drawer-swipe]';

function scrollsSideways(el: Element | null): boolean {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (!(node instanceof HTMLElement)) continue;
    if (node.scrollWidth > node.clientWidth + 1) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX === 'auto' || overflowX === 'scroll') return true;
    }
  }
  return false;
}

/**
 * The keyboard side of a sidebar opened over the page as a drawer (Mail's
 * folders on a phone, Calendar, Contacts and Files below the full desktop):
 * the focus goes to the current item in it, else the first, Tab stays inside
 * until it closes, Escape closes it, and however it closes (Escape, the scrim,
 * a close button, a pick) the focus goes back to the button that opened it,
 * unless the pick moved it somewhere else on purpose.
 *
 * Returns the ref for the drawer's element.
 */
export function useEdgeDrawer({ open, onClose, returnFocus, onSwipeOpen }: UseEdgeDrawerOptions) {
  const ref = useFocusTrap({
    isActive: open,
    onEscape: onClose,
    restoreFocus: false,
    initialFocus: () => ref.current?.querySelector<HTMLElement>(
      '[aria-current]:not(:disabled):not([tabindex="-1"])'
    ),
  });

  // The opener, read before the trap moves the focus into the drawer.
  const openerRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useRef(returnFocus);
  useLayoutEffect(() => {
    returnFocusRef.current = returnFocus;
    if (!open) return;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !ref.current?.contains(active)) {
      openerRef.current = active;
    }
  });

  // kitomail: a swipe towards the start edge closes the drawer, as on
  // Android and in Proton. The drawer follows the finger; let go past a
  // third of its width (at most 80 px) and it closes, else it snaps back.
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    const el = ref.current;
    if (!open || !el) return;
    const toStart = getComputedStyle(el).direction === 'rtl' ? 1 : -1;
    let sx = 0, sy = 0, dx = 0;
    let decided = false, dragging = false;
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      dx = 0; decided = false; dragging = false;
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const mx = e.touches[0].clientX - sx;
      const my = e.touches[0].clientY - sy;
      if (!decided) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        decided = true;
        dragging = mx * toStart > 0 && Math.abs(mx) > Math.abs(my) * 1.2;
        if (dragging) el.style.transition = 'none';
      }
      if (!dragging) return;
      e.preventDefault();
      dx = mx * toStart > 0 ? mx : 0;
      el.style.transform = `translateX(${dx}px)`;
    };
    const end = () => {
      if (!dragging) return;
      dragging = false;
      el.style.transition = '';
      if (Math.abs(dx) > Math.min(80, (el.offsetWidth || 288) / 3)) {
        // The inline offset stays until the drawer is closed (cleanup
        // below), so it slides on from where the finger let go.
        onCloseRef.current();
      } else {
        el.style.transform = '';
      }
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
      el.style.transition = '';
      el.style.transform = '';
    };
  }, [open, ref]);

  // kitomail: the opening swipe, while the drawer is closed.
  const onSwipeOpenRef = useRef(onSwipeOpen);
  useLayoutEffect(() => { onSwipeOpenRef.current = onSwipeOpen; });
  const swipeOpens = !!onSwipeOpen;
  useEffect(() => {
    if (open || !swipeOpens || typeof window === 'undefined') return;
    if (!window.matchMedia?.('(max-width: 767px)').matches) return;
    const rtl = getComputedStyle(document.documentElement).direction === 'rtl';
    let sx = 0, sy = 0;
    let tracking = false, decided = false;
    const start = (e: TouchEvent) => {
      tracking = false;
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const fromStart = rtl ? window.innerWidth - t.clientX : t.clientX;
      if (fromStart < EDGE_KEEP) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(NO_SWIPE_OPEN)) return;
      if (document.querySelector('[data-kito-sheet], [aria-modal="true"]')) return;
      if (scrollsSideways(target)) return;
      sx = t.clientX; sy = t.clientY;
      tracking = true; decided = false;
    };
    const move = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const mx = (e.touches[0].clientX - sx) * (rtl ? -1 : 1);
      const my = e.touches[0].clientY - sy;
      if (!decided) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        decided = true;
        // Only a clearly sideways swipe towards the end edge; anything else
        // (scrolling the list, a row's swipe to the start) is left alone.
        if (!(mx > 0 && Math.abs(mx) > Math.abs(my) * 1.5)) { tracking = false; return; }
      }
      if (mx > SWIPE_OPEN_DISTANCE) {
        tracking = false;
        onSwipeOpenRef.current?.();
      }
    };
    const stop = () => { tracking = false; };
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', stop);
    document.addEventListener('touchcancel', stop);
    return () => {
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', stop);
      document.removeEventListener('touchcancel', stop);
    };
  }, [open, swipeOpens]);

  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      // The current item can sit in a folded group: then the first one.
      const root = ref.current;
      if (root && !root.contains(document.activeElement)) {
        root.querySelector<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'
        )?.focus();
      }
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const active = document.activeElement;
    // A pick that moved the focus on (a dialog, a form) keeps it there.
    if (active && active !== document.body && !ref.current?.contains(active)) return;
    const opener = openerRef.current;
    openerRef.current = null;
    (opener?.isConnected ? opener : returnFocusRef.current?.())?.focus();
  }, [open, ref]);

  return ref;
}
