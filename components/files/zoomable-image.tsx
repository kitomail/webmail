"use client";

import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { KitoPreviewBarContext } from "@/components/files/preview-shell";
import { KitoQuerBarsContext } from "@/hooks/use-kito-quer";
import { useTranslations } from "next-intl";
import { ZoomIn, ZoomOut, RotateCw, Maximize2 } from "@/components/icons";
import { cn } from "@/lib/utils";
import {
  KITO_DECELERATION, KITO_DECELERATION_EDGE, KITO_REST_SPEED, KITO_SETTLE_TRANSITION,
  decelerate, releaseVelocity, rubberBandClamp,
} from "@/lib/kito-motion";

const MAX_SCALE = 10;
const BUTTON_STEP = 1.5;
const DOUBLE_TAP_MS = 300;
const TAP_SLOP = 6;

interface View {
  /** Zoom relative to the fitted size; 1 = the whole image fits. */
  scale: number;
  x: number;
  y: number;
}

const FIT: View = { scale: 1, x: 0, y: 0 };
/** kitomail: a swipe to the next file - at least this far, this fast. */
const SWIPE_MIN = 60;
const SWIPE_MS = 700;
const SWIPE_FLING = 30;
const SWIPE_FLING_MS = 250;

interface ZoomableImageProps {
  src: string;
  alt: string;
  /** A click or tap that lands outside the image, e.g. to close the viewer. */
  onBackgroundClick?: () => void;
  /**
   * kitomail (13.12.2026): a sideways swipe with one finger, while the image is not zoomed
   * in, goes to the next or previous file. Zoomed in, a swipe pans.
   */
  onSwipe?: (direction: "next" | "previous") => void;
  /**
   * kitomail (r4j): while a one-finger swipe on the unzoomed image is under way, how far it went
   * (px, the picture follows the finger); null when it ends without going to another file.
   */
  onSwipeDrag?: (dx: number | null) => void;
  /**
   * kitomail (r4j): the image's size when it is already known (decoded ahead). Without it the
   * image shows for a moment as a square until it has loaded - it flashed after a slide.
   */
  naturalSize?: { w: number; h: number };
  /**
   * kitomail (r5n, 17.12.2026): the page of a PDF - an up or down swipe with one finger on
   * the unzoomed page goes to the next or previous page. With it, a one-finger drag keeps to the
   * way it started: sideways moves the file (onSwipeDrag), up or down the page (onSwipeDragY).
   */
  onSwipeY?: (direction: "next" | "previous") => void;
  /** kitomail (r5n): while an up or down swipe on the unzoomed page is under way, how far it went (px); null when it ends without going to another page. */
  onSwipeDragY?: (dy: number | null) => void;
  /** kitomail (r5n): false leaves out "Fit to screen" and "Rotate" in the phone's bar (a PDF page shows its number there). */
  barControls?: boolean;
  className?: string;
  imageClassName?: string;
}

/**
 * An image that fits its box and can be zoomed (wheel, pinch, double-click,
 * buttons, + / - / 0), panned by dragging while zoomed, and rotated (r).
 */
export function ZoomableImage({ src, alt, onBackgroundClick, onSwipe, onSwipeDrag, onSwipeY, onSwipeDragY, barControls = true, naturalSize, className, imageClassName }: ZoomableImageProps) {
  const t = useTranslations("files");
  const kitoBar = useContext(KitoPreviewBarContext);
  // kitomail (r5x, 18.12.2026): in a preview on its side a tap shows or hides the bars (also
  // on the picture, once no second tap follows), and the bar has no tools - zoom is two fingers
  // or a double tap.
  const querBars = useContext(KitoQuerBarsContext);
  const querTapTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(querTapTimer.current), []);
  const boxRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [natural, setNatural] = useState(() => naturalSize ?? { w: 0, h: 0 });
  const [view, setView] = useState<View>(FIT);
  const [rotation, setRotation] = useState(0);
  const [animate, setAnimate] = useState(false);
  const viewRef = useRef(view);
  viewRef.current = view;

  // Reset when another image is shown.
  useEffect(() => {
    if (glide.current) cancelAnimationFrame(glide.current);
    glide.current = 0;
    setView(FIT);
    setRotation(0);
    setNatural(naturalSize ?? { w: 0, h: 0 });
    // Only when another image is shown; the size belongs to that image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sideways = rotation % 180 !== 0;
  // An SVG without a size reports 0; give it a square that fits.
  const fallback = Math.min(box.w, box.h) * 0.8 || 300;
  const natW = natural.w || fallback;
  const natH = natural.h || fallback;
  const visualW = sideways ? natH : natW;
  const visualH = sideways ? natW : natH;
  // Fit the whole image, but never blow a small one up past its real size.
  const fit = box.w && box.h ? Math.min(box.w / visualW, box.h / visualH, 1) : 1;
  const fitRef = useRef(fit);
  fitRef.current = fit;
  // Zoom that shows the image at its real pixel size (at least 2x the fit).
  const actualScale = Math.max(2, 1 / fit);

  const clamp = useCallback((v: View): View => {
    const scale = Math.min(MAX_SCALE, Math.max(1, v.scale));
    const w = visualW * fit * scale;
    const h = visualH * fit * scale;
    const maxX = Math.max(0, (w - box.w) / 2);
    const maxY = Math.max(0, (h - box.h) / 2);
    return { scale, x: Math.min(maxX, Math.max(-maxX, v.x)), y: Math.min(maxY, Math.max(-maxY, v.y)) };
  }, [visualW, visualH, fit, box.w, box.h]);
  const clampRef = useRef(clamp);
  clampRef.current = clamp;

  // kitomail (r5l, 17.12.2026): during a gesture the limits give like a rubber band
  // instead of stopping the picture dead; on letting go it settles back (clamp).
  const soft = useCallback((v: View): View => {
    const scale = rubberBandClamp(v.scale, 1, MAX_SCALE, v.scale < 1 ? 1 : MAX_SCALE);
    const w = visualW * fit * scale;
    const h = visualH * fit * scale;
    const maxX = Math.max(0, (w - box.w) / 2);
    const maxY = Math.max(0, (h - box.h) / 2);
    return { scale, x: rubberBandClamp(v.x, -maxX, maxX, box.w || 1), y: rubberBandClamp(v.y, -maxY, maxY, box.h || 1) };
  }, [visualW, visualH, fit, box.w, box.h]);
  const softRef = useRef(soft);
  softRef.current = soft;

  // kitomail (r5l): the fingers move the picture once per frame of the screen, not once per touch
  // event (up to 120 a second on an iPhone, each a render) - the picture follows them 1:1 and calmly.
  const frame = useRef(0);
  const pendingView = useRef<View | null>(null);
  const showInFrame = useCallback((v: View) => {
    pendingView.current = v;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const next = pendingView.current;
      pendingView.current = null;
      if (next) { setAnimate(false); setView(next); }
    });
  }, []);
  const flushFrame = useCallback(() => {
    if (frame.current) cancelAnimationFrame(frame.current);
    frame.current = 0;
    const next = pendingView.current;
    pendingView.current = null;
    if (next) { viewRef.current = next; setAnimate(false); setView(next); }
  }, []);

  // kitomail (r5l): a flick glides on and slows like UIScrollView; into an edge it slows sooner
  // and settles back.
  const glide = useRef(0);
  const stopGlide = useCallback(() => {
    if (glide.current) cancelAnimationFrame(glide.current);
    glide.current = 0;
  }, []);
  const settle = useCallback(() => {
    const cur = viewRef.current;
    const target = clampRef.current(cur);
    if (target.scale !== cur.scale || target.x !== cur.x || target.y !== cur.y) {
      setAnimate(true);
      setView(target);
    }
  }, []);
  const startGlide = useCallback((velocity: { x: number; y: number }, from: View) => {
    stopGlide();
    let x = from.x;
    let y = from.y;
    let vx = velocity.x;
    let vy = velocity.y;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const bounds = clampRef.current({ scale: from.scale, x, y });
      const nx = decelerate(x, vx, dt, bounds.x === x ? KITO_DECELERATION : KITO_DECELERATION_EDGE);
      const ny = decelerate(y, vy, dt, bounds.y === y ? KITO_DECELERATION : KITO_DECELERATION_EDGE);
      x = nx.position; vx = nx.velocity;
      y = ny.position; vy = ny.velocity;
      const shown = softRef.current({ scale: from.scale, x, y });
      viewRef.current = shown;
      setAnimate(false);
      setView(shown);
      if (Math.hypot(vx, vy) < KITO_REST_SPEED) {
        glide.current = 0;
        settle();
        return;
      }
      glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  }, [stopGlide, settle]);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    if (glide.current) cancelAnimationFrame(glide.current);
  }, []);

  /** Zoom to `scale`, keeping the point (px, py) - relative to the box centre - in place. */
  const zoomAt = useCallback((scale: number, px = 0, py = 0, smooth = false) => {
    const cur = viewRef.current;
    const next = Math.min(MAX_SCALE, Math.max(1, scale));
    const ratio = next / cur.scale;
    setAnimate(smooth);
    setView(clampRef.current({ scale: next, x: px - (px - cur.x) * ratio, y: py - (py - cur.y) * ratio }));
  }, []);

  const pointFromEvent = useCallback((clientX: number, clientY: number) => {
    const rect = boxRef.current!.getBoundingClientRect();
    return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
  }, []);

  // Wheel zoom needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Trackpad pinch arrives as ctrl+wheel with small deltas.
      const speed = e.ctrlKey ? 0.01 : 0.0015;
      const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      const p = pointFromEvent(e.clientX, e.clientY);
      zoomAt(viewRef.current.scale * Math.exp(-delta * speed), p.x, p.y);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, pointFromEvent]);

  // ---- Pointers: drag to pan, two fingers to pinch, taps -------------------
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{
    startX: number; startY: number; moved: boolean; pinched: boolean; startedAt: number;
    view: View; pinchDist?: number; pinchMid?: { x: number; y: number };
    /** kitomail (r5n): with onSwipeDragY, the way a one-finger drag on the unzoomed page started. */
    axis?: "x" | "y";
  } | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  // Pointer capture retargets later events at the box, so remember where the press began.
  const downOnImage = useRef(false);
  // kitomail (r5l): where a one-finger pan was lately, for the speed of the flick on letting go.
  const samples = useRef<{ t: number; x: number; y: number }[]>([]);
  const [dragging, setDragging] = useState(false);

  const startGesture = () => {
    const pts = [...pointers.current.values()];
    const g: NonNullable<typeof gesture.current> = {
      startX: pts[0].x, startY: pts[0].y, moved: gesture.current?.moved ?? false, view: viewRef.current,
      pinched: (gesture.current?.pinched ?? false) || pts.length >= 2, startedAt: gesture.current?.startedAt ?? Date.now(),
      axis: gesture.current?.axis,
    };
    if (pts.length >= 2) {
      g.pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      g.pinchMid = pointFromEvent((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
    }
    gesture.current = g;
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest("[data-viewer-controls]")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    // A finger on a gliding picture stops it where it is (r5l).
    stopGlide();
    samples.current = [];
    if (pointers.current.size === 0) downOnImage.current = e.target === imgRef.current;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    // A second finger joins: the gesture starts from what is on screen, not a frame behind (r5l).
    flushFrame();
    startGesture();
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    const pts = [...pointers.current.values()];
    if (pts.length >= 2 && g.pinchDist && g.pinchMid) {
      g.moved = true;
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = pointFromEvent((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      // r5l: past the whole picture or the largest zoom it gives like a rubber band, once per frame.
      const scale = softRef.current({ scale: g.view.scale * (dist / g.pinchDist), x: 0, y: 0 }).scale;
      const ratio = scale / g.view.scale;
      samples.current = [];
      showInFrame(softRef.current({
        scale,
        x: mid.x - (g.pinchMid.x - g.view.x) * ratio,
        y: mid.y - (g.pinchMid.y - g.view.y) * ratio,
      }));
      return;
    }
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
    g.moved = true;
    // kitomail (r5n): on a PDF page the drag keeps to the way it started - up or down turns the page.
    if (onSwipeDragY && e.pointerType === "touch" && !g.pinched && g.view.scale <= 1.01) {
      g.axis ??= Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
      if (g.axis === "y") { onSwipeDragY(dy); return; }
    }
    // kitomail (r4j): unzoomed, a sideways one-finger drag moves the picture with the finger.
    if (onSwipeDrag && e.pointerType === "touch" && !g.pinched && g.view.scale <= 1.01) {
      onSwipeDrag(dx);
      return;
    }
    if (g.view.scale > 1) {
      setDragging(true);
      // r5l: 1:1 with the finger once per frame; past the edge like a rubber band.
      const x = g.view.x + dx;
      const y = g.view.y + dy;
      const now = performance.now();
      samples.current.push({ t: now, x, y });
      while (samples.current.length > 2 && now - samples.current[0].t > 150) samples.current.shift();
      showInFrame(softRef.current({ ...g.view, x, y }));
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size > 0) {
      // One finger of a pinch lifted: carry on panning with the other (from what is on screen, r5l).
      flushFrame();
      samples.current = [];
      startGesture();
      return;
    }
    gesture.current = null;
    setDragging(false);
    // r5l: the last frame of the gesture first, then a flick glides on, anything past a limit settles back.
    flushFrame();
    if (g && g.moved && g.view.scale > 1 && e.type !== "pointercancel" && samples.current.length >= 2) {
      const v = releaseVelocity(samples.current);
      samples.current = [];
      if (Math.hypot(v.x, v.y) >= KITO_REST_SPEED) {
        const last = viewRef.current;
        const raw = { scale: last.scale, x: last.x, y: last.y };
        startGlide(v, raw);
        return;
      }
    }
    samples.current = [];
    if (g && g.moved) settle();
    // kitomail (r5n): a quick up or down swipe with one finger on the unzoomed page: next or previous page.
    if (g && g.moved && g.axis === "y" && onSwipeDragY) {
      const dy = e.clientY - g.startY;
      const fling = Math.abs(dy) >= SWIPE_FLING && Date.now() - g.startedAt < SWIPE_FLING_MS;
      if (onSwipeY && e.type !== "pointercancel" && viewRef.current.scale <= 1.01 && Date.now() - g.startedAt < SWIPE_MS
        && (Math.abs(dy) >= SWIPE_MIN || fling)) {
        onSwipeY(dy < 0 ? "next" : "previous");
        return;
      }
      onSwipeDragY(null);
      return;
    }
    // A quick sideways swipe with one finger on the unzoomed image: next or previous file.
    if (g && g.moved && onSwipe && e.type !== "pointercancel" && e.pointerType === "touch" && !g.pinched
      && g.view.scale <= 1.01 && viewRef.current.scale <= 1.01 && Date.now() - g.startedAt < SWIPE_MS) {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      // Far enough, or a quick flick (kitomail r4j).
      const fling = Math.abs(dx) >= SWIPE_FLING && Date.now() - g.startedAt < SWIPE_FLING_MS;
      if ((Math.abs(dx) >= SWIPE_MIN || fling) && Math.abs(dx) > Math.abs(dy) * 1.5) {
        const leftward = dx < 0;
        const rtl = typeof document !== "undefined" && document.dir === "rtl";
        onSwipe(leftward !== rtl ? "next" : "previous");
        return;
      }
    }
    if (g && g.moved && onSwipeDrag && !g.pinched && g.view.scale <= 1.01) onSwipeDrag(null);
    if (!g || g.moved || e.type === "pointercancel") return;

    if (!downOnImage.current) {
      lastTap.current = null;
      if (querBars) querBars.tap();
      else onBackgroundClick?.();
      return;
    }
    // Double-tap or double-click on the image: zoom in there, or back to fit.
    const now = Date.now();
    const prev = lastTap.current;
    if (prev && now - prev.time < DOUBLE_TAP_MS && Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 30) {
      lastTap.current = null;
      if (viewRef.current.scale > 1.01) {
        setAnimate(true);
        setView(FIT);
      } else {
        const p = pointFromEvent(e.clientX, e.clientY);
        zoomAt(actualScale, p.x, p.y, true);
      }
    } else {
      const tap = { time: now, x: e.clientX, y: e.clientY };
      lastTap.current = tap;
      if (querBars) {
        window.clearTimeout(querTapTimer.current);
        querTapTimer.current = window.setTimeout(() => { if (lastTap.current === tap) querBars.toggle(); }, DOUBLE_TAP_MS);
      }
    }
  };

  // ---- Keyboard ---------------------------------------------------------------
  const zoomBy = useCallback((factor: number) => zoomAt(viewRef.current.scale * factor, 0, 0, true), [zoomAt]);
  const resetView = useCallback(() => { stopGlide(); setAnimate(true); setView(FIT); }, [stopGlide]);
  const rotate = useCallback(() => {
    setAnimate(true);
    setRotation((r) => r + 90);
    setView(FIT);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "+" || e.key === "=") { e.preventDefault(); zoomBy(BUTTON_STEP); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); zoomBy(1 / BUTTON_STEP); }
      else if (e.key === "0") { e.preventDefault(); resetView(); }
      else if (e.key === "r" || e.key === "R") { e.preventDefault(); rotate(); }
      else if (viewRef.current.scale > 1 && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = 80;
        const cur = viewRef.current;
        setAnimate(true);
        setView(clampRef.current({
          ...cur,
          x: cur.x + (e.key === "ArrowLeft" ? step : e.key === "ArrowRight" ? -step : 0),
          y: cur.y + (e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0),
        }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomBy, resetView, rotate]);

  // Keep the view inside the box when the window or rotation changes.
  useEffect(() => {
    setView((v) => clamp(v));
  }, [clamp]);

  const zoomed = view.scale > 1.01;
  // The percentage is of the image's real pixels, like other image viewers.
  const percent = Math.round(view.scale * (natural.w ? fit : 1) * 100);
  const ready = natural.w > 0 || box.w > 0;

  return (
    <div
      ref={boxRef}
      className={cn(
        "relative w-full h-full overflow-hidden select-none touch-none",
        zoomed ? (dragging ? "cursor-grabbing" : "cursor-grab") : "cursor-default",
        className,
      )}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      // Clicks are handled as taps above; keep them from reaching the dialog.
      onClick={(e) => e.stopPropagation()}
    >
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        draggable={false}
        onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        className={cn(
          "absolute left-1/2 top-1/2 max-w-none",
          zoomed ? "" : "cursor-zoom-in",
          !ready && "invisible",
          imageClassName,
        )}
        style={{
          width: natW * fit,
          height: natH * fit,
          transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale}) rotate(${rotation}deg)`,
          // r5l: back to an edge, a reset or a zoom move like the sheets (0.35 s, iOS curve).
          transition: animate ? KITO_SETTLE_TRANSITION : undefined,
        }}
        onTransitionEnd={() => setAnimate(false)}
      />

      {/* r7h (22.12.2026): on its side never the desktop's tools either, also for a picture shown
          alone (a mail's attachment), where there is no bar at the bottom at all. */}
      {querBars ? null : kitoBar ? (barControls ? createPortal(
        // kitomail (13.12.2026): on the phone the tools sit in the preview's glass bar, as
        // the reader's: only "Fit to screen" and "Rotate" - zoom is two fingers (or a double tap).
        // A portal still bubbles through the React tree: without the stops a tap here would count
        // as a tap beside the image (and the preview's backdrop) and close the preview (r4i).
        <span
          className="contents"
          data-viewer-controls=""
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <ControlButton label={t("zoom_reset")} onClick={resetView} disabled={!zoomed}>
            <Maximize2 className="w-4 h-4" />
          </ControlButton>
          <ControlButton label={t("rotate")} onClick={rotate}>
            <RotateCw className="w-4 h-4" />
          </ControlButton>
        </span>,
        kitoBar,
      ) : null) : (
      <div
          data-viewer-controls
          className={cn(
            "absolute bottom-[calc(1rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 flex items-center gap-0.5 p-1 rounded-md",
            // The same card as toasts and menus.
            "bg-popover text-popover-foreground border border-border",
            "shadow-[0_6px_16px_rgb(0,0,0,0.1)] dark:shadow-[0_6px_16px_rgb(0,0,0,0.4)]",
          )}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <ControlButton label={t("zoom_out")} onClick={() => zoomBy(1 / BUTTON_STEP)} disabled={!zoomed}>
            <ZoomOut className="w-4 h-4" />
          </ControlButton>
          <button
            type="button"
            onClick={resetView}
            className="min-w-[3.5rem] h-8 px-2 rounded-md text-xs font-medium tabular-nums text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            title={t("zoom_reset")}
            aria-label={t("zoom_reset")}
          >
            {percent}%
          </button>
          <ControlButton label={t("zoom_in")} onClick={() => zoomBy(BUTTON_STEP)} disabled={view.scale >= MAX_SCALE}>
            <ZoomIn className="w-4 h-4" />
          </ControlButton>
          <span className="w-px h-5 bg-border mx-1" aria-hidden />
          <ControlButton label={t("zoom_reset")} onClick={resetView} disabled={!zoomed}>
            <Maximize2 className="w-4 h-4" />
          </ControlButton>
          <ControlButton label={t("rotate")} onClick={rotate}>
            <RotateCw className="w-4 h-4" />
          </ControlButton>
        </div>
      )}
    </div>
  );
}

function ControlButton({ label, onClick, disabled, children }: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="h-8 w-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none transition-colors"
    >
      {children}
    </button>
  );
}
