"use client";

import { createContext, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight, Download, Puzzle, X } from "@/components/icons";
import { IconButton } from "@/components/ui/icon-button";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { useCloseBesideControls } from "@/hooks/use-close-beside-controls";
import { isKitoPhone, useKitoPhone } from "@/hooks/use-kito-phone";
import { kitoNudgeStatusBar } from "@/lib/kito-status-bar";
import { KITO_QUER_TAP_MS, KitoQuerBarsContext, useKitoQuer, type KitoQuerBars } from "@/hooks/use-kito-quer";

/**
 * kitomail (13.12.2026): on the phone the preview's tools float at the bottom in one glass
 * bar, as the reader's: ‹, the content's own tools (zoom, rotate), the header's extra buttons
 * (Print, Open in new tab), ›. The content renders its tools into this element (a portal).
 */
export const KitoPreviewBarContext = createContext<HTMLElement | null>(null);

export interface PreviewNeighbours {
  /** The previous and next previewable file of the folder, if any. */
  previous?: string | null;
  next?: string | null;
  onGo: (name: string) => void;
  /**
   * kitomail (r5o, 17.12.2026): how a neighbour shows while it slides in on the phone - a
   * photo as itself, a PDF as its first page, anything else as its icon, name and size.
   */
  peek?: {
    imageUrl?: (name: string) => Promise<string>;
    pdfBlob?: (name: string) => Promise<Blob>;
    size?: (name: string) => number | undefined;
  };
}

/** A backdrop click this soon after the preview opened is part of the click that opened it. */
export const BACKDROP_GRACE_MS = 400;

/**
 * `onClose` for a click on the area around the content. The rest of the
 * click that opened the preview (a double-click's second click, a
 * triple-click) is ignored, so it can't close the preview again (pim-3).
 */
export function useBackdropClose(onClose: () => void): () => void {
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, []);
  return useCallback(() => {
    if (Date.now() - openedAt.current < BACKDROP_GRACE_MS) return;
    onClose();
  }, [onClose]);
}

interface PreviewShellProps {
  name: string;
  onClose: () => void;
  /** Left out: no download button (a device policy turned downloads off). */
  onDownload?: () => void;
  /** Extra header buttons before Download (e.g. "Open in new tab"). */
  actions?: ReactNode;
  neighbours?: PreviewNeighbours;
  /** Click on the dark area around the content closes the preview. */
  closeOnBackdrop?: boolean;
  /**
   * Who opened the file, when it wasn't the user ("Opened by the plugin X"):
   * a line of its own under the name, which stays on one line, so a long name
   * can't push it out of view.
   */
  source?: string;
  /**
   * `over-dialogs`: a file a plugin opened from its own dialog (api.ui.openFile)
   * shows over that dialog, which stays open under it. Left out: the page's
   * previews (attachments, Files), at `z-50`.
   */
  layer?: PreviewLayer;
  children: ReactNode;
}

export type PreviewLayer = "page" | "over-dialogs";

// Over plugin dialogs: the z-index of a plugin dialog and its popover
// (plugin-dialog-host.tsx). PluginFileViewerHost comes after PluginDialogHost
// in the layout, so at the same z-index the preview is painted over them. Not
// higher: what sits at z-[100001] stays over the preview, the lock screen, the
// session timeout dialog and a confirm or prompt the plugin opens on top.
const LAYER_CLASS: Record<PreviewLayer, string> = { page: "z-50", "over-dialogs": "z-[100000]" };

/**
 * The one frame both file previews use (images and everything else): the
 * same dim backdrop, a header with the name, Download and Close, ←/→ to the
 * previous and next file of the folder, Escape to close.
 */
export function PreviewShell({ name, onClose, onDownload, actions, neighbours, closeOnBackdrop = true, source, layer = "page", children }: PreviewShellProps) {
  const t = useTranslations("files");
  const sourceId = useId();
  const closeFromBackdrop = useBackdropClose(onClose);
  // Tab stays in the preview and the focus goes back to the file that was
  // opened when it closes. Escape is the listener below.
  const shellRef = useFocusTrap({ isActive: true, restoreFocus: true });
  // Its own close goes to the bar's start when the window's close is at its end.
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const closeFirst = useCloseBesideControls(bar);
  const kitoPhone = useKitoPhone();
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
  useEffect(() => () => { if (isKitoPhone()) kitoNudgeStatusBar(); }, []);
  const close = (
    <IconButton label={t("close_preview")} onClick={onClose} className="shrink-0" data-kito-preview-btn={kitoPhone ? "" : undefined}>
      <X />
    </IconButton>
  );

  // kitomail (r4n, 13.12.2026): in the preview on the phone a swipe that starts at the
  // screen's edge turns pictures like any other, instead of being iOS's Back (which closed the
  // preview) or Forward. The preview closes with ✕. Touches near the edge are kept from iOS;
  // the picture still gets its pointer events.
  useEffect(() => {
    if (!kitoPhone) return;
    const onTouch = (e: TouchEvent) => {
      const x = e.touches[0]?.clientX;
      if (x === undefined) return;
      if (x < KITO_EDGE_PX || x > window.innerWidth - KITO_EDGE_PX) e.preventDefault();
    };
    document.addEventListener("touchstart", onTouch, { passive: false, capture: true });
    return () => document.removeEventListener("touchstart", onTouch, { capture: true });
  }, [kitoPhone]);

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
      className={`fixed inset-0 ${LAYER_CLASS[layer]} flex flex-col bg-black/80`}
      data-kito-preview={kitoPhone ? "" : undefined}
      data-kito-quer-bars={kitoQuer ? (kitoBars ? "on" : "off") : undefined}
      onClick={kitoQuer ? kitoQuerBars.tap : closeOnBackdrop ? closeFromBackdrop : undefined}
    >
      {/* Full-screen under `viewport-fit=cover`: the bar pads itself out of
          the iOS status bar (#936). The insets are physical, so pl/pr. */}
      <div
        ref={setBar}
        data-window-top-row=""
        className="flex items-center justify-between gap-2 pl-[calc(1rem+env(safe-area-inset-left))] pr-[calc(1rem+env(safe-area-inset-right))] pt-[calc(0.75rem+var(--app-top-inset))] pb-3 bg-background/90 backdrop-blur border-b border-border"
        onClick={(e) => e.stopPropagation()}
      >
        {closeFirst && !kitoPhone && close}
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
          {neighbours && !kitoPhone && (
            <>
              <IconButton label={t("previous_file")} disabled={!neighbours.previous} onClick={() => neighbours.previous && neighbours.onGo(neighbours.previous)}>
                <ChevronLeft />
              </IconButton>
              <IconButton label={t("next_file")} disabled={!neighbours.next} onClick={() => neighbours.next && neighbours.onGo(neighbours.next)}>
                <ChevronRight />
              </IconButton>
            </>
          )}
          {!kitoPhone && actions}
          {onDownload && (
            <IconButton label={t("download")} onClick={onDownload} data-kito-preview-btn={kitoPhone ? "" : undefined}>
              <Download />
            </IconButton>
          )}
        </div>
        {(!closeFirst || kitoPhone) && close}
      </div>
      <KitoPreviewBarContext.Provider value={kitoPhone ? kitoSlot : null}>
        <KitoQuerBarsContext.Provider value={kitoQuer ? kitoQuerBars : null}>
          {children}
        </KitoQuerBarsContext.Provider>
      </KitoPreviewBarContext.Provider>
      {/* r5x: on its side only photos have the bar (‹ › to the other photos); a PDF, a text, a
          video or a file without a preview is shown alone (18.12.2026, variant A). */}
      {kitoPhone && (!kitoQuer || neighbours) && (
        <div data-kito-preview-bar="" data-testid="kito-preview-bar" onClick={(e) => e.stopPropagation()}>
          {neighbours && (
            <IconButton label={t("previous_file")} disabled={!neighbours.previous} onClick={() => neighbours.previous && neighbours.onGo(neighbours.previous)}>
              <ChevronLeft />
            </IconButton>
          )}
          <span ref={setKitoSlot} data-kito-preview-slot="" className="contents" />
          {actions}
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

/** kitomail (r4n): how wide the strip at each screen edge is where iOS starts its Back / Forward swipe. */
const KITO_EDGE_PX = 30;
