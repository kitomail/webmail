/**
 * kitomail (r8h, 27.12.2026, phone): Back - the swipe from the left edge on iOS, the back
 * gesture or button on Android - always goes exactly one step back, to where one was before.
 *
 * What opens over a page (a sheet, a menu, the sidebar, the composer) is a layer and holds one
 * entry of the browser history while it is open. Back takes the entry on top away and closes
 * that layer. Closed another way (X, a pull, a tap beside it), its entry is taken off quietly
 * a moment later, so nothing that was closed comes back. If something else opens in that
 * moment, it takes the closed layer's entry: a menu whose item opened a sheet is no step.
 *
 * The entries of the layers over a page name them in `__kitoLayers`, lowest first, so the page
 * can tell from the entry on top what is still open and what was closed. An open message is
 * named there too (`mail:`): its entry belongs to the page (hooks/use-browser-navigation.ts),
 * but it leaves the history the same way when it is closed by the arrow or deleted.
 *
 * r8i: a search stays below the message or the page opened from its results (`stays`): Back
 * leads to the results. A page's entry then says in `__kitoFloor` how many of the layers it
 * names lie below it; only those above are open over it.
 *
 * So does the step of what its page finds again by its address (a contact): it sleeps while
 * another area is on screen, and Back leads to the contact, not past it.
 *
 * Only the phone's code adds steps; on the desktop the listener below finds nothing to do.
 */

import { generateUUID } from "@/lib/utils";

export const KITO_LAYERS = "__kitoLayers";
/** Names the page entry the layers stand on, so a Back that only closed layers can be told from one that left it. */
export const KITO_BASE = "__kitoBase";
const FLOOR = "__kitoFloor";
const MAIL = "mail:";

/** How long a closed layer's entry waits for the next one to take it, before it is taken off. */
export const KITO_STEP_SETTLE_MS = 350;
/** Entries made on the tap wait longer for their layer (a contact, a preview). */
export const KITO_STEP_AHEAD_MS = 1000;
/** A Back of ours that never lands (nothing below) is given up after this. */
const GIVE_UP_MS = 800;

export interface KitoLayer {
  /** Back took this many of the layer's entries. */
  onPop: (count: number) => void;
  /** The page itself hears of the Back as well (it moves its address or its own state). */
  loud?: boolean;
  /** Its entry went to a new step of the page while it was still open. */
  onLost?: () => void;
  /** It stays open below a new step of the page (a search below a message from its results). */
  stays?: boolean;
}

type State = Record<string, unknown>;

const live = new Map<string, KitoLayer>();
const closedMails = new Set<string>();
/** Layers whose page went for another one and will open them again (sleepKitoLayer). */
const asleep = new Set<string>();
const watchers = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let quiet: { finish: () => void } | null = null;
let settling: Promise<void> | null = null;
let seen: string[] = [];
let lastBase: unknown;
let lastSwipe = -Infinity;

const stateNow = (): State => (window.history.state as State | null) ?? {};
const layersOf = (state: State | null | undefined): string[] => {
  const ids = state?.[KITO_LAYERS];
  return Array.isArray(ids) ? (ids as string[]) : [];
};
/** How many of the layers named lie below the page. */
const floorOf = (state: State | null | undefined): number => Number(state?.[FLOOR]) || 0;
/** The layers open over the page itself. */
const ownLayers = (state: State): string[] => layersOf(state).slice(floorOf(state));
const isMail = (id: string) => id.startsWith(MAIL);
const isClosed = (id: string) => !live.has(id) && !asleep.has(id) && (!isMail(id) || closedMails.has(id));

function countFromTop(ids: string[], test: (id: string) => boolean): number {
  let n = 0;
  while (n < ids.length && test(ids[ids.length - 1 - n])) n += 1;
  return n;
}
const closedOnTop = () => countFromTop(ownLayers(stateNow()), isClosed);
const note = () => { seen = layersOf(stateNow()); };
const tell = () => { for (const watcher of [...watchers]) watcher(); };

function stopTimer(): void {
  if (timer) clearTimeout(timer);
  timer = null;
}
function schedule(ms = KITO_STEP_SETTLE_MS): void {
  stopTimer();
  timer = setTimeout(() => { timer = null; void settle(); }, ms);
}

/** A copy of the state on top without the layers: what a new step of the page starts from. */
export function kitoPageState(): State {
  const state = { ...stateNow() };
  delete state[KITO_LAYERS];
  delete state[KITO_BASE];
  delete state[FLOOR];
  return state;
}

/** Whether a Back of ours is under way: nothing may be added until it has landed (kitoStepsSettled). */
export const kitoStepsBusy = () => quiet !== null;

/** Whether a closed layer's entry is still on top, waiting to be taken over or off. */
export const kitoStepsWaiting = () => typeof window !== "undefined" && (settling !== null || closedOnTop() > 0);

/** Runs `fn` after each layer that closed. Returns the way out. */
export function onKitoSteps(fn: () => void): () => void {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}

/** The name of the entry on top, null for a page without layers. */
export const kitoTopStep = (): string | null => layersOf(stateNow()).at(-1) ?? null;

/** Whether a layer above the entry `id` is open (`id` null: any). */
export function kitoLayersOpenAbove(id: string | null): boolean {
  const ids = layersOf(stateNow());
  return ids.slice(id === null ? 0 : ids.indexOf(id) + 1).some((other) => live.has(other));
}

/**
 * Whether the last Back came with the browser's own animation, as the swipe on iOS does: the
 * layer then goes at once, sliding it away after that would show it once more.
 */
export function kitoClosedBySwipe(): boolean {
  return typeof performance !== "undefined" && performance.now() - lastSwipe < 120;
}

/**
 * Takes the top `count` entries off without the page or Next.js hearing of it. The address
 * stays the one the page has written for what is on screen now.
 */
function quietGo(count: number): Promise<void> {
  const history = window.history;
  const url = window.location.href;
  const push = history.pushState;
  const replace = history.replaceState;
  const waiting: (() => void)[] = [];
  return new Promise<void>((resolve) => {
    const finish = () => {
      clearTimeout(giveUp);
      if (history.pushState === holdPush) history.pushState = push;
      if (history.replaceState === holdReplace) history.replaceState = replace;
      quiet = null;
      const state = stateNow();
      if (window.location.href !== url) replace.call(history, state, "", url);
      for (const run of waiting) run();
      note();
      resolve();
    };
    // What the page or Next.js writes meanwhile would land on an entry that is about to go.
    const holdPush: History["pushState"] = (state, title, to) => { waiting.push(() => push.call(history, state, title, to)); };
    const holdReplace: History["replaceState"] = (state, title, to) => {
      waiting.push(() => {
        const next = state && typeof state === "object" ? { ...(state as State) } : state;
        if (next && typeof next === "object") {
          const here = stateNow();
          for (const key of [KITO_LAYERS, KITO_BASE, FLOOR]) {
            if (here[key] === undefined) delete (next as State)[key];
            else (next as State)[key] = here[key];
          }
        }
        replace.call(history, next, title, to);
      });
    };
    history.pushState = holdPush;
    history.replaceState = holdReplace;
    const giveUp = setTimeout(() => {
      // Nothing to go back to: the entry stays, but names no closed layer any more.
      const state = stateNow();
      const ids = layersOf(state);
      const keep = ids.slice(0, ids.length - closedOnTop());
      replace.call(history, { ...state, [KITO_LAYERS]: keep }, "");
      finish();
    }, GIVE_UP_MS);
    quiet = { finish };
    history.go(-count);
  });
}

/** Takes the entries of closed layers off now. */
function settle(): Promise<void> {
  stopTimer();
  if (settling) return settling;
  if (closedOnTop() === 0) return Promise.resolve();
  settling = (async () => {
    for (let n = closedOnTop(); n > 0; n = closedOnTop()) await quietGo(n);
  })().finally(() => { settling = null; tell(); });
  return settling;
}

/** Resolves once no closed layer's entry is left on top: a navigation started then adds a clean step. */
export function kitoStepsSettled(): Promise<void> {
  return typeof window === "undefined" ? Promise.resolve() : settle();
}

function onPopState(event: PopStateEvent): void {
  if (quiet) {
    event.stopImmediatePropagation();
    quiet.finish();
    return;
  }
  const before = seen;
  const baseBefore = lastBase;
  const waited = timer !== null;
  note();
  lastBase = (event.state as State | null)?.[KITO_BASE];
  const gone = before.filter((id) => !seen.includes(id));
  const open = gone.filter((id) => !isClosed(id));
  const closedHere = closedOnTop();
  if (open.length === 0) {
    // On the entry of something closed long ago (a menu that led to another page), or the
    // entry that went was only still waiting to be taken off: nothing on screen would have
    // changed, so this Back goes on to the step that counts.
    const further = closedHere + (waited && gone.length > 0 ? 1 : 0);
    if (further > 0) {
      event.stopImmediatePropagation();
      stopTimer();
      window.history.go(-further);
    }
    return;
  }
  if ((event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition !== false) lastSwipe = performance.now();
  let loud = open.some((id) => isMail(id) || asleep.delete(id));
  const counts = new Map<KitoLayer, number>();
  for (const id of [...open].reverse()) {
    const layer = live.get(id);
    if (!layer) continue;
    live.delete(id);
    counts.set(layer, (counts.get(layer) ?? 0) + 1);
    if (layer.loud) loud = true;
  }
  // Only layers of the page on screen closed: its own state is still the same.
  if (!loud && lastBase !== undefined && lastBase === baseBefore) event.stopImmediatePropagation();
  for (const [layer, count] of counts) layer.onPop(count);
  if (closedOnTop() > 0) schedule();
  tell();
}

/**
 * First in line for `popstate`: browsers call the listeners of the window in the order they
 * were added. The page's first script holds the place (lib/boot-skeleton/kito-body-skin.ts, r8i:
 * this file could load after the router had taken it) and hands every one on to here.
 */
function listen(): void {
  if (typeof window === "undefined") return;
  const page = window as Window & { __kitoPop?: (event: PopStateEvent) => void; __kitoPopFirst?: number };
  page.__kitoPop = onPopState;
  if (!page.__kitoPopFirst) window.addEventListener("popstate", onPopState, { capture: true });
  note();
  lastBase = stateNow()[KITO_BASE];
  // Loaded again with a layer open: that layer is gone, its entry goes too.
  if (closedOnTop() > 0) schedule(KITO_STEP_AHEAD_MS);
}
listen();

/** Makes sure the page entry has a name before a layer is put on it. */
function nameBase(): void {
  const state = stateNow();
  if (state[KITO_BASE] === undefined) window.history.replaceState({ ...state, [KITO_BASE]: generateUUID() }, "");
  lastBase = stateNow()[KITO_BASE];
}

/** r8i: the name of the page's entry, for a page that keeps what it showed there by it. */
export function kitoPageName(): string {
  nameBase();
  return String(stateNow()[KITO_BASE]);
}

/**
 * Gives a layer that opened its entry and returns the entry's name. A closed layer's entry
 * still on top is taken over; `sub` (a sub-page, ← goes back to the sheet it came from) keeps
 * that entry below its own for the sheet to come back to. Not while kitoStepsBusy().
 * `found`: its page is back, and its own entry with it (sleepKitoLayer).
 */
export function openKitoLayer(layer: KitoLayer, sub = false, found = false): string {
  const ids = layersOf(stateNow());
  const own = ownLayers(stateNow()).at(-1);
  if (found && own && asleep.delete(own)) {
    live.set(own, layer);
    lastBase = stateNow()[KITO_BASE];
    note();
    return own;
  }
  const closed = closedOnTop();
  if (closed > 0 && !sub) {
    const id = ids[ids.length - closed];
    live.set(id, layer);
    lastBase = stateNow()[KITO_BASE];
    if (closed > 1) schedule();
    else stopTimer();
    return id;
  }
  stopTimer();
  nameBase();
  const id = generateUUID();
  live.set(id, layer);
  window.history.pushState({ ...stateNow(), [KITO_LAYERS]: [...ids, id] }, "");
  note();
  return id;
}

/** The layer closed on screen: its entry goes, or the next layer takes it. */
export function closeKitoLayer(id: string): void {
  if (!live.delete(id)) return;
  if (!quiet && closedOnTop() > 0) schedule();
  queueMicrotask(tell);
}

/** The page of an open layer went for another area; it opens the layer again when Back leads there. */
export function sleepKitoLayer(id: string): void {
  if (live.delete(id)) asleep.add(id);
}

/**
 * Makes the entry for a layer on the tap that opens it, before anything is drawn: iOS takes
 * the picture for its back swipe then. One that no layer took is taken off again.
 */
export function armKitoLayerAhead(): void {
  if (typeof window === "undefined" || quiet || closedOnTop() > 0) return;
  nameBase();
  window.history.pushState({ ...stateNow(), [KITO_LAYERS]: [...layersOf(stateNow()), generateUUID()] }, "");
  note();
  schedule(KITO_STEP_AHEAD_MS);
}

/**
 * A step of the page itself (another folder, a message). It takes the place of the layers on
 * top - the sidebar the folder was picked in is no step - but for a search, which stays below. `mail` names an open message, so
 * closeKitoMail can take its entry off.
 */
export function pushKitoPage(state: State, url?: string | null, options: { mail?: boolean } = {}): void {
  if (quiet) { void kitoStepsSettled().then(() => pushKitoPage(state, url, options)); return; }
  const ids = layersOf(stateNow());
  const over = countFromTop(ownLayers(stateNow()), (id) => isClosed(id) || (live.has(id) && !live.get(id)?.stays));
  for (const id of ids.slice(ids.length - over)) {
    const layer = live.get(id);
    if (!layer) continue;
    live.delete(id);
    layer.onLost?.();
  }
  stopTimer();
  const next: State = { ...state };
  delete next[KITO_LAYERS];
  delete next[FLOOR];
  const base = options.mail ? `${MAIL}${generateUUID()}` : generateUUID();
  next[KITO_BASE] = base;
  const below = ids.slice(0, ids.length - over).filter((id) => live.get(id)?.stays || (options.mail && isMail(id)));
  if (below.length > 0) next[FLOOR] = below.length;
  if (options.mail || below.length > 0) next[KITO_LAYERS] = options.mail ? [...below, base] : below;
  if (over > 0) window.history.replaceState(next, "", url ?? undefined);
  else window.history.pushState(next, "", url ?? undefined);
  lastBase = base;
  note();
}

/** The open message was closed other than by Back: its entries are taken off, or replaced by the next step. */
export function closeKitoMail(state: State, url?: string | null): void {
  const here = stateNow();
  const ids = layersOf(here);
  for (const id of ids) if (isMail(id) && !live.has(id)) closedMails.add(id);
  window.history.replaceState({ ...state, [KITO_LAYERS]: ids, [KITO_BASE]: here[KITO_BASE], [FLOOR]: here[FLOOR] }, "", url ?? undefined);
  note();
  if (closedOnTop() > 0) schedule();
}

/** Whether the entry on top belongs to an open message (so closing it takes a step off). */
export function kitoMailOnTop(): boolean {
  return layersOf(stateNow()).some((id) => isMail(id) && !closedMails.has(id));
}

/** One step of the page back, over the layers that stand on it. */
export function kitoStepBack(): void {
  stopTimer();
  window.history.go(-(countFromTop(ownLayers(stateNow()), (id) => isClosed(id) || live.has(id)) + 1));
}

/** How long Mail may take to open the message that another area asked for. */
const ASKED_MS = 10_000;
let askedAt = -Infinity;
/** r8i: a message is written from another area (a contact's "Send email"): closing it leads back there. */
export function askKitoComposeBack(): void {
  askedAt = performance.now();
}
export function takeKitoComposeBack(): boolean {
  const asked = performance.now() - askedAt < ASKED_MS;
  askedAt = -Infinity;
  return asked;
}

/** The address the app was loaded at: a page opened there came from a link, not from another page. */
const loadedPath = typeof window === "undefined" ? "" : window.location.pathname;
export function kitoOpenedByLink(): boolean {
  const here = window.location.pathname;
  return here.endsWith(loadedPath) || loadedPath.endsWith(here);
}

/** Tests only: forget everything. */
export function resetKitoSteps(): void {
  stopTimer();
  live.clear();
  asleep.clear();
  closedMails.clear();
  watchers.clear();
  quiet = null;
  settling = null;
  note();
}
