import { isKitoPhone } from "@/hooks/use-kito-phone";

/**
 * kitomail (r7w, 24.12.2026, phone, Mizu): in an open mail the line above a message comes to
 * rest exactly under the line of the glass head, not a few pixels beside it.
 *
 * A scroll that stops close to it goes the rest of the way and swings into place like on a
 * soft spring; further away nothing moves. Where the page ends just before the line would
 * arrive, it gets the few pixels that are missing (`lineSnapRoom`), so the end of the page
 * and the line in its place are one. The reader (email-viewer.tsx) listens and moves.
 *
 * The line itself goes under the glass, up to a pixel deep (Safari scrolls in whole pixels):
 * what shows then is one line, that of the head.
 */

/** How close to its place a line has to stop to be drawn there (px, either way). */
export const KITO_LINE_REACH = 24;
/** On the scrolling element while the line is drawn into place: no scrolling by hand (kito-read-bars.tsx). */
export const KITO_LINE_MOVING = "data-kito-line-moving";
/** Where a message starts in the reader: folded, opened in the run, or the open one. */
const MESSAGE_START = "[data-mv-conversation-card], [data-mv-conversation-expanded], [data-kito-message-start]";

/** Closer than this it is in place: the page's end may lie on a part of a pixel. */
const IN_PLACE = 1;

/**
 * The lower edge of the glass head over the reader's page, from the top of the window: the
 * toolbar and the air below it (kitomail.css, --mz-lesekopf-luft). Null where no such head
 * lies over it (the desktop, another design).
 */
export function readerHeadEdge(scroll: HTMLElement): number | null {
  if (!isKitoPhone() || document.body?.getAttribute("data-theme-skin") !== "mizu") return null;
  const bar = scroll.parentElement?.querySelector<HTMLElement>(':scope > [data-viewer-top-toolbar="column"]');
  const box = bar?.getBoundingClientRect();
  if (!bar || !box || box.height === 0) return null;
  return box.bottom + (parseFloat(getComputedStyle(bar).getPropertyValue("--mz-lesekopf-luft")) || 0);
}

/** The lower edge of the line above a message: its own, or that of what stands before it. */
export function messageLineBottom(start: HTMLElement): number {
  return start.getBoundingClientRect().top + (parseFloat(getComputedStyle(start).borderTopWidth) || 0);
}

/** The scroll positions at which the messages' lines lie at the head's line, top to bottom. */
export function messageLinePositions(scroll: HTMLElement): number[] {
  const edge = readerHeadEdge(scroll);
  if (edge === null) return [];
  return [...scroll.querySelectorAll<HTMLElement>(MESSAGE_START)]
    .filter((start) => start.getClientRects().length > 0)
    .map((start) => lineSnapPosition(scroll.scrollTop, messageLineBottom(start), edge));
}

/** The scroll position that brings a line whose lower edge is at `bottom` under the head's lower edge `edge`. */
export function lineSnapPosition(scrollTop: number, bottom: number, edge: number): number {
  return Math.ceil(scrollTop + bottom - edge - 0.01);
}

/**
 * Where a scroll that came to rest at `scrollTop` goes on to: the nearest of `positions`
 * within reach, else null. `from` keeps lines out that lie before it (the subject's way).
 */
export function lineSnapTarget(scrollTop: number, positions: readonly number[], max: number, from = 0): number | null {
  let best: number | null = null;
  for (const position of positions) {
    if (position < from || position <= 0 || position > max + IN_PLACE) continue;
    if (Math.abs(position - scrollTop) > KITO_LINE_REACH) continue;
    if (best === null || Math.abs(position - scrollTop) < Math.abs(best - scrollTop)) best = position;
  }
  return best === null || Math.abs(best - scrollTop) < IN_PLACE ? null : best;
}

/**
 * How much the page is short of bringing its next line into place, when it ends within reach
 * of it; else 0. `end` is how far it scrolls without this room. A page that does not scroll
 * stays still.
 */
export function lineSnapRoom(positions: readonly number[], end: number): number {
  if (!(end > 0)) return 0;
  let room = 0;
  for (const position of positions) {
    const missing = position - end;
    if (missing > 0 && missing <= KITO_LINE_REACH && (room === 0 || missing < room)) room = missing;
  }
  return room;
}

/** How long the swing into place takes (ms). */
export const KITO_LINE_SWING_MS = 660;
/** The spring: how fast it dies down and swings (1/s), and the least it swings past its place (px). */
const DIES = 6.5;
const SWINGS = 11.26;
const LEAST = 2.5;

/** The spring `t` seconds after it started `off` away from its place with the push `push`. */
const spring = (off: number, push: number, t: number) =>
  Math.exp(-DIES * t) * (off * Math.cos(SWINGS * t) + push * Math.sin(SWINGS * t));

/** How far past its place the spring swings (px), for a start `off` > 0 away from it. */
function swingPast(off: number, push: number): number {
  let t = Math.atan2(SWINGS * push - DIES * off, DIES * push + SWINGS * off) / SWINGS;
  if (t <= 0.001) t += Math.PI / SWINGS;
  return -spring(off, push, t);
}

/**
 * How far off its place the content stands `ms` after the start, having started `off` away
 * from it: it runs into place, a little past it and back. A short way gets a push, so that
 * it swings visibly too.
 */
export function lineSnapSwing(off: number, ms: number): number {
  if (ms >= KITO_LINE_SWING_MS || off === 0) return 0;
  const way = Math.abs(off);
  // At rest at the start; more push the shorter the way.
  let push = (DIES / SWINGS) * way;
  if (swingPast(way, push) < LEAST) {
    let more = push;
    let most = -LEAST * 6;
    for (let i = 0; i < 24; i++) {
      push = (more + most) / 2;
      if (swingPast(way, push) < LEAST) more = push;
      else most = push;
    }
  }
  return Math.sign(off) * spring(way, push, Math.max(0, ms) / 1000);
}

/** The swing as keyframes for an animation with even (linear) timing. */
export function lineSnapFrames(off: number): Keyframe[] {
  const steps = Math.round(KITO_LINE_SWING_MS / 1000 * 60);
  return Array.from({ length: steps + 1 }, (_, i) => ({
    transform: `translateY(${lineSnapSwing(off, (KITO_LINE_SWING_MS * i) / steps).toFixed(2)}px)`,
  }));
}
