"use client";

import { useEffect, useRef, useState } from "react";
import { isKitoPhone, useKitoPhone } from "@/hooks/use-kito-phone";
import { useKitoStep } from "@/hooks/use-kito-step";
import { armKitoLayerAhead, kitoStepsSettled, kitoStepsWaiting } from "@/lib/kito-steps";
import { generateUUID } from "@/lib/uuid";
import { useOwnsKeyboard } from "@/hooks/use-pane-context";

const STATE_KEY = "__closeOnBack";
/** On an entry the page pushed above an open layer's: it carries the layer's mark, but isn't the layer's to take off. */
const ABOVE_KEY = "__aboveCloseOnBack";
const BELOW_KEY = "__belowPage";
const REOPEN_KEY = "__reopenLayer";
const HIDDEN_KEY = "__hiddenLayer";
const FORWARD_KEY = "__forwardFromLayer";

// Closing one layer can leave an asynchronous Back traversal in flight. The
// next layer must not push its entry until that completes, or the traversal
// would pop it and close the layer at once.
let pendingHistoryBack: Promise<void> | null = null;

/**
 * Resolves once the Back a closed layer took to remove its history entry has
 * landed. A navigation started before then would be undone by it.
 */
export function historySettled(): Promise<void> {
  // kitomail (r8h): the phone has steps of its own (lib/kito-steps.ts).
  if (kitoStepsWaiting()) return kitoStepsSettled();
  return pendingHistoryBack ?? Promise.resolve();
}

const currentState = () => (window.history.state ?? {}) as Record<string, unknown>;
const currentEntry = () => currentState()[STATE_KEY];
const isOwnEntry = (id: string) => currentEntry() === id && !currentState()[ABOVE_KEY];

// A tab losing focus leaves its form in place. A dismissed form gives up its entry.
let closingEntry: string | null = null;

// Each layer remembers the one it covers. A preview over full screen
// returns to the same two steps when its tab comes back into view.
const liveLayers = new Map<string, string | undefined>();

function covers(top: unknown, id: string): boolean {
  while (typeof top === "string") {
    if (top === id) return true;
    top = liveLayers.get(top);
  }
  return false;
}

/** Only a reversible layer can be resumed when the shell replaces its route. */
export function restorableLayer() {
  const state = currentState();
  const id = state[STATE_KEY];
  if (!state[REOPEN_KEY] || typeof id !== "string") return null;
  return { [STATE_KEY]: id, [REOPEN_KEY]: true, [ABOVE_KEY]: state[ABOVE_KEY], [BELOW_KEY]: state[BELOW_KEY] };
}

// A message above the layer stays in the history after Exit, but must
// not reopen the layer on reload.
function keepPage(state: Record<string, unknown>) {
  const { [STATE_KEY]: _id, [ABOVE_KEY]: _above, [REOPEN_KEY]: _reopen, ...page } = state;
  window.history.replaceState(page, "");
}

export function skipClosedLayer(state: Record<string, unknown>, fromSamePage: boolean): boolean {
  const layer = state[STATE_KEY];
  if (typeof layer !== "string" || liveLayers.has(layer)) return false;
  if (state[ABOVE_KEY]) keepPage(state);
  if (!state[BELOW_KEY]) return false;
  window.history.go(fromSamePage ? 1 : -1);
  return true;
}

export function pushPageEntry(state: Record<string, unknown>, url?: string): void {
  const {
    [STATE_KEY]: layer, [ABOVE_KEY]: above, [BELOW_KEY]: _below, [REOPEN_KEY]: reopen,
    [HIDDEN_KEY]: hidden, [FORWARD_KEY]: _from, ...rest
  } = state;
  if (pendingHistoryBack) {
    // The browser is still removing a dismissed form. Write the new tab on top
    // of the entry we land on, without carrying the form's mark along.
    void pendingHistoryBack.then(() => window.history.pushState(rest, "", url));
  } else if (hidden) {
    window.history.pushState({ ...rest, [FORWARD_KEY]: hidden }, "", url);
  } else if (layer && layer === closingEntry) {
    window.history.replaceState(rest, "", url);
  } else if (typeof layer !== "string" || !liveLayers.has(layer)) {
    window.history.pushState(rest, "", url);
  } else {
    // Back must visit the first message in full screen before leaving it.
    if (!above) window.history.replaceState({ ...currentState(), [BELOW_KEY]: true }, "");
    window.history.pushState({ ...rest, [STATE_KEY]: layer, [REOPEN_KEY]: reopen, [ABOVE_KEY]: true }, "", url);
  }
}

/** Takes the entry on top off again without Next.js hearing of it (see the clean-up below). */
function quietBack(): void {
  const url = window.location.href;
  pendingHistoryBack = new Promise<void>((resolve) => {
    window.addEventListener("popstate", (event) => {
      event.stopImmediatePropagation();
      if (window.location.href !== url) window.history.replaceState(window.history.state, "", url);
      pendingHistoryBack = null;
      resolve();
    }, { once: true, capture: true });
  });
  window.history.back();
}

// kitomail (r4m): an entry made on the tap, before the layer is drawn.
let aheadId: string | null = null;

/**
 * kitomail (r4m, 13.12.2026): makes the entry for a layer that is about to
 * open, right on the tap. iOS takes the picture it shows in its back swipe when
 * an entry is made; made after the layer was drawn, the picture of the page
 * below showed the layer already. The layer's hook takes this entry as its own
 * when it opens; one that no layer took is taken back off after a second.
 */
export function armCloseOnBackAhead(): void {
  if (typeof window === "undefined" || aheadId || pendingHistoryBack) return;
  if (isKitoPhone()) { armKitoLayerAhead(); return; }
  const id = generateUUID();
  aheadId = id;
  window.history.pushState({ ...window.history.state, [STATE_KEY]: id, [ABOVE_KEY]: undefined }, "");
  window.setTimeout(() => {
    if (aheadId !== id) return;
    aheadId = null;
    if (currentEntry() === id) quietBack();
  }, 1000);
}

interface UseCloseOnBackOptions {
  /** Called when browser Back (or the phone's back gesture) leaves the entry. */
  onBack: () => void;
  /** A reversible view, such as full screen, can reopen on Forward. */
  onForward?: () => void;
  /** Whether the layer is open: it holds a history entry while it is. */
  active?: boolean;
  /**
   * Whether Back should stay on the layer for now, e.g. an editor with
   * unsaved changes that asks first. Checked as Back lands: the entry is put
   * back at once, so another Back while `onBack` asks is caught too, and
   * `onBack` decides whether to close.
   */
  shouldHold?: () => boolean;
  /** kitomail (r8i, phone): the page opens the layer again by its address (useKitoStep). */
  keeps?: boolean;
}

export interface CloseOnBack {
  /** Holds an entry again after `onBack` decided to stay open. */
  rearm: () => void;
  /** Whether the entry is there now, e.g. before a `router.back()` that must leave for real. */
  armed: () => boolean;
}

/**
 * Lets the browser's Back close an overlay, panel or editor instead of
 * leaving the page (R5). While `active`, the layer holds a history entry of
 * its own and Back calls `onBack`. Closed any other way, the entry is taken
 * back off, so no stray steps are left for Back to walk through:
 * - not when a navigation in the same commit (leaving through the rail)
 *   has pushed its own entry by then, which must not be undone;
 * - and once the clean-up Back has landed, the address bar shows the URL
 *   the page wrote for the closed state, not the older one of the entry
 *   below;
 * - not when the layer only lost the focus of its Pro tab: going back would bring the tab
 *   back to the front. The entry stays, as one of the page's own.
 * The entry copies the current state, Next's router state included.
 *
 * A hidden Pro tab keeps its layers but does not handle Back. Returning through
 * history reuses their entries, including any underneath the top one.
 */
export function useCloseOnBack({ onBack, onForward, active: open = true, shouldHold, keeps = false }: UseCloseOnBackOptions): CloseOnBack {
  const inFront = useOwnsKeyboard();
  const active = open && inFront;
  const inFrontRef = useRef(inFront);
  inFrontRef.current = inFront;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const shouldHoldRef = useRef(shouldHold);
  shouldHoldRef.current = shouldHold;
  const rearmRef = useRef<() => void>(() => {});
  const armedRef = useRef(false);
  // kitomail (r8h): on the phone the layer is a step of lib/kito-steps.ts.
  const phone = useKitoPhone();
  const step = useKitoStep({ levels: active && phone ? 1 : 0, onBack, hold: shouldHold, loud: true, keeps });
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  const hiddenEntry = useRef<string | null>(null);
  const forwardEntry = useRef<string | null>(null);
  const onForwardRef = useRef(onForward);
  onForwardRef.current = onForward;

  useEffect(() => {
    const id = forwardEntry.current;
    if (active || !id) return;
    liveLayers.set(id, undefined);
    const reopen = () => {
      if (currentEntry() === id) onForwardRef.current?.();
    };
    window.addEventListener("popstate", reopen);
    return () => {
      window.removeEventListener("popstate", reopen);
      liveLayers.delete(id);
    };
  }, [active]);

  useEffect(() => {
    if (!active || phone || typeof window === "undefined") return;
    let cancelled = false;
    let entryId: string | null = null;

    const onPop = (event: PopStateEvent) => {
      // Forward into our own entry is not a Back.
      const state = event.state as Record<string, unknown> | null;
      if (!entryId || covers(state?.[STATE_KEY], entryId) || covers(state?.[FORWARD_KEY], entryId)) return;
      liveLayers.delete(entryId);
      if (onForwardRef.current) forwardEntry.current = entryId;
      entryId = null;
      armedRef.current = false;
      window.removeEventListener("popstate", onPop);
      if (shouldHoldRef.current?.()) push();
      onBackRef.current();
    };
    function push() {
      if (cancelled || entryId) return;
      // kitomail (r4m): the entry made on the tap is this layer's.
      const ahead = aheadId;
      aheadId = null;
      // Back brought an open form back into view. Pushing again would erase Forward.
      const { [HIDDEN_KEY]: hidden, ...state } = currentState();
      const resumed = onForwardRef.current && restorableLayer();
      if (ahead && currentEntry() === ahead) {
        entryId = ahead;
      } else if (hiddenEntry.current && covers(hidden ?? currentEntry(), hiddenEntry.current)) {
        entryId = hiddenEntry.current;
        if (hidden === entryId) window.history.replaceState({ ...state, [STATE_KEY]: entryId }, "");
      } else if (resumed) {
        entryId = resumed[STATE_KEY];
      } else {
        entryId = generateUUID();
        const parent = currentEntry();
        liveLayers.set(entryId, typeof parent === "string" ? parent : undefined);
        window.history.pushState({
          ...state, [STATE_KEY]: entryId, [ABOVE_KEY]: undefined, [BELOW_KEY]: undefined,
          [REOPEN_KEY]: !!onForwardRef.current,
        }, "");
      }
      if (hiddenEntry.current && hiddenEntry.current !== entryId) liveLayers.delete(hiddenEntry.current);
      forwardEntry.current = null;
      hiddenEntry.current = null;
      if (!liveLayers.has(entryId)) liveLayers.set(entryId, undefined);
      armedRef.current = true;
      window.addEventListener("popstate", onPop);
    }
    rearmRef.current = push;

    // Deferred, so Strict Mode's setup/cleanup/setup replay can cancel the
    // first setup without scheduling a browser Back traversal.
    const timer = window.setTimeout(async () => {
      if (pendingHistoryBack) await pendingHistoryBack;
      push();
    }, 0);

    return () => {
      cancelled = true;
      rearmRef.current = () => {};
      armedRef.current = false;
      window.clearTimeout(timer);
      window.removeEventListener("popstate", onPop);
      const ours = entryId;
      if (!ours) return;
      if (!inFrontRef.current) hiddenEntry.current = ours;
      else liveLayers.delete(ours);
      if (currentEntry() !== ours) return;
      if (!inFrontRef.current) {
        // Keep the form's step even if Mail has to load before it writes its own.
        const { [STATE_KEY]: _mark, ...rest } = currentState();
        window.history.replaceState({ ...rest, [HIDDEN_KEY]: ours }, "");
        return;
      }
      if (currentState()[ABOVE_KEY]) {
        keepPage(currentState());
        return;
      }
      closingEntry = ours;
      // After this commit's effects: by then a navigation in the same commit
      // has pushed its entry, and the page has written the URL for the
      // closed state.
      queueMicrotask(() => {
        if (closingEntry === ours) closingEntry = null;
        if (!isOwnEntry(ours)) return;
        // Tidying up, not a navigation, so Next.js must not hear of it. To
        // its router this Back is a route change when the page has written
        // the URL by hand: under the Pro shell, whose one route is /pro, it
        // sent the whole shell through its takeover whenever a dialog closed.
        quietBack();
      });
    };
  }, [active, phone]);

  // Losing focus only detaches the listener. Closing or unmounting a
  // hidden layer also releases its history step.
  useEffect(() => {
    if (!open) return;
    return () => {
      if (hiddenEntry.current) liveLayers.delete(hiddenEntry.current);
    };
  }, [open]);

  // The same object every render, so callers can list it as a dependency.
  const [api] = useState<CloseOnBack>(() => ({
    rearm: () => { if (phoneRef.current) step.rearm(); else rearmRef.current(); },
    armed: () => (phoneRef.current ? step.armed() : armedRef.current),
  }));
  return api;
}
