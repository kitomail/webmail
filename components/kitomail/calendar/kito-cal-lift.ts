import { prefersReducedMotion } from "@/components/kitomail/calendar/kito-cal-bridge";
import { parseDay } from "@/components/kitomail/calendar/kito-cal-months";
import type { KitoPoint } from "@/components/kitomail/calendar/use-kito-cal-press";

/**
 * kitomail (r8i, 27.12.2026): an event under the finger after a long press. A copy of it follows
 * the finger; the event itself stays where it is, pale, until the finger is lifted. The copy is
 * moved by hand and nothing is drawn by React meanwhile, so it keeps up with the finger. The looks
 * are in kitomail.css (data-kito-kal-hebt, -gehoben, -griff, -ziel, -blass).
 */
export interface KitoCalDrag {
  move: (point: KitoPoint) => void;
  drop: () => void;
  /** The system took the finger away, or the view closed. */
  cancel: () => void;
}

/** A move goes in steps of this many minutes. */
export const KITO_MOVE_STEP = 15;
/** Up or down by less than this it keeps its time (px). */
const STILL = 8;
/** This near the top or bottom of what is free the view scrolls (px), at most this far a frame. */
const EDGE = 64;
const FASTEST = 11;
/** The bars at the bottom cover this much (px). */
const FOOT = 104;
/** The view only scrolls or turns when the finger went there, not when it lifted something there (px). */
const WENT = 12;
/** How long the finger rests at the side before the page turns (ms), and before the next one does. */
const TURN_MS = 650;
const AGAIN_MS = 950;
const SETTLE_MS = 180;

let lifted = false;
/** Whether an event is under the finger: no page turns with it then (use-kito-cal-pager.ts). */
export function isKitoCalLifted(): boolean {
  return lifted;
}

/** The days from `from` to `to` (yyyy-MM-dd). */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to).getTime() - parseDay(from).getTime()) / 86_400_000);
}

/**
 * The time (minutes from midnight) an event starts at that was at `start` and went `dy` px: on the
 * quarter hours, inside the hours shown. Hardly moved, it keeps its own, which may be 9:10.
 */
export function minutesAfterDrag(start: number, dy: number, hourHeight: number, first: number, last: number): number {
  if (Math.abs(dy) < STILL) return start;
  const minutes = Math.round((start + (dy / hourHeight) * 60) / KITO_MOVE_STEP) * KITO_MOVE_STEP;
  return Math.max(first, Math.min(last - KITO_MOVE_STEP, minutes));
}

/** How far the view scrolls in one frame with the finger at `y`: the nearer the edge, the faster. */
export function scrollStep(y: number, top: number, bottom: number): number {
  const over = y < top + EDGE ? y - (top + EDGE) : y > bottom - EDGE ? y - (bottom - EDGE) : 0;
  return Math.round(Math.max(-1, Math.min(1, over / EDGE)) * FASTEST);
}

/** What both kinds have in common: the frames, scrolling at the edges, turning pages at the sides, the end. */
function follow({ view, scrolls, sides, turn, place, end }: {
  view: HTMLElement;
  /** Whether it scrolls; the head covers as much of it as its padding at the top. */
  scrolls: boolean;
  /** Left and right of these the page turns (px on the screen). */
  sides?: () => { left: number; right: number };
  turn?: (step: -1 | 1) => void;
  place: (point: KitoPoint) => void;
  end: (dropped: boolean) => void;
}, start: KitoPoint): KitoCalDrag {
  lifted = true;
  let point = start;
  let frame = 0;
  let side: { step: -1 | 1; at: number } | null = null;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (scrolls) {
      const { top, bottom } = view.getBoundingClientRect();
      const head = parseFloat(getComputedStyle(view).paddingTop) || 0;
      const step = scrollStep(point.y, top + head, Math.min(bottom, window.innerHeight) - FOOT);
      if (step * (point.y - start.y) > 0 && Math.abs(point.y - start.y) > WENT) view.scrollTop += step;
    }
    if (sides && turn) {
      const { left, right } = sides();
      const went = point.x - start.x;
      const over = point.x < left && went < -WENT ? -1 : point.x > right && went > WENT ? 1 : 0;
      if (!over) side = null;
      else if (side?.step !== over) side = { step: over, at: now + TURN_MS };
      else if (now >= side.at) {
        side.at = now + AGAIN_MS;
        turn(getComputedStyle(view).direction === "rtl" ? (-over as -1 | 1) : over);
      }
    }
    place(point);
  };
  place(point);
  frame = requestAnimationFrame(tick);
  const stop = (dropped: boolean) => {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    lifted = false;
    end(dropped);
  };
  return {
    move: (next) => { point = next; },
    drop: () => stop(true),
    cancel: () => stop(false),
  };
}

/** Android's short tick that the event is up; the iPhone has none for a page. */
function tick() {
  navigator.vibrate?.(10);
}

/** Every drawing of the event `id` in `view` gets pale, or its colour back. */
function setPale(view: ParentNode, id: string, pale: boolean) {
  const mark = CSS.escape(id);
  for (const el of view.querySelectorAll(`[data-kito-kal-termin="${mark}"],[data-termin="${mark}"]`)) {
    if (!el.closest("[data-kito-kal-hebt]")) el.toggleAttribute("data-kito-kal-blass", pale);
  }
}

/** Once saved, the event is drawn at its new place in the next frames: until then the copy stays there. */
function gone(saved: Promise<unknown> | void, clear: () => void) {
  const later = () => setTimeout(clear, 50);
  if (!saved) return void setTimeout(clear, prefersReducedMotion() ? 0 : SETTLE_MS);
  void saved.then(later, later);
}

/** Lifts `block`, an event in the hours of the week or the day. */
export function liftInHours({ view, layer, frame, block, id, day, days, startMinutes, first, last, hourHeight, time, range, turn, onDrop }: {
  view: HTMLElement;
  /** Lies over the hours and their column of times; empty but for the copy. */
  layer: HTMLElement;
  /** What the days fill. */
  frame: HTMLElement;
  block: HTMLElement;
  id: string;
  /** The day (yyyy-MM-dd) it was taken in. */
  day: string;
  /** The days on screen now: another page may have come. */
  days: () => string[];
  /** The time its upper edge stands for, and the hours shown (minutes from midnight). */
  startMinutes: number;
  first: number;
  last: number;
  hourHeight: number;
  /** "11:15" beside the hours, and "11:15 – 12:15" in the event, moved by so many minutes. */
  time: (minutes: number) => string;
  range: (days: number, minutes: number) => string;
  turn: (step: -1 | 1) => void;
  onDrop: (days: number, minutes: number) => Promise<void>;
}, start: KitoPoint): KitoCalDrag {
  const holder = document.createElement("div");
  holder.setAttribute("data-kito-kal-gehoben", "");
  const copy = block.cloneNode(true) as HTMLElement;
  copy.removeAttribute("data-kito-kal-blass");
  copy.removeAttribute("aria-label");
  holder.append(copy);
  const clock = document.createElement("b");
  clock.setAttribute("data-kito-kal-ziehzeit", "");
  const line = copy.querySelector("small");
  const top0 = ((startMinutes - first) / 60) * hourHeight;
  const height = block.offsetHeight;
  // Where in the event the finger is, and from where it is counted: scrolling counts as moving.
  const y0 = start.y - frame.getBoundingClientRect().top;
  const from = days().indexOf(day);
  let to = { index: from, day, minutes: startMinutes };
  let shown = "";

  const put = (index: number, top: number) => {
    holder.style.setProperty("--i", String(index));
    holder.style.setProperty("--n", String(days().length));
    holder.style.transform = `translateY(${top}px)`;
  };
  holder.style.height = `${height}px`;
  put(from, top0 + 1);
  layer.append(holder, clock);
  setPale(view, id, true);
  tick();

  const place = (point: KitoPoint) => {
    const box = frame.getBoundingClientRect();
    const list = days();
    const across = Math.max(0, Math.min(list.length - 1, Math.floor(((point.x - box.left) / Math.max(1, box.width)) * list.length)));
    const index = getComputedStyle(frame).direction === "rtl" ? list.length - 1 - across : across;
    const dy = point.y - box.top - y0;
    const minutes = minutesAfterDrag(startMinutes, dy, hourHeight, first, last);
    const lowest = ((last - KITO_MOVE_STEP - first) / 60) * hourHeight;
    put(index, Math.max(0, Math.min(lowest, top0 + dy)) + 1);
    // Drawn anew after a page has turned: pale again.
    setPale(view, id, true);
    to = { index, day: list[index], minutes };
    const key = `${to.day} ${minutes}`;
    if (key === shown) return;
    shown = key;
    clock.textContent = time(minutes);
    clock.style.top = `${((minutes - first) / 60) * hourHeight}px`;
    if (line) line.textContent = range(daysBetween(day, to.day), minutes - startMinutes);
  };
  const clear = () => {
    holder.remove();
    setPale(view, id, false);
  };
  return follow({
    view,
    scrolls: true,
    sides: () => {
      const { left, right } = frame.getBoundingClientRect();
      return { left: left + 6, right: right - 12 };
    },
    turn,
    place,
    end: (dropped) => {
      clock.remove();
      holder.setAttribute("data-ruht", "");
      const moved = dropped ? { days: daysBetween(day, to.day), minutes: to.minutes - startMinutes } : { days: 0, minutes: 0 };
      if (moved.days === 0 && moved.minutes === 0) {
        // Back to its place, if that is on screen.
        const back = days().indexOf(day);
        if (back < 0) return clear();
        put(back, top0 + 1);
        return gone(undefined, clear);
      }
      put(to.index, ((to.minutes - first) / 60) * hourHeight + 1);
      gone(onDrop(moved.days, moved.minutes), clear);
    },
  }, start);
}

/** How far over the finger the copy of a line is, clear of the thumb and of the day's number (px). */
const OVER = 30;

/** Lifts `bar`, an event drawn as a line in the month or above the week's hours: it goes to another day. */
export function liftBar({ view, scrolls = false, bar, id, title, day, dayAt, lastsDays, sides, turn, onDrop }: {
  /** Holds the days (data-kito-kal-tag). */
  view: HTMLElement;
  scrolls?: boolean;
  bar: HTMLElement;
  id: string;
  title: string;
  /** The day (yyyy-MM-dd) under the finger when it was taken. */
  day: string;
  dayAt: (point: KitoPoint) => string | undefined;
  /** How many days it covers before and after that one. */
  lastsDays: { before: number; after: number };
  sides?: () => { left: number; right: number };
  turn?: (step: -1 | 1) => void;
  onDrop: (days: number) => Promise<void>;
}, start: KitoPoint): KitoCalDrag {
  const chip = document.createElement("div");
  chip.setAttribute("data-kito-kal-griff", "");
  chip.setAttribute("aria-hidden", "true");
  chip.dir = "auto";
  chip.textContent = title;
  const style = getComputedStyle(bar);
  for (const name of ["--f", "--kal-t"]) chip.style.setProperty(name, style.getPropertyValue(name));
  document.body.append(chip);
  const { width, height } = chip.getBoundingClientRect();
  // Above the hours it only goes sideways: it stays in its line, the days' numbers over it.
  const line = scrolls ? null : bar.getBoundingClientRect().top - 3;
  setPale(view, id, true);
  tick();
  let to = day;

  const mark = (days: number | null) => {
    for (const cell of view.querySelectorAll<HTMLElement>("[data-kito-kal-tag]")) {
      const away = days === null ? null : daysBetween(day, cell.dataset.kitoKalTag!) - days;
      cell.toggleAttribute("data-kito-kal-ziel", away !== null && away >= -lastsDays.before && away <= lastsDays.after);
    }
  };
  const place = (point: KitoPoint) => {
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, point.x - width / 2));
    chip.style.transform = `translate(${left}px,${line ?? point.y - height - OVER}px)`;
    to = dayAt(point) ?? to;
    mark(daysBetween(day, to));
    setPale(view, id, true);
  };
  const clear = () => {
    chip.remove();
    mark(null);
    setPale(view, id, false);
  };
  return follow({
    view,
    scrolls,
    sides,
    turn,
    place,
    end: (dropped) => {
      const days = dropped ? daysBetween(day, to) : 0;
      if (days === 0) return clear();
      gone(onDrop(days), clear);
    },
  }, start);
}
