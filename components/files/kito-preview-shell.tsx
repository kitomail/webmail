"use client";

import { createContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Download, Puzzle, X } from "@/components/icons";
import { IconButton } from "@/components/ui/icon-button";
import { useCornerInUse } from "@/hooks/use-corner-in-use";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { KITO_QUER_TAP_MS, KitoQuerBarsContext, useKitoQuer, type KitoQuerBars } from "@/hooks/use-kito-quer";
import { kitoNudgeStatusBar } from "@/lib/kito-status-bar";
import type { PreviewAction, PreviewShellProps } from "./preview-shell";

/** kitomail (r4n): how wide the strip at each screen edge is where iOS starts its Back / Forward swipe. */
const KITO_EDGE_PX = 30;

/**
 * kitomail (13.12.2026): on the phone the preview's tools float at the bottom in one glass
 * bar, as the reader's: ‹, the content's own tools (zoom, rotate), the header's extra buttons
 * (Print, Open in new tab), ›. The content renders its tools into this element (a portal).
 */
export const KitoPreviewBarContext = createContext<HTMLElement | null>(null);

/**
 * kitomail: the phone's frame of every file preview (Style Guide, Datei-Vorschau). Wider screens
 * have Bulwark's (preview-shell.tsx); a PDF's zoom buttons and its search are only there.
 */
export function KitoPreviewShell({ name, onClose, onDownload, menuActions = [], tools, neighbours, source, layerClass, closeFromBackdrop, children }: Omit<PreviewShellProps, "layer"> & {
  layerClass: string;
  closeFromBackdrop: () => void;
}) {
  useCornerInUse();
  const t = useTranslations("files");
  const sourceId = useId();
  // Tab stays in the preview and the focus goes back to the file that was
  // opened when it closes. Escape is the listener below.
  const shellRef = useFocusTrap({ isActive: true, restoreFocus: true });
  const [kitoSlot, setKitoSlot] = useState<HTMLElement | null>(null);
  // kitomail (r5x, 18.12.2026): on its side the bars start hidden and come and go with a tap;
  // the area around the content no longer closes the preview (✕ in the bar, or Escape).
  const kitoQuer = useKitoQuer();
  const [kitoBars, setKitoBars] = useState(false);
  const kitoTapTimer = useRef(0);
  const kitoQuerBars = useMemo<KitoQuerBars>(() => ({
    tap: () => {
      if (kitoTapTimer.current) {
        window.clearTimeout(kitoTapTimer.current);
        kitoTapTimer.current = 0;
        return;
      }
      kitoTapTimer.current = window.setTimeout(() => {
        kitoTapTimer.current = 0;
        setKitoBars((on) => !on);
      }, KITO_QUER_TAP_MS);
    },
    toggle: () => setKitoBars((on) => !on),
  }), []);
  useEffect(() => () => window.clearTimeout(kitoTapTimer.current), []);
  // kitomail (r6b): closed upright on the phone, iOS takes the status bar's colour from the page
  // again - after turning the phone with the preview open it kept the preview's black.
  useEffect(() => () => kitoNudgeStatusBar(), []);
  const button = ({ id, label, icon: Icon, onClick, disabled, testId }: PreviewAction) => (
    <IconButton key={id} label={label} onClick={onClick} disabled={disabled} data-testid={testId}>
      <Icon />
    </IconButton>
  );
  const close = (
    <IconButton label={t("close_preview")} onClick={onClose} className="shrink-0" data-kito-preview-btn="">
      <X />
    </IconButton>
  );

  // kitomail (r4n, 13.12.2026): in the preview on the phone a swipe that starts at the
  // screen's edge turns pictures like any other, instead of being iOS's Back (which closed the
  // preview) or Forward. The preview closes with ✕. Touches near the edge are kept from iOS;
  // the picture still gets its pointer events.
  useEffect(() => {
    const onTouch = (e: TouchEvent) => {
      const x = e.touches[0]?.clientX;
      if (x === undefined) return;
      if (x < KITO_EDGE_PX || x > window.innerWidth - KITO_EDGE_PX) e.preventDefault();
    };
    document.addEventListener("touchstart", onTouch, { passive: false, capture: true });
    return () => document.removeEventListener("touchstart", onTouch, { capture: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // A dialog opened from the preview (Import to a mail folder…) sits on top
        // and closes first; the preview stays.
        const target = e.target instanceof Element ? e.target : null;
        const above = target?.closest('[role="dialog"], [role="alertdialog"]');
        if (above && shellRef.current && !shellRef.current.contains(above)) return;
        e.stopPropagation();
        onClose();
        return;
      }
    };
    // The arrows after the content's own keys: a zoomed image pans with them
    // and takes the key (preventDefault), the frame goes to the next file.
    const onArrow = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !neighbours || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      const rtl = document.dir === "rtl";
      const forward = rtl ? "ArrowLeft" : "ArrowRight";
      const back = rtl ? "ArrowRight" : "ArrowLeft";
      if (e.key === forward && neighbours.next) {
        e.preventDefault();
        neighbours.onGo(neighbours.next);
      } else if (e.key === back && neighbours.previous) {
        e.preventDefault();
        neighbours.onGo(neighbours.previous);
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener("keydown", onArrow);
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener("keydown", onArrow);
    };
  }, [onClose, neighbours, shellRef]);

  return (
    <div
      ref={shellRef}
      role="dialog"
      aria-modal="true"
      aria-label={name}
      aria-describedby={source ? sourceId : undefined}
      className={`fixed inset-0 ${layerClass} flex flex-col bg-black/80`}
      data-kito-preview=""
      data-kito-quer-bars={kitoQuer ? (kitoBars ? "on" : "off") : undefined}
      onClick={kitoQuer ? kitoQuerBars.tap : closeFromBackdrop}
    >
      {/* Full-screen under `viewport-fit=cover`: the bar pads itself out of
          the iOS status bar (#936). The insets are physical, so pl/pr. */}
      <div
        data-window-top-row=""
        className="flex items-center justify-between gap-2 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] pt-[calc(0.75rem+var(--app-top-inset))] pb-3 bg-background/90 backdrop-blur border-b border-border"
        onClick={(e) => e.stopPropagation()}
      >
        {source ? (
          <div className="min-w-0">
            <h3 className="text-sm font-medium truncate" title={name}>{name}</h3>
            <p id={sourceId} className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground" data-preview-source="">
              <Puzzle className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
              <span className="truncate">{source}</span>
            </p>
          </div>
        ) : (
          <h3 className="text-sm font-medium truncate" title={name}>{name}</h3>
        )}
        <div className="flex items-center gap-1 shrink-0 ms-auto">
          {onDownload && (
            <IconButton label={t("download")} onClick={onDownload} data-kito-preview-btn="">
              <Download />
            </IconButton>
          )}
        </div>
        {close}
      </div>
      <KitoPreviewBarContext.Provider value={kitoSlot}>
        <KitoQuerBarsContext.Provider value={kitoQuer ? kitoQuerBars : null}>
          {children}
        </KitoQuerBarsContext.Provider>
      </KitoPreviewBarContext.Provider>
      {/* r5x: on its side only photos have the bar (‹ › to the other photos); a PDF, a text, a
          video or a file without a preview is shown alone (18.12.2026, variant A). */}
      {(!kitoQuer || neighbours) && (
        <div data-kito-preview-bar="" data-testid="kito-preview-bar" onClick={(e) => e.stopPropagation()}>
          {neighbours && (
            <IconButton label={t("previous_file")} disabled={!neighbours.previous} onClick={() => neighbours.previous && neighbours.onGo(neighbours.previous)}>
              <ChevronLeft />
            </IconButton>
          )}
          <span ref={setKitoSlot} data-kito-preview-slot="" className="contents" />
          {tools}
          {menuActions.map(button)}
          {neighbours && (
            <IconButton label={t("next_file")} disabled={!neighbours.next} onClick={() => neighbours.next && neighbours.onGo(neighbours.next)}>
              <ChevronRight />
            </IconButton>
          )}
        </div>
      )}
    </div>
  );
}
