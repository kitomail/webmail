"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isCustomView } from "@/lib/jmap/types";
import { generateUUID } from "@/lib/uuid";
import { pushPageEntry, restorableLayer, skipClosedLayer } from "@/hooks/use-close-on-back";
import {
  closeKitoMail, kitoMailOnTop, kitoPageState, kitoStepsBusy, kitoStepsSettled, kitoStepsWaiting, pushKitoPage,
} from "@/lib/kito-steps";
import type { ProPaneId } from "@/stores/pro-tab-store";

export interface NavSnapshot {
  mailboxId: string | null;
  emailId: string | null;
  threadId: string | null;
  composerOpen: boolean;
  sidebarOpen: boolean;
  /** Resume the reader when Pro takes over a reloaded message link. */
  fullscreen?: boolean;
  /**
   * The login the snapshot was taken in. Folder, message and conversation
   * ids name other things in any other login, so the page restores them only
   * while that login is the one on screen. Absent in entries written before
   * snapshots named it.
   */
  login?: string | null;
  /**
   * The open message's key in the list: in a list that mixes accounts
   * several rows can share an id.
   */
  emailKey?: string | null;
  /** The Pro tab in front of the focused pane. The shell writes these entries, not the page in the tab. */
  tab?: { id: string; pane: ProPaneId } | null;
}

interface StoredNavState extends NavSnapshot {
  navId: number;
  privateViewKey?: string;
  /**
   * kitomail (r4l): an entry made ahead (see `pushAhead`), before the page has
   * the state it names. The next sync replaces it instead of adding one more.
   */
  ahead?: boolean;
  /** kitomail (r8h): the conversation being read; another of its messages is no step. */
  reading?: string | null;
}

interface UseBrowserNavigationOptions extends NavSnapshot {
  onRestore: (state: NavSnapshot) => void | Promise<void>;
  enabled?: boolean;
  /**
   * Whether this page has the browser's history at all. Off for a page in a Pro tab: the
   * shell around it has it, and Back must not move a page nobody sees.
   */
  owner?: boolean;
  /**
   * Permalink for a snapshot (#733). When supplied, the URL is rewritten
   * along with the history entry so the address bar is always a shareable
   * link to what the user is looking at. Return null to leave the URL alone
   * for that snapshot. Omit the option entirely for state-only history.
   */
  buildUrl?: (state: NavSnapshot) => string | null | undefined;
  /**
   * kitomail (r8h, 27.12.2026, phone): Back goes exactly one step back (lib/kito-steps.ts).
   * The sidebar and the composer are layers with a step of their own, so the snapshots leave
   * them out; a message closed by the arrow or deleted takes its step off instead of adding one.
   */
  phone?: boolean;
  /** kitomail (r8h): the conversation of the open message. */
  reading?: string | null;
}

const STATE_KEY = "__mailNav";
let navIdCounter = 0;

function snapshotsEqual(
  a: NavSnapshot | undefined | null,
  b: NavSnapshot,
): boolean {
  if (!a) return false;
  return (
    a.mailboxId === b.mailboxId &&
    a.emailId === b.emailId &&
    a.threadId === b.threadId &&
    a.composerOpen === b.composerOpen &&
    a.sidebarOpen === b.sidebarOpen &&
    // The same ids in another login are another view.
    (a.login ?? null) === (b.login ?? null) &&
    (a.emailKey ?? null) === (b.emailKey ?? null) &&
    (a.tab?.id ?? null) === (b.tab?.id ?? null) &&
    (a.tab?.pane ?? null) === (b.tab?.pane ?? null)
  );
}

// Keep custom labels out of the browser's persisted history.state too.
function storeSnapshot(snapshot: NavSnapshot, views: Map<string, string>): StoredNavState {
  const stored: StoredNavState = { ...snapshot, navId: ++navIdCounter };
  if (snapshot.mailboxId && isCustomView(snapshot.mailboxId)) {
    // Reuse one key per view even when navigating many messages.
    const key = views.get(snapshot.mailboxId) ?? generateUUID();
    views.set(snapshot.mailboxId, key);
    stored.privateViewKey = key;
    stored.mailboxId = null;
  }
  return stored;
}

function restoreSnapshot(stored: StoredNavState | undefined, views: Map<string, string>) {
  if (!stored?.privateViewKey) return stored;
  for (const [mailboxId, key] of views) {
    if (key === stored.privateViewKey) return { ...stored, mailboxId };
  }
  return undefined;
}

function readStoredState(): StoredNavState | undefined {
  if (typeof window === "undefined") return undefined;
  const raw = window.history.state as Record<string, unknown> | null;
  if (!raw) return undefined;
  return raw[STATE_KEY] as StoredNavState | undefined;
}

// The redirect to Pro replaces the browser entry. Keep only the reader
// step and its identity until the linked message has loaded in the shell.
let reloadedReader: { nav: StoredNavState; layer: NonNullable<ReturnType<typeof restorableLayer>> } | null = null;

export function rememberReaderForRedirect(): void {
  const nav = readStoredState();
  const layer = restorableLayer();
  reloadedReader = nav?.tab && nav.emailId && layer ? { nav, layer } : null;
}

/** The Pro tab the current history entry was written for, if the Pro shell wrote it. */
export function historyEntryTab(): { id: string; pane: ProPaneId } | null {
  const tab = readStoredState()?.tab;
  return tab && typeof tab.id === "string" ? tab : null;
}

/**
 * Syncs in-app navigation state to the browser history stack so the browser
 * back / forward buttons (mouse buttons on desktop, gesture / hardware button
 * on mobile) navigate within the mail UI.
 *
 * - Pushes a new history entry whenever the captured snapshot changes from
 *   user action.
 * - Listens for popstate and calls onRestore so the page can apply the
 *   previous snapshot (mailbox, email, view, sidebar, conversation thread).
 *
 * Without `buildUrl` the URL is left untouched and only history state moves.
 * With it, each entry also carries a permalink, written through
 * history.push/replaceState - shallow routing that Next.js supports natively,
 * so the route tree is not re-rendered on every message the user opens.
 */
export function useBrowserNavigation({
  mailboxId,
  emailId,
  threadId,
  composerOpen,
  sidebarOpen,
  login,
  emailKey,
  tab,
  onRestore,
  enabled = true,
  owner = true,
  buildUrl,
  phone = false,
  reading = null,
}: UseBrowserNavigationOptions) {
  // kitomail (r8h): counts up when a Back of the steps had to land before the next entry.
  const [settled, setSettled] = useState(0);
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  // Counter so overlapping restores don't accidentally clear the flag
  // belonging to a later restore.
  const popDepthRef = useRef(0);
  const isApplyingPopRef = useRef(false);
  const restoreRef = useRef(onRestore);
  const buildUrlRef = useRef(buildUrl);
  const lastNavId = useRef<number | undefined>(undefined);
  const initializedRef = useRef(false);
  const privateViews = useRef(new Map<string, string>());

  // Always keep the latest restore callback in a ref so the popstate
  // listener never sees a stale closure.
  restoreRef.current = onRestore;
  // Same for the URL builder: it closes over the mailbox list, which arrives
  // after the first render, and the effect below must not re-run for it.
  buildUrlRef.current = buildUrl;

  // kitomail (r4l): the latest snapshot, for an entry made ahead.
  const latestRef = useRef<NavSnapshot & { enabled: boolean }>({
    mailboxId, emailId, threadId, composerOpen, sidebarOpen, login, emailKey, enabled,
  });
  latestRef.current = { mailboxId, emailId, threadId, composerOpen, sidebarOpen, login, emailKey, enabled };

  // Install the popstate listener once.
  useEffect(() => {
    if (typeof window === "undefined" || !owner) return;

    const handlePop = (event: PopStateEvent) => {
      reloadedReader = null;
      const raw = event.state as Record<string, unknown> | null;
      let state = restoreSnapshot(raw?.[STATE_KEY] as StoredNavState | undefined, privateViews.current);
      if (!state && phoneRef.current && !kitoMailOnTop()) {
        // kitomail (r8h): the entry below an open message is the list, also one that only the
        // router knows (Mail tapped again in the bar below): the message closes.
        const { enabled: on, ...shown } = latestRef.current;
        if (on && (shown.emailId || shown.threadId)) {
          state = { ...shown, emailId: null, threadId: null, emailKey: null, composerOpen: false, sidebarOpen: false, navId: ++navIdCounter };
        }
      }
      if (!state) return;
      // The layer copied the page's navId. Coming from that page means
      // Forward, coming from a later message means Back.
      if (raw && skipClosedLayer(raw, state.navId === lastNavId.current)) return;
      lastNavId.current = state.navId;

      // Hold the "applying pop" flag for the entire restore - including any
      // async work like fetching email content - so the resulting state
      // updates don't trigger a fresh history push that would undo the
      // user's back / forward navigation.
      popDepthRef.current += 1;
      isApplyingPopRef.current = true;

      const settle = () => {
        popDepthRef.current -= 1;
        if (popDepthRef.current === 0) {
          // One extra macrotask so React has flushed any state updates
          // dispatched at the very end of the restore.
          setTimeout(() => {
            if (popDepthRef.current === 0) {
              isApplyingPopRef.current = false;
            }
          }, 0);
        }
      };

      let result: void | Promise<void>;
      try {
        result = restoreRef.current(state);
      } catch (error) {
        settle();
        throw error;
      }

      if (result && typeof (result as Promise<void>).then === "function") {
        (result as Promise<void>).finally(settle);
      } else {
        settle();
      }
    };

    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, [owner]);

  // Push a new history entry whenever the navigation snapshot changes.
  const tabId = tab?.id;
  const tabPane = tab?.pane;
  useEffect(() => {
    if (!enabled || !owner) return;
    if (typeof window === "undefined") return;
    if (isApplyingPopRef.current) return;
    if (phone) {
      // What changes behind an open composer (a draft saved under a new id) is taken up once it has closed.
      if (composerOpen) return;
      // Neither under way nor, before the page has written its first entry, a closed layer on top of that.
      if (kitoStepsBusy() || ((!initializedRef.current || !readStoredState()) && kitoStepsWaiting())) {
        let current = true;
        void kitoStepsSettled().then(() => { if (current) setSettled((n) => n + 1); });
        return () => { current = false; };
      }
    }
    const shownTab = tabId && tabPane ? { tab: { id: tabId, pane: tabPane } } : {};

    const snapshot: NavSnapshot = {
      mailboxId,
      emailId,
      threadId,
      composerOpen,
      sidebarOpen: phone ? false : sidebarOpen,
      // Only when the page names them: a page that does not keeps its entries as they were.
      ...(login !== undefined ? { login } : {}),
      ...(emailKey !== undefined ? { emailKey } : {}),
      ...shownTab,
    };

    // While the linked message loads, the shell may publish its folder
    // first. A different tab or login cancels the handoff.
    if (reloadedReader && snapshot.tab && (snapshot.emailId ||
      snapshot.tab.id !== reloadedReader.nav.tab?.id || snapshot.login !== reloadedReader.nav.login)) {
      const { nav, layer } = reloadedReader;
      reloadedReader = null;
      if (snapshotsEqual(nav, snapshot)) {
        window.history.replaceState({ ...window.history.state, [STATE_KEY]: nav, ...layer }, "");
        navIdCounter = Math.max(navIdCounter, nav.navId);
        lastNavId.current = nav.navId;
        initializedRef.current = true;
        void restoreRef.current({ ...snapshot, fullscreen: true });
        return;
      }
    }

    const existing = restoreSnapshot(readStoredState(), privateViews.current);
    if (snapshotsEqual(existing, snapshot)) {
      lastNavId.current = existing?.navId;
      // A reload already has its initial entry. The next tab needs its own.
      // kitomail: back in Mail on an entry of its own, what follows is a step on top of it.
      initializedRef.current = true;
      // kitomail (r4l): the entry made ahead now names what is on screen.
      if (existing?.ahead || (phone && (existing?.reading ?? null) !== reading)) {
        const rest: StoredNavState = { ...(readStoredState() as StoredNavState), ...(phone ? { reading } : {}) };
        delete rest.ahead;
        const base = (window.history.state ?? {}) as Record<string, unknown>;
        window.history.replaceState({ ...base, [STATE_KEY]: rest }, "");
      }
      return;
    }

    // kitomail (r8h): loaded again on an open message, which is still on its way: its entry stays
    // as it is until it arrives.
    if (phone && !initializedRef.current && !emailId && !threadId && existing && kitoMailOnTop()
      && (mailboxId === null || existing.mailboxId === mailboxId)) return;

    const stored: StoredNavState = { ...storeSnapshot(snapshot, privateViews.current), ...(phone ? { reading } : {}) };
    lastNavId.current = stored.navId;
    const baseState = (window.history.state ?? {}) as Record<string, unknown>;
    const newState = { ...baseState, [STATE_KEY]: stored };
    // `history.pushState(state, "", undefined)` keeps the current URL, which is
    // exactly the old state-only behaviour when no builder is supplied.
    const newUrl = buildUrlRef.current?.(snapshot) ?? undefined;

    if (!initializedRef.current) {
      initializedRef.current = true;

      if (phone && kitoMailOnTop()) {
        // kitomail (r8h): loaded again on an open message: its entry and the list below are there.
        window.history.replaceState(newState, "", newUrl);
      } else if (emailId || threadId) {
        // The app is initializing directly on an email/thread view (e.g. the
        // user navigated here from /settings or an external link).  Seed a
        // "list" history entry first so that the toolbar back button returns
        // to the list instead of leaving the app entirely.
        const listSnapshot: NavSnapshot = {
          mailboxId,
          emailId: null,
          threadId: null,
          composerOpen: false,
          sidebarOpen: phone ? false : sidebarOpen,
          ...(login !== undefined ? { login } : {}),
          ...(emailKey !== undefined ? { emailKey: null } : {}),
          ...shownTab,
        };
        const listStored = storeSnapshot(listSnapshot, privateViews.current);
        const baseState = (window.history.state ?? {}) as Record<
          string,
          unknown
        >;
        window.history.replaceState(
          { ...baseState, [STATE_KEY]: listStored },
          "",
          buildUrlRef.current?.(listSnapshot) ?? undefined,
        );
        // Now push the actual email state on top of the synthetic list entry.
        if (phone) pushKitoPage(newState, newUrl, { mail: true });
        else pushPageEntry(newState, newUrl);
      } else {
        // Replace the current entry on the very first run so we don't
        // create an extra step the user has to back through to leave the app.
        window.history.replaceState(newState, "", newUrl);
      }
    } else if (phone && existing?.ahead && !emailId && !threadId) {
      // The message made ahead for never opened: no step for it.
      closeKitoMail(newState, newUrl);
    } else if (existing?.ahead) {
      // kitomail (r4l): an entry made ahead takes the state it was made for
      // (or what came instead, e.g. a message that could not be opened) - one
      // step back, as before.
      window.history.replaceState(newState, "", newUrl);
    } else if (phone) {
      const open = !!(emailId || threadId);
      const was = existing && (existing.emailId || existing.threadId) ? existing : null;
      const sameFolder = !!existing && existing.mailboxId === mailboxId && (existing.login ?? null) === (login ?? null);
      if (!existing) {
        // The page came up under a layer (a composer opened by a link): this entry is the page's.
        window.history.replaceState(newState, "", newUrl);
      } else if (!open && was && sameFolder && kitoMailOnTop()) {
        closeKitoMail(newState, newUrl);
      } else if (open && was && sameFolder
        && ((was.threadId !== null && was.threadId === threadId) || (!!was.reading && was.reading === reading))) {
        // The same conversation on another of its messages.
        window.history.replaceState(newState, "", newUrl);
      } else {
        if (!open && was) closeKitoMail(baseState);
        pushKitoPage({ ...kitoPageState(), [STATE_KEY]: stored }, newUrl, { mail: open });
      }
    } else {
      pushPageEntry(newState, newUrl);
    }
  }, [enabled, owner, mailboxId, emailId, threadId, composerOpen, sidebarOpen, login, emailKey, tabId, tabPane, phone, reading, settled]);

  /**
   * kitomail (r4l): makes the history entry for a view the page is about to
   * show, right away. iOS takes the picture it shows in the back swipe when an
   * entry is made: made after the next render it pictured the reader's loading
   * placeholder as "the list". The next sync replaces this entry.
   */
  const pushAhead = useCallback((next: Partial<NavSnapshot>) => {
    if (typeof window === "undefined") return;
    const latest = latestRef.current;
    if (!latest.enabled || !initializedRef.current || isApplyingPopRef.current) return;
    const { enabled: _enabled, ...current } = latest;
    void _enabled;
    const snapshot: NavSnapshot = { ...current, ...(phoneRef.current ? { sidebarOpen: false } : {}), ...next };
    const existing = restoreSnapshot(readStoredState(), privateViews.current);
    if (snapshotsEqual(existing, snapshot)) return;
    const stored: StoredNavState = { ...storeSnapshot(snapshot, privateViews.current), ahead: true };
    const baseState = (window.history.state ?? {}) as Record<string, unknown>;
    const newUrl = buildUrlRef.current?.(snapshot) ?? undefined;
    // An earlier entry made ahead that never came true (Back before the
    // message arrived) is replaced, so it cannot be gone back to.
    if (existing?.ahead) window.history.replaceState({ ...baseState, [STATE_KEY]: stored }, "", newUrl);
    else if (phoneRef.current) {
      // Behind an open composer the page's entry is not on top; the sync adds the step then.
      if (kitoStepsBusy() || current.composerOpen) return;
      pushKitoPage({ ...kitoPageState(), [STATE_KEY]: stored }, newUrl, { mail: !!(snapshot.emailId || snapshot.threadId) });
    } else pushPageEntry({ ...baseState, [STATE_KEY]: stored }, newUrl);
  }, []);

  return { pushAhead };
}
