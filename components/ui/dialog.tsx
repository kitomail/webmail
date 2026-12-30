"use client";

import { useEffect, useId, useRef, useState, type ReactNode, type RefObject, type FormEvent } from "react";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { useKitoStep } from "@/hooks/use-kito-step";
import { kitoClosedBySwipe } from "@/lib/kito-steps";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { IconButton } from "@/components/ui/icon-button";
import { ArrowLeft, Check, X } from "@/components/icons";
import { DialogSurfacePortal, InDialogContext, useDialogSurface, useDialogSurfaceContext } from "@/components/ui/dialog-surface";
import { cn } from "@/lib/cn";
import { KitoPageTitleProvider } from "@/components/kitomail/kito-page-title";

export type DialogSize = "sm" | "md" | "lg" | "full-on-phone";

export interface DialogProps {
  isOpen: boolean;
  /** Called by Escape, the close X and an outside click. Ask about unsaved input here (R5). */
  onClose: () => void;
  title: ReactNode;
  /** One line under the title; becomes the dialog's description. */
  description?: ReactNode;
  /** The body, under the title and description. */
  children?: ReactNode;
  /** The buttons: Cancel (outline) first, then the primary. Laid out at the end. */
  footer?: ReactNode;
  /** `alertdialog` for confirmations. */
  role?: "dialog" | "alertdialog";
  /** sm 384px, md 448px (default), lg 672px; full-on-phone fills a phone screen and is lg above. */
  size?: DialogSize;
  /** Drawn before the title, e.g. the warning icon of a destructive confirm. */
  icon?: ReactNode;
  /** The close X at the top end. Default true. */
  showClose?: boolean;
  /** Ignore clicks outside, e.g. while the dialog holds unsaved input. */
  preventOutsideClose?: boolean;
  /** Same as preventOutsideClose: the dialog holds unsaved input. */
  dirty?: boolean;
  /** Where the focus goes on open. Default: the first field, else the first control. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Wraps body and footer in a form, so Enter in a field submits. */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  /** Extra classes for the panel. */
  className?: string;
  /** Extra classes for the body. */
  bodyClassName?: string;
  /** Test hook on the panel. */
  testId?: string;
  /**
   * Stay over the page in the desktop app instead of opening a window of its own. For
   * what can't work in another window; say why where it's set.
   */
  inPage?: boolean;
  /**
   * kitomail: on a phone the sheet's header is a form's (Style Guide "Formular-Blatt"):
   * X on the left cancels (onClose), the check mark on the right saves - onSave, else the
   * form's submit (onSubmit). The footer is then not shown on a phone.
   */
  sheetSave?: { onSave?: () => void; disabled?: boolean; label?: string; /** kitomail: the check mark confirms something dangerous: #DC2626. */ danger?: boolean; /** kitomail: no X: the sheet shows a result, the check mark is the only way on. */ noCancel?: boolean };
  /**
   * kitomail: on a phone the sheet is a sub-page (Style Guide "Untermenü"): the arrow on the
   * left goes back one level (onBack), the X on the right closes everything (onCloseAll, else
   * onClose). With sheetSave (a form one level down, e.g. New calendar from My calendars) the
   * arrow takes the X's place on the left and the check mark stays on the right.
   */
  sheetBack?: { onBack: () => void; label: string; onCloseAll?: () => void };
  /**
   * kitomail: on a phone a sheet that shows something (Style Guide "Termin-Ansicht"): X on the
   * left closes (onClose), the title, the actions on the right (e.g. ⋮ and the pencil that
   * edits); a small line under the head comes from `description`.
   */
  sheetView?: { actions?: ReactNode };
  /**
   * kitomail: on a phone, round buttons in a menu sheet's header just before the X on the
   * right (e.g. Copy in "E-Mail-Quelltext"). Not with sheetSave.
   */
  sheetActions?: ReactNode;
  /** kitomail (r8h): false where the host keeps the step for Back itself (a settings page). */
  backStep?: boolean;
}

const SIZES: Record<DialogSize, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-2xl",
  "full-on-phone":
    "max-w-2xl max-sm:max-w-none max-sm:h-full max-sm:max-h-none max-sm:rounded-none max-sm:border-0",
};

// A field out of the tab order (the hidden input behind a file drop zone)
// can't take the focus: picking it left the focus on the page behind.
const FIELD_SELECTOR =
  'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([tabindex="-1"]):not(:disabled), textarea:not([tabindex="-1"]):not(:disabled), select:not([tabindex="-1"]):not(:disabled), [contenteditable="true"]';

/**
 * The one dialog shell (R4): a portal on <body> at z-[60] over a dimmed
 * backdrop, labelled by its title, focus moved in and given back, Escape
 * from anywhere inside, outside click closes unless `dirty`.
 *
 * In the desktop app it is a window of its own instead (dialog-surface.tsx): the same
 * card, drawn by the same tree into a frameless window modal to the one it was opened
 * from. Its header moves the window. Alt+F4 closes it as Escape does.
 *
 * ```tsx
 * <Dialog isOpen={open} onClose={close} title={t("rename")}
 *   footer={<><Button variant="outline" onClick={close}>{t("cancel")}</Button><Button onClick={save}>{t("save")}</Button></>}>
 *   <Input ... />
 * </Dialog>
 * ```
 */
export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  role = "dialog",
  size = "md",
  icon,
  showClose = true,
  preventOutsideClose = false,
  dirty = false,
  initialFocus,
  onSubmit,
  className,
  bodyClassName,
  testId,
  inPage = false,
  sheetSave,
  sheetBack,
  sheetView,
  sheetActions,
  backStep = true,
}: DialogProps) {
  const tCommon = useTranslations("common");
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const parentSurface = useDialogSurfaceContext();
  // kitomail: on a phone the sheet slides down before it goes (data-closing, kitomail.css,
  // 0.25 s), like the menu and action sheets; at once with reduced motion.
  const phoneForClosing = useKitoPhone();
  // kitomail (r8h): the open sheet is one step for Back; a sub-page goes back to its sheet.
  useKitoStep({
    levels: isOpen && phoneForClosing && backStep ? 1 : 0,
    sub: !!sheetBack,
    onBack: () => (sheetBack ? sheetBack.onBack : onClose)(),
  });
  const [closing, setClosing] = useState(false);
  const wasOpen = useRef(isOpen);
  useEffect(() => {
    const was = wasOpen.current;
    wasOpen.current = isOpen;
    if (isOpen) { setClosing(false); return; }
    if (!was || !phoneForClosing || role !== "dialog" || kitoClosedBySwipe()) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    setClosing(true);
    const timer = window.setTimeout(() => setClosing(false), 250);
    return () => window.clearTimeout(timer);
  }, [isOpen, phoneForClosing, role]);
  const shown = isOpen || closing;
  const surface = useDialogSurface(shown, { title: typeof title === "string" ? title : "", onClose, inPage });
  // The focus starts on an explicit target, else the first field, else
  // the first control.
  // kitomail: on a phone a dialog is a sheet from the bottom (Style Guide "Blatt"); a
  // short question (alertdialog) is an action sheet (confirm-dialog.tsx). The window's
  // width decides, not a Pro pane's.
  const phone = useKitoPhone();
  const panelRef = useFocusTrap({
    isActive: isOpen && surface.mode !== "pending",
    openerDocument: parentSurface?.doc,
    onEscape: onClose,
    restoreFocus: true,
    // kitomail: a sheet opens without the keyboard; it comes when a field is tapped.
    initialFocus: () => (phone && role === "dialog" ? panelRef.current : initialFocus?.current ?? panelRef.current?.querySelector<HTMLElement>(FIELD_SELECTOR)),
  });
  // A press that started on the backdrop, so a text selection dragged out of
  // a field and released outside doesn't count as an outside click.
  const pressedOnBackdrop = useRef(false);
  const formId = `${id}-form`;

  if (!shown || typeof document === "undefined" || surface.mode === "pending") return null;
  const inWindow = surface.mode === "window";
  const asSheet = phone && !inWindow && role === "dialog";

  const blockOutside = preventOutsideClose || dirty;

  // In a window of its own the header is where the window is moved from.
  const heading = (
    <div data-dialog-drag="">
      <h2 id={titleId} className={cn("text-lg font-semibold text-foreground", showClose && "pe-8")}>
        {title}
      </h2>
      {description && (
        <p id={descriptionId} className="mt-2 text-sm text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );

  const footerRow = footer && (
    <div data-kito-sheet-foot={asSheet ? "" : undefined} className="flex flex-wrap items-center justify-end gap-3 px-6 pb-6 shrink-0">{footer}</div>
  );

  // With an icon the title, text and body sit in one column beside it (a
  // destructive confirm). Without one, the title stays put while a long
  // body scrolls under it. The spacing is the same either way.
  // kitomail: the sheet's header (Style Guide "Kopf"): title on the left; a menu has the X on
  // the right, a form the X (Cancel) on the left and the check mark (Save) on the right.
  const sheetHead = asSheet && sheetView ? (
    <div data-kito-sheet-head="" data-kito-sheet-view-head="">
      <button type="button" onClick={onClose} aria-label={tCommon("close")} data-kito-sheet-cancel="">
        <X aria-hidden="true" />
      </button>
      <h2 id={titleId} data-kito-sheet-title="">{title}</h2>
      {sheetView.actions}
    </div>
  ) : asSheet && (
    <div data-kito-sheet-head="">
      {sheetBack && (
        <button type="button" onClick={sheetBack.onBack} aria-label={sheetBack.label} data-kito-sheet-back="">
          <ArrowLeft aria-hidden="true" />
        </button>
      )}
      {sheetSave && !sheetSave.noCancel && !sheetBack && (
        <button type="button" onClick={onClose} aria-label={tCommon("cancel")} data-kito-sheet-cancel="">
          <X aria-hidden="true" />
        </button>
      )}
      <h2 id={titleId} data-kito-sheet-title="">{title}</h2>
      {sheetSave ? (
        <button
          type={sheetSave.onSave ? "button" : "submit"}
          form={sheetSave.onSave ? undefined : formId}
          onClick={sheetSave.onSave}
          disabled={sheetSave.disabled}
          aria-label={sheetSave.label ?? tCommon("save")}
          data-kito-sheet-save=""
          data-kito-sheet-danger={sheetSave.danger ? "" : undefined}
        >
          <Check aria-hidden="true" />
        </button>
      ) : (
        <>
          {sheetActions}
          <button type="button" onClick={sheetBack?.onCloseAll ?? onClose} aria-label={tCommon("close")} data-kito-sheet-close="">
            <X aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );

  const body = asSheet ? (
    <>
      {description && (
        <p id={descriptionId} data-kito-sheet-hint="">
          {description}
        </p>
      )}
      <div data-kito-sheet-content="" className={cn("flex-1 min-h-0 overflow-y-auto", bodyClassName)}>
        {children}
      </div>
      {!sheetSave && footerRow}
    </>
  ) : icon ? (
    <>
      <div className={cn("p-6 overflow-y-auto min-h-0", size === "full-on-phone" && "max-sm:flex-1", bodyClassName)}>
        <div className="flex items-start gap-4">
          {icon}
          <div className="flex-1 min-w-0">
            {heading}
            {children}
          </div>
        </div>
      </div>
      {footerRow}
    </>
  ) : (
    <>
      <div className="px-6 pt-6 shrink-0">{heading}</div>
      <div className={cn("px-6 pb-6 overflow-y-auto min-h-0", size === "full-on-phone" && "max-sm:flex-1", bodyClassName)}>
        {children}
      </div>
      {footerRow}
    </>
  );

  const panel = (
    <div
      ref={panelRef}
      role={role}
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      data-testid={testId}
      data-dialog-window={inWindow ? "" : undefined}
      data-kito-dialog-sheet={asSheet ? "" : undefined}
      data-closing={closing ? "" : undefined}
      inert={closing || undefined}
      className={cn(
        asSheet
          ? "relative flex flex-col w-full h-[calc(100dvh-56px)] outline-none animate-in slide-in-from-bottom duration-200"
          : "relative flex flex-col max-h-full bg-background border border-border rounded-lg shadow-xl w-full outline-none animate-in zoom-in-95 duration-200",
        !asSheet && SIZES[size],
        className
      )}
    >
      {/* The strip above the title moves the window too. */}
      {inWindow && <div data-dialog-drag="" aria-hidden="true" className="absolute inset-x-0 top-0 h-6" />}
      {/* Menus opened in it are drawn above it (context-menu.tsx). */}
      {sheetHead}
      <InDialogContext.Provider value={true}>
        {onSubmit ? (
          // React events follow the component tree through the portal: left to
          // bubble, the submit would also reach a form the dialog is rendered in.
          <form
            id={formId}
            onSubmit={(e) => {
              e.stopPropagation();
              onSubmit(e);
            }}
            className="flex flex-col min-h-0 flex-1"
          >
            {/* kitomail: a dialog is its own page; labels inside it are never a repeat of the settings page title. */}
            <KitoPageTitleProvider value={null}>{body}</KitoPageTitleProvider>
          </form>
        ) : (
          body
        )}
      </InDialogContext.Provider>
      {!asSheet && showClose && (
        // Last in the tab order, so the focus starts in the content.
        <IconButton label={tCommon("close")} onClick={onClose} className="absolute top-3 end-3">
          <X className="w-4 h-4" />
        </IconButton>
      )}
    </div>
  );

  // No backdrop: the window behind can't be used while this one is open.
  // In a window of its own: around the card the room for its shadow, transparent, where a
  // click does what a click on the dimmed backdrop does over the page.
  if (surface.mode === "window") {
    return (
      <DialogSurfacePortal surface={surface.surface}>
        <div
          className="fixed inset-0 flex items-center justify-center p-[var(--bulwark-dialog-margin,2.5rem)] pt-[calc(var(--bulwark-dialog-margin,2.5rem)+var(--titlebar-row-height,0px))]"
          data-dialog-margin=""
          onMouseDown={(e) => {
            pressedOnBackdrop.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            const outside = pressedOnBackdrop.current && e.target === e.currentTarget;
            pressedOnBackdrop.current = false;
            if (outside && !blockOutside) onClose();
          }}
        >
          {panel}
        </div>
      </DialogSurfacePortal>
    );
  }

  return createPortal(
    <div
      data-kito-sheet-backdrop={asSheet ? "" : undefined}
      data-closing={closing ? "" : undefined}
      className={cn(
        asSheet
          ? "fixed inset-0 flex items-end justify-center z-[60] animate-in fade-in duration-150"
          : "fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-[60] p-4 pt-[calc(1rem+var(--titlebar-row-height))] animate-in fade-in duration-150",
        !asSheet && size === "full-on-phone" && "max-sm:p-0 max-sm:pt-[var(--titlebar-row-height)]"
      )}
      onMouseDown={(e) => {
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const outside = pressedOnBackdrop.current && e.target === e.currentTarget;
        pressedOnBackdrop.current = false;
        if (outside && !blockOutside && !closing) onClose();
      }}
    >
      {panel}
    </div>,
    parentSurface?.doc.body ?? document.body
  );
}
