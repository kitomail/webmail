"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PreviewNeighbours } from "@/components/files/preview-shell";
import { getFileIconByName, isImageFile, isPdfFile } from "@/components/files/file-icons";
import { FileSize } from "@/components/files/file-item-parts";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { KITO_SETTLE_EASE, KITO_SETTLE_MS, releaseVelocity, rubberBand, settleDuration } from "@/lib/kito-motion";
import { openKitoPdf } from "@/lib/kito-pdf-pages";
import { handOver, releaseHanded, type KitoHanded } from "@/lib/kito-preview-handoff";

/** kitomail (r5m): the gap between files while they slide, like Apple Photos. */
export const KITO_SLIDE_GAP = 20;

/** A swipe to the next file - at least this far, this fast (as on a photo, zoomable-image.tsx). */
const SWIPE_MIN = 60;
const SWIPE_MS = 700;
const SWIPE_FLING = 30;
const SWIPE_FLING_MS = 250;
const TOUCH_SLOP = 6;

/**
 * kitomail (r5o, 17.12.2026): a file sliding in that shows no picture - its icon (47 px,
 * one colour), its name and its size, until its own preview has loaded.
 */
export function KitoFilePlaceholder({ name, size }: { name: string; size?: number }) {
  return (
    <div data-kito-placeholder="" className="flex flex-col items-center justify-center gap-2 text-center px-6 text-white/70">
      {getFileIconByName(name, "lg", false)}
      <p className="text-sm font-medium text-white break-all" dir="auto">{name}</p>
      {size !== undefined && <p className="text-xs"><FileSize bytes={size} /></p>}
    </div>
  );
}

/** The file beside the one shown: a photo as itself, a PDF as its first page, anything else as its placeholder. */
function KitoPeek({ name, neighbours, onReady, onGone }: {
  name: string;
  neighbours: PreviewNeighbours;
  onReady: (name: string, h: KitoHanded) => void;
  onGone: (name: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<KitoHanded | null>(null);
  const peek = neighbours.peek;
  useEffect(() => {
    let alive = true;
    let loaded: KitoHanded | null = null;
    const done = (h: KitoHanded) => {
      if (!alive) { releaseHanded(h); return; }
      loaded = h;
      onReady(name, h);
      setShown(h);
    };
    if (isImageFile(name) && peek?.imageUrl) {
      peek.imageUrl(name).then((url) => done({ url })).catch(() => {});
    } else if (isPdfFile(name) && peek?.pdfBlob) {
      peek.pdfBlob(name)
        .then(openKitoPdf)
        .then(async (pdf) => {
          if (!alive) { pdf.destroy(); return; }
          const el = boxRef.current;
          const first = await pdf.render(1, { w: el?.clientWidth || window.innerWidth, h: el?.clientHeight || window.innerHeight });
          done({ url: first.url, size: first.size, pdf, pages: new Map([[1, first]]) });
        })
        .catch(() => {});
    }
    return () => {
      alive = false;
      onGone(name);
      if (loaded && !loaded.handed) releaseHanded(loaded);
    };
    // One load per file; the callbacks only record what was loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return (
    <div ref={boxRef} className="absolute inset-0 flex items-center justify-center">
      {shown
        ? <img src={shown.url} alt="" draggable={false} className="max-w-full max-h-full object-contain select-none" />
        : <KitoFilePlaceholder name={name} size={peek?.size?.(name)} />}
    </div>
  );
}

/** Whether a sideways drag from `target` belongs to something inside that scrolls sideways itself. */
function scrollsSideways(target: Element | null, root: Element, dx: number): boolean {
  for (let el = target; el && el !== root; el = el.parentElement) {
    if (el.scrollWidth <= el.clientWidth + 1) continue;
    const overflow = getComputedStyle(el).overflowX;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    if (dx < 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1) return true;
    if (dx > 0 && el.scrollLeft > 0) return true;
  }
  return false;
}

export interface KitoSwipe {
  /** On the phone: the stage is wrapped (also without neighbours, for the layout between the bands). */
  phone: boolean;
  /** ‹ › slide too. */
  neighbours?: PreviewNeighbours;
  render: (children: ReactNode) => ReactNode;
}

/**
 * kitomail (r5o, 17.12.2026, "all files"): on the phone every preview - text, Markdown, a
 * mail, audio, video, a file without a preview - goes sideways to the folder's other files like
 * the photos do: the view follows the finger 1:1, the rest carries on at the finger's speed, a
 * rubber band at the first and last file, a gap of 20 px while it slides. The file coming in
 * shows as itself (a photo, a PDF's first page) or as its placeholder.
 */
export function useKitoSwipe(name: string, neighbours?: PreviewNeighbours): KitoSwipe {
  const phone = useKitoPhone();
  const enabled = phone && !!neighbours;
  const previous = neighbours?.previous ?? null;
  const next = neighbours?.next ?? null;
  const [drag, setDrag] = useState(0);
  const [sliding, setSliding] = useState(false);
  const [ms, setMs] = useState(KITO_SETTLE_MS);
  const transition = `transform ${ms}ms ${KITO_SETTLE_EASE}`;
  const shown = useRef(0);
  const frame = useRef(0);
  const samples = useRef<{ t: number; x: number; y: number }[]>([]);
  const pending = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const peeks = useRef(new Map<string, KitoHanded>());

  // Another file in the same preview: it starts where it belongs.
  const [at, setAt] = useState(name);
  if (at !== name) {
    setAt(name);
    setDrag(0);
    setSliding(false);
  }
  useEffect(() => {
    shown.current = 0;
    pending.current = null;
  }, [name]);
  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);

  const stopFrame = () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
  };
  const finish = () => {
    const target = pending.current;
    if (!target) { setSliding(false); return; }
    pending.current = null;
    const peek = peeks.current.get(target);
    if (peek) { peeks.current.delete(target); handOver(target, peek); }
    neighbours?.onGo(target);
  };
  const slideTo = (dir: "next" | "previous") => {
    if (pending.current) return;
    stopFrame();
    const v = releaseVelocity(samples.current).x;
    samples.current = [];
    const target = dir === "next" ? next : previous;
    if (!target) { setMs(KITO_SETTLE_MS); setSliding(true); setDrag(0); shown.current = 0; return; }
    if (prefersReducedMotion()) { pending.current = target; finish(); return; }
    const width = stageRef.current?.clientWidth || window.innerWidth;
    const rtl = document.dir === "rtl";
    const end = ((dir === "next") !== rtl ? -1 : 1) * (width + KITO_SLIDE_GAP);
    const time = settleDuration(end - shown.current, v);
    pending.current = target;
    setMs(time);
    setSliding(true);
    setDrag(end);
    shown.current = end;
    // In case the transition does not report its end.
    window.setTimeout(() => { if (pending.current === target) finish(); }, time + 150);
  };
  const onDrag = (dx: number | null) => {
    if (pending.current) return;
    if (dx === null) {
      stopFrame();
      samples.current = [];
      setMs(KITO_SETTLE_MS);
      setSliding(true);
      setDrag(0);
      shown.current = 0;
      return;
    }
    const rtl = document.dir === "rtl";
    const has = (dx < 0) !== rtl ? next : previous;
    const width = stageRef.current?.clientWidth || window.innerWidth;
    const pos = has ? dx : Math.sign(dx) * rubberBand(Math.abs(dx), width);
    const now = performance.now();
    samples.current.push({ t: now, x: dx, y: 0 });
    while (samples.current.length > 2 && now - samples.current[0].t > 150) samples.current.shift();
    shown.current = pos;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      setSliding(false);
      setDrag(shown.current);
    });
  };
  const api = useRef({ slideTo, onDrag });
  api.current = { slideTo, onDrag };

  // Touch, not pointer events: up and down stays the browser's own scrolling, and only a drag
  // that starts sideways is taken over (preventDefault).
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !enabled) return;
    let start: { x: number; y: number; target: Element | null; at: number } | null = null;
    let axis: "x" | "y" | null = null;
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        if (axis === "x") api.current.onDrag(null);
        start = null;
        return;
      }
      const target = e.target as Element | null;
      // Controls keep their own touches (a video's scrubber, buttons, links, fields), and a
      // picture that handles its own swipe (zoomable-image.tsx, touch-none).
      if (target?.closest?.("video,audio,input,textarea,select,button,a,iframe,[data-viewer-controls],.touch-none")) { start = null; return; }
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, target, at: Date.now() };
      axis = null;
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (!axis) {
        if (Math.hypot(dx, dy) < TOUCH_SLOP) return;
        axis = Math.abs(dx) > Math.abs(dy) && !scrollsSideways(start.target, el, dx) ? "x" : "y";
      }
      if (axis !== "x") return;
      e.preventDefault();
      api.current.onDrag(dx);
    };
    const onEnd = (e: TouchEvent) => {
      const s = start;
      start = null;
      if (!s || axis !== "x") return;
      axis = null;
      const t = e.changedTouches[0];
      const dx = (t?.clientX ?? s.x) - s.x;
      const dy = (t?.clientY ?? s.y) - s.y;
      const took = Date.now() - s.at;
      const fling = Math.abs(dx) >= SWIPE_FLING && took < SWIPE_FLING_MS;
      if (e.type !== "touchcancel" && took < SWIPE_MS && (Math.abs(dx) >= SWIPE_MIN || fling) && Math.abs(dx) > Math.abs(dy) * 1.5) {
        const rtl = document.dir === "rtl";
        api.current.slideTo((dx < 0) !== rtl ? "next" : "previous");
      } else {
        api.current.onDrag(null);
      }
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  const side = (n: string | null, offset: -1 | 1) => {
    if (!n || !neighbours) return null;
    return (
      <div key={n} data-kito-slide={offset < 0 ? "previous" : "next"} className="absolute inset-0 pointer-events-none"
        style={{ transform: `translateX(calc(${offset * 100}% + ${offset * KITO_SLIDE_GAP}px + ${drag}px))`, transition: sliding ? transition : "none" }}>
        <KitoPeek name={n} neighbours={neighbours}
          onReady={(m, h) => { peeks.current.set(m, h); }}
          onGone={(m) => { peeks.current.delete(m); }} />
      </div>
    );
  };

  const slidingNeighbours = enabled && neighbours ? {
    ...neighbours,
    onGo: (n: string) => slideTo(n === next ? "next" : "previous"),
  } : neighbours;

  return {
    phone,
    neighbours: slidingNeighbours,
    render: (children) => (phone ? (
      <div ref={stageRef} data-kito-swipe="" className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        <div data-kito-swipe-current="" className="relative flex-1 min-h-0 flex flex-col"
          // At rest without a transform: a moved layer under the glass bar made iOS draw it black (r4j).
          style={{ transform: drag || sliding ? `translateX(${drag}px)` : undefined, transition: sliding ? transition : "none" }}
          onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === "transform") finish(); }}>
          {children}
        </div>
        {side(previous, -1)}
        {side(next, 1)}
      </div>
    ) : children),
  };
}
