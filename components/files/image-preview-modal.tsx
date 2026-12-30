"use client";

import { useState, useEffect, useMemo, useRef, useContext } from "react";
import { createPortal } from "react-dom";
import { Spinner } from "@/components/ui/spinner";
import { KitoPreviewBarContext } from "@/components/files/kito-preview-shell";
import { PreviewShell, useBackdropClose, type PreviewNeighbours } from "@/components/files/preview-shell";
import { useTranslations } from "next-intl";
import { ZoomableImage } from "@/components/files/zoomable-image";
import { FilePreviewPluginSection } from "@/components/files/file-preview-plugin-section";
import type { FileResourceView } from "@/lib/plugin-types";
import { useCloseOnBack } from "@/hooks/use-close-on-back";
import { useStrictestDevices } from "@/hooks/use-device-policy";
import { Watermark, useWatermarkText } from "@/components/device/watermark";
import { noMediaSavingProps } from "@/lib/device-frame";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { isImageFile, isPdfFile } from "@/components/files/file-icons";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { KITO_SETTLE_EASE, KITO_SETTLE_MS, releaseVelocity, rubberBand, settleDuration } from "@/lib/kito-motion";
import { openKitoPdf, type KitoPdf, type KitoPdfPage } from "@/lib/kito-pdf-pages";
import { takeOver } from "@/lib/kito-preview-handoff";
import { KitoFilePlaceholder } from "@/components/files/kito-preview-swipe";

interface ImagePreviewModalProps {
  name: string;
  onClose: () => void;
  /** Left out when a device policy turned downloads off. */
  onDownload?: (name: string) => Promise<void>;
  getImageUrl: (name: string) => Promise<string>;
  /** The previewed file as plugins see it (file-preview-section). */
  file?: FileResourceView | null;
  /** The previous and next file of the folder, for ←/→. */
  neighbours?: PreviewNeighbours;
  /**
   * kitomail (r5n, 17.12.2026): the bytes of a PDF. With it, on the phone a PDF is shown
   * here like the photos: page by page, up and down, and sideways to the other files.
   */
  getPdfBlob?: (name: string) => Promise<Blob>;
}

export function ImagePreviewModal({ name, onClose, onDownload, getImageUrl, file, neighbours, getPdfBlob }: ImagePreviewModalProps) {
  const t = useTranslations("files");
  // The Files app follows the strictest signed-in account (Organisation > Devices).
  const downloadsOff = useStrictestDevices().noDownloads;
  const watermark = useWatermarkText(undefined, { strictest: true });
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // Back closes the preview instead of leaving Files, as for every other preview.
  useCloseOnBack({ onBack: onClose });
  const closeFromBackdrop = useBackdropClose(onClose);

  const kitoPhone = useKitoPhone();

  useEffect(() => {
    // kitomail (r4j): on the phone the slides below load the pictures.
    if (kitoPhone) return;
    let revoke: string | null = null;
    let cancelled = false;
    setLoading(true);
    setError(false);
    setImageUrl(null);

    getImageUrl(name)
      .then((url) => {
        if (cancelled) {
          if (url.startsWith("blob:")) URL.revokeObjectURL(url);
          return;
        }
        revoke = url;
        setImageUrl(url);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError(true);
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (revoke?.startsWith("blob:")) URL.revokeObjectURL(revoke);
    };
  }, [name, getImageUrl, kitoPhone]);

  if (kitoPhone) {
    return (
      <KitoImageSlides
        name={name}
        onClose={onClose}
        onDownload={onDownload}
        getImageUrl={getImageUrl}
        file={file}
        neighbours={neighbours}
        getPdfBlob={getPdfBlob}
        downloadsOff={downloadsOff}
        watermark={watermark}
        closeFromBackdrop={closeFromBackdrop}
      />
    );
  }

  return (
    <PreviewShell name={name} onClose={onClose} onDownload={onDownload ? () => void onDownload(name) : undefined} neighbours={neighbours}>
      <div className="relative flex-1 min-h-0" {...noMediaSavingProps(downloadsOff)}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Spinner label={t("loading")} className="w-8 h-8 text-white/80" />
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <p className="text-white/70 text-sm">{t("preview_error")}</p>
          </div>
        )}
        {imageUrl && !error && (
          <ZoomableImage
            src={imageUrl}
            alt={name}
            onBackgroundClick={closeFromBackdrop}
            onSwipe={neighbours ? (dir) => {
              const target = dir === "next" ? neighbours.next : neighbours.previous;
              if (target) neighbours.onGo(target);
            } : undefined}
          />
        )}
        {imageUrl && !error && <Watermark text={watermark} />}
      </div>
      <FilePreviewPluginSection file={file} />
    </PreviewShell>
  );
}

/**
 * kitomail (13.12.2026, variant B): on the phone the picture follows the
 * finger and slides out; the next or previous one slides in. Both neighbours are loaded ahead
 * (from our own server) and decoded, so they are there at once; pictures farther away are let go.
 * With Reduce motion the picture changes without sliding.
 */
type Slide = {
  url: string | null; error: boolean; size?: { w: number; h: number };
  /** kitomail (r5n): a PDF - its pages drawn so far (page 1 is `url`, also as the neighbour). */
  pdf?: KitoPdf; pages?: Map<number, KitoPdfPage>; drawing?: Set<number>;
};

function letGo(entry: Slide) {
  if (entry.url?.startsWith("blob:")) URL.revokeObjectURL(entry.url);
  for (const p of entry.pages?.values() ?? []) if (p.url !== entry.url) URL.revokeObjectURL(p.url);
  entry.pdf?.destroy();
}

function KitoImageSlides({ name, onClose, onDownload, getImageUrl, file, neighbours, getPdfBlob, downloadsOff, watermark, closeFromBackdrop }: {
  name: string;
  onClose: () => void;
  onDownload?: (name: string) => Promise<void>;
  getImageUrl: (name: string) => Promise<string>;
  file?: FileResourceView | null;
  neighbours?: PreviewNeighbours;
  getPdfBlob?: (name: string) => Promise<Blob>;
  downloadsOff: boolean;
  watermark: ReturnType<typeof useWatermarkText>;
  closeFromBackdrop: () => void;
}) {
  const t = useTranslations("files");
  const cache = useRef(new Map<string, Slide>());
  const [, setTick] = useState(0);
  const previous = neighbours?.previous ?? null;
  const next = neighbours?.next ?? null;
  const wanted = useMemo(() => [previous, name, next].filter((n): n is string => !!n), [previous, name, next]);

  useEffect(() => {
    const map = cache.current;
    for (const n of wanted) {
      if (map.has(n)) continue;
      const entry: Slide = { url: null, error: false };
      map.set(n, entry);
      // r5o: what the preview before already loaded for this file (it slid in from there).
      const handed = takeOver(n);
      if (handed) {
        Object.assign(entry, { url: handed.url, size: handed.size, pdf: handed.pdf, pages: handed.pages });
        setTick((x) => x + 1);
        continue;
      }
      if (isPdfFile(n) && getPdfBlob) {
        // r5n: a PDF comes as its first page, like a picture; the other pages when they are turned to.
        getPdfBlob(n)
          .then(openKitoPdf)
          .then(async (pdf) => {
            if (map.get(n) !== entry) { pdf.destroy(); return; }
            entry.pdf = pdf;
            entry.pages = new Map();
            const first = await pdf.render(1, pageBox());
            if (map.get(n) !== entry) { URL.revokeObjectURL(first.url); return; }
            entry.pages.set(1, first);
            entry.url = first.url;
            entry.size = first.size;
            setTick((x) => x + 1);
          })
          .catch(() => {
            if (map.get(n) !== entry) return;
            entry.error = true;
            setTick((x) => x + 1);
          });
        continue;
      }
      if (!isImageFile(n)) continue;
      getImageUrl(n)
        .then(async (url) => {
          // Decoded ahead, so the slide does not stutter when it comes in.
          const img = new Image();
          img.src = url;
          try { await img.decode(); } catch { /* shown anyway */ }
          if (map.get(n) !== entry) { if (url.startsWith("blob:")) URL.revokeObjectURL(url); return; }
          if (img.naturalWidth && img.naturalHeight) entry.size = { w: img.naturalWidth, h: img.naturalHeight };
          entry.url = url;
          setTick((x) => x + 1);
        })
        .catch(() => {
          if (map.get(n) !== entry) return;
          entry.error = true;
          setTick((x) => x + 1);
        });
    }
    for (const [n, entry] of map) {
      if (wanted.includes(n)) continue;
      letGo(entry);
      map.delete(n);
    }
    // pageBox reads the room on the screen when it is called.
  }, [wanted, getImageUrl, getPdfBlob]);

  useEffect(() => () => {
    for (const entry of cache.current.values()) letGo(entry);
    cache.current.clear();
  }, []);

  // The row of slides: drag is how far it is moved (px); sliding animates it.
  const [drag, setDrag] = useState(0);
  const [sliding, setSliding] = useState(false);
  // kitomail (r5m, 17.12.2026): how long the slide takes - the rest of a swipe carries on at the
  // finger's speed (0.35 s to 0.5 s), ‹ ›, the keys and springing back take 0.35 s.
  const [slideMs, setSlideMs] = useState(KITO_SETTLE_MS);
  const slideTransition = `transform ${slideMs}ms ${KITO_SETTLE_EASE}`;
  // r5m: the finger moves the row once per frame of the screen; where it was lately, for its speed.
  const dragFrame = useRef(0);
  const shownDrag = useRef(0);
  const swipeSamples = useRef<{ t: number; x: number; y: number }[]>([]);
  const stopDragFrame = () => {
    if (dragFrame.current) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = 0;
  };
  useEffect(() => () => { if (dragFrame.current) cancelAnimationFrame(dragFrame.current); }, []);
  const pending = useRef<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // r5n: the room a page is fitted into - the current slide, between the bands.
  const slideRef = useRef<HTMLDivElement>(null);
  const pageBox = () => {
    const el = slideRef.current ?? stageRef.current;
    return { w: el?.clientWidth || window.innerWidth, h: el?.clientHeight || window.innerHeight };
  };

  // ---- r5n: the pages of a PDF, one at a time, up and down like the pictures sideways ----------
  const [pageAt, setPageAt] = useState({ name, page: 1 });
  const page = pageAt.name === name ? pageAt.page : 1;
  const [dragY, setDragY] = useState(0);
  const [slidingY, setSlidingY] = useState(false);
  const [pageMs, setPageMs] = useState(KITO_SETTLE_MS);
  const pageTransition = `transform ${pageMs}ms ${KITO_SETTLE_EASE}`;
  const shownDragY = useRef(0);
  const dragFrameY = useRef(0);
  const pageSamples = useRef<{ t: number; x: number; y: number }[]>([]);
  const pendingPage = useRef<number | null>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const stopDragFrameY = () => {
    if (dragFrameY.current) cancelAnimationFrame(dragFrameY.current);
    dragFrameY.current = 0;
  };
  useEffect(() => () => { if (dragFrameY.current) cancelAnimationFrame(dragFrameY.current); }, []);
  const currentPdf = cache.current.get(name)?.pdf;
  const pageCount = currentPdf?.pages ?? 0;

  // The page shown and the pages either side are drawn ahead; pages farther away are let go
  // (page 1 stays: it is the PDF's picture when it is a neighbour).
  useEffect(() => {
    const entry = cache.current.get(name);
    const pdf = entry?.pdf;
    if (!entry || !pdf || !entry.pages) return;
    const pages = entry.pages;
    const keep = new Set([1, page - 1, page, page + 1].filter((q) => q >= 1 && q <= pdf.pages));
    for (const [q, p] of pages) {
      if (keep.has(q)) continue;
      URL.revokeObjectURL(p.url);
      pages.delete(q);
    }
    entry.drawing ??= new Set();
    const drawing = entry.drawing;
    for (const q of keep) {
      if (pages.has(q) || drawing.has(q)) continue;
      drawing.add(q);
      pdf.render(q, pageBox())
        .then((p) => {
          drawing.delete(q);
          if (cache.current.get(name) !== entry) { URL.revokeObjectURL(p.url); return; }
          pages.set(q, p);
          setTick((x) => x + 1);
        })
        .catch(() => { drawing.delete(q); });
    }
    // pageBox reads the room on the screen when it is called.
  }, [name, page, currentPdf]);

  const finishPage = () => {
    const target = pendingPage.current;
    setSlidingY(false);
    if (target === null) return;
    pendingPage.current = null;
    setDragY(0);
    shownDragY.current = 0;
    setPageAt({ name, page: target });
  };
  const pageTo = (dir: "next" | "previous") => {
    if (pendingPage.current !== null) return;
    stopDragFrameY();
    const v = releaseVelocity(pageSamples.current).y;
    pageSamples.current = [];
    const target = dir === "next" ? page + 1 : page - 1;
    if (target < 1 || target > pageCount) { setPageMs(KITO_SETTLE_MS); setSlidingY(true); setDragY(0); shownDragY.current = 0; return; }
    if (prefersReducedMotion()) { setDragY(0); shownDragY.current = 0; setPageAt({ name, page: target }); return; }
    const height = pageRef.current?.clientHeight || window.innerHeight;
    // The next page sits a gap away, as the pictures do sideways (seen only while it slides).
    const end = (dir === "next" ? -1 : 1) * (height + SLIDE_GAP);
    const ms = settleDuration(end - shownDragY.current, v);
    pendingPage.current = target;
    setPageMs(ms);
    setSlidingY(true);
    setDragY(end);
    shownDragY.current = end;
    window.setTimeout(() => { if (pendingPage.current === target) finishPage(); }, ms + 150);
  };
  const onPageDrag = (dy: number | null) => {
    if (pendingPage.current !== null) return;
    if (dy === null) {
      stopDragFrameY();
      pageSamples.current = [];
      setPageMs(KITO_SETTLE_MS);
      setSlidingY(true);
      setDragY(0);
      shownDragY.current = 0;
      return;
    }
    const has = dy < 0 ? page < pageCount : page > 1;
    const height = pageRef.current?.clientHeight || window.innerHeight;
    // On the first or last page it gives like a rubber band (UIScrollView, c = 0.55).
    const shown = has ? dy : Math.sign(dy) * rubberBand(Math.abs(dy), height);
    const now = performance.now();
    pageSamples.current.push({ t: now, x: 0, y: dy });
    while (pageSamples.current.length > 2 && now - pageSamples.current[0].t > 150) pageSamples.current.shift();
    shownDragY.current = shown;
    if (dragFrameY.current) return;
    dragFrameY.current = requestAnimationFrame(() => {
      dragFrameY.current = 0;
      setSlidingY(false);
      setDragY(shownDragY.current);
    });
  };
  const finish = () => {
    const target = pending.current;
    if (!target) { setSliding(false); return; }
    pending.current = null;
    setSliding(false);
    setDrag(0);
    shownDrag.current = 0;
    neighbours?.onGo(target);
  };
  const slideTo = (dir: "next" | "previous") => {
    if (pending.current) return;
    stopDragFrame();
    const v = releaseVelocity(swipeSamples.current).x;
    swipeSamples.current = [];
    const target = dir === "next" ? next : previous;
    if (!target) { setSlideMs(KITO_SETTLE_MS); setSliding(true); setDrag(0); shownDrag.current = 0; return; }
    if (prefersReducedMotion()) { setDrag(0); shownDrag.current = 0; neighbours?.onGo(target); return; }
    const width = stageRef.current?.clientWidth || window.innerWidth;
    // r5m: the neighbour sits a gap away (seen only while it slides).
    const end = (dir === "next" ? -1 : 1) * (width + SLIDE_GAP);
    const ms = settleDuration(end - shownDrag.current, v);
    pending.current = target;
    setSlideMs(ms);
    setSliding(true);
    setDrag(end);
    shownDrag.current = end;
    // In case the transition does not report its end.
    window.setTimeout(() => { if (pending.current === target) finish(); }, ms + 150);
  };
  const onSwipeDrag = (dx: number | null) => {
    if (pending.current) return;
    if (dx === null) {
      stopDragFrame();
      swipeSamples.current = [];
      setSlideMs(KITO_SETTLE_MS);
      setSliding(true);
      setDrag(0);
      shownDrag.current = 0;
      return;
    }
    const rtl = document.dir === "rtl";
    const towardNext = (dx < 0) !== rtl;
    const has = towardNext ? next : previous;
    // r5m: at the first or last picture it gives like a rubber band (UIScrollView, c = 0.55).
    const width = stageRef.current?.clientWidth || window.innerWidth;
    const shown = has ? dx : Math.sign(dx) * rubberBand(Math.abs(dx), width);
    const now = performance.now();
    swipeSamples.current.push({ t: now, x: dx, y: 0 });
    while (swipeSamples.current.length > 2 && now - swipeSamples.current[0].t > 150) swipeSamples.current.shift();
    shownDrag.current = shown;
    if (dragFrame.current) return;
    dragFrame.current = requestAnimationFrame(() => {
      dragFrame.current = 0;
      setSliding(false);
      setDrag(shownDrag.current);
    });
  };
  // ‹ › and the arrow keys slide too.
  const slidingNeighbours = neighbours && {
    ...neighbours,
    onGo: (n: string) => slideTo(n === next ? "next" : "previous"),
  };

  const current = cache.current.get(name);
  const side = (n: string | null, offset: -1 | 1) => {
    if (!n) return null;
    const entry = cache.current.get(n);
    return (
      <div key={n} data-kito-slide={offset < 0 ? "previous" : "next"} className="absolute inset-0 flex items-center justify-center"
        style={{ transform: `translateX(calc(${offset * 100}% + ${offset * SLIDE_GAP}px + ${drag}px))`, transition: sliding ? slideTransition : "none" }}>
        {entry?.url
          ? <img src={entry.url} alt="" draggable={false} className="max-w-full max-h-full object-contain select-none" {...noMediaSavingProps(downloadsOff)} />
          : (isImageFile(n) || (isPdfFile(n) && !!getPdfBlob)) && !entry?.error
            ? <Spinner label={t("loading")} className="w-8 h-8 text-white/80" />
            : <KitoFilePlaceholder name={n} size={neighbours?.peek?.size?.(n)} />}
      </div>
    );
  };

  // r5n: the page before or after, seen only while the page is turned.
  const pageLayer = (entry: Slide, q: number, offset: -1 | 1) => {
    if (q < 1 || q > (entry.pdf?.pages ?? 0)) return null;
    const p = entry.pages?.get(q);
    return (
      <div key={`page-${q}`} data-kito-page={offset < 0 ? "previous" : "next"} className="absolute inset-0 flex items-center justify-center"
        style={{ transform: `translateY(calc(${offset * 100}% + ${offset * SLIDE_GAP}px + ${dragY}px))`, transition: slidingY ? pageTransition : "none" }}>
        {p
          ? <img src={p.url} alt="" draggable={false} className="max-w-full max-h-full object-contain select-none" {...noMediaSavingProps(downloadsOff)} />
          : <Spinner label={t("loading")} className="w-8 h-8 text-white/80" />}
      </div>
    );
  };

  return (
    <PreviewShell name={name} onClose={onClose} onDownload={onDownload ? () => void onDownload(name) : undefined} neighbours={slidingNeighbours}>
      {/* The outer box keeps the room for the bar at the bottom (padding in kitomail.css); the
          slides fill only what is left, so the picture is not hidden under the bar. */}
      <div className="relative flex-1 min-h-0" {...noMediaSavingProps(downloadsOff)}>
        <div ref={stageRef} data-kito-slides="" className="relative h-full overflow-hidden">
          {side(previous, -1)}
          <div ref={slideRef} data-kito-slide="current" className="absolute inset-0"
            // At rest without a transform: a moved layer under the glass bar made iOS draw the
            // bar's glass black or grey.
            style={{ transform: drag || sliding ? `translateX(${drag}px)` : undefined, transition: sliding ? slideTransition : "none" }}
            onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === "transform") finish(); }}>
            {!current?.url && !current?.error && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <Spinner label={t("loading")} className="w-8 h-8 text-white/80" />
              </div>
            )}
            {current?.error && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <p className="text-white/70 text-sm">{t("preview_error")}</p>
              </div>
            )}
            {current?.url && current.pdf && (
              <>
                {(dragY !== 0 || slidingY) && pageLayer(current, page - 1, -1)}
                <div ref={pageRef} data-kito-page="current" className="absolute inset-0"
                  style={{ transform: dragY || slidingY ? `translateY(${dragY}px)` : undefined, transition: slidingY ? pageTransition : "none" }}
                  onTransitionEnd={(e) => { if (e.target === e.currentTarget && e.propertyName === "transform") finishPage(); }}>
                  {current.pages?.get(page)
                    ? (
                      <ZoomableImage
                        key={`${name}#${page}`}
                        src={current.pages.get(page)!.url}
                        alt={name}
                        naturalSize={current.pages.get(page)!.size}
                        onBackgroundClick={closeFromBackdrop}
                        onSwipe={slideTo}
                        onSwipeDrag={onSwipeDrag}
                        onSwipeY={pageTo}
                        onSwipeDragY={onPageDrag}
                        barControls={false}
                      />
                    )
                    : (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <Spinner label={t("loading")} className="w-8 h-8 text-white/80" />
                      </div>
                    )}
                </div>
                {(dragY !== 0 || slidingY) && pageLayer(current, page + 1, 1)}
                <KitoPdfPageCount page={page} pages={pageCount} />
              </>
            )}
            {current?.url && !current.pdf && (
              <ZoomableImage
                key={name}
                src={current.url}
                alt={name}
                naturalSize={current.size}
                onBackgroundClick={closeFromBackdrop}
                onSwipe={slideTo}
                onSwipeDrag={onSwipeDrag}
              />
            )}
          </div>
          {side(next, 1)}
        </div>
        {current?.url && <Watermark text={watermark} />}
      </div>
      <FilePreviewPluginSection file={file} />
    </PreviewShell>
  );
}

// kitomail (r5m, 17.12.2026): the gap between pictures while they slide.
const SLIDE_GAP = 20;

/**
 * kitomail (r5n, 17.12.2026, variant A): which page of the PDF is shown, in the preview's bar
 * between ‹ and › - Bulwark's own words for a position ("3 of 13").
 */
function KitoPdfPageCount({ page, pages }: { page: number; pages: number }) {
  const bar = useContext(KitoPreviewBarContext);
  const t = useTranslations("email_viewer");
  if (!bar || pages < 1) return null;
  return createPortal(
    <span data-kito-pdf-page="" data-page={page} data-pages={pages} className="text-sm font-medium tabular-nums" aria-live="polite">
      {t("mv_position", { index: page.toLocaleString(), total: pages.toLocaleString() })}
    </span>,
    bar,
  );
}
