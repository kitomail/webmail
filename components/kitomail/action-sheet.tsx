"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { kitoSheetCloseMs, useKitoPhone } from "@/hooks/use-kito-phone";
import { useKitoStep } from "@/hooks/use-kito-step";
import { Check } from "@/components/icons";

export interface KitoSheetAction {
  label: string;
  onSelect: () => void;
  /** Something that can't be undone: drawn in red, and the focus starts on Cancel. */
  destructive?: boolean;
  /** kitomail: the current choice in a pick-one sheet (Ansicht wählen): a check mark on the right. */
  checked?: boolean;
}

interface KitoActionSheetProps {
  isOpen: boolean;
  /** Cancel, Escape and a tap on the dimmed page behind. */
  onClose: () => void;
  title?: string;
  message?: string;
  /** Shown under the message, e.g. exactly what confirming will send. */
  details?: ReactNode;
  actions: KitoSheetAction[];
  cancelText: string;
  role?: "alertdialog" | "dialog";
  testId?: string;
}

/**
 * kitomail: the phone's action sheet, as in iOS Mail (Style Guide "Rückfrage").
 * Two cards at the bottom: the question and its actions, then Cancel on its own.
 * Only the structure lives here; sizes and colours come from kitomail.css
 * (`[data-kito-action-sheet]`).
 */
export function KitoActionSheet({
  isOpen,
  onClose,
  title,
  message,
  details,
  actions,
  cancelText,
  role = "alertdialog",
  testId,
}: KitoActionSheetProps) {
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  // Enter says yes, except to something that can't be undone: there the focus starts on Cancel.
  const risky = actions.some((a) => a.destructive);
  const panelRef = useFocusTrap({
    isActive: isOpen,
    onEscape: () => leave(onClose),
    initialFocus: () => (risky ? cancelRef.current : firstRef.current) ?? cancelRef.current,
  });
  // A press that started on the backdrop, so a drag released outside doesn't count.
  const pressedOnBackdrop = useRef(false);
  // The sheet slides down (data-closing, kitomail.css) before the answer is given.
  const [closing, setClosing] = useState(false);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // r8h: one step for Back, which answers Cancel.
  const phone = useKitoPhone();
  useKitoStep({ levels: isOpen && phone && !closing ? 1 : 0, onBack: () => { if (!leaveTimer.current) onClose(); } });
  useEffect(() => { if (isOpen) setClosing(false); }, [isOpen]);
  useEffect(() => () => clearTimeout(leaveTimer.current ?? undefined), []);
  const leave = (then: () => void) => {
    if (leaveTimer.current) return;
    const ms = kitoSheetCloseMs();
    if (ms === 0) { then(); return; }
    setClosing(true);
    leaveTimer.current = setTimeout(() => { leaveTimer.current = null; then(); }, ms);
  };

  if (!isOpen || typeof document === "undefined") return null;
  const hasHead = !!(title || message || details);

  return createPortal(
    <div
      data-kito-action-backdrop=""
      data-closing={closing ? "" : undefined}
      className="fixed inset-0 z-[70] flex flex-col justify-end"
      onMouseDown={(e) => {
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedOnBackdrop.current) leave(onClose);
        pressedOnBackdrop.current = false;
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={message ? messageId : undefined}
        data-kito-action-sheet=""
        data-closing={closing ? "" : undefined}
        data-testid={testId}
        className="flex flex-col outline-none"
        tabIndex={-1}
      >
        <div data-kito-action-card="">
          {hasHead && (
            <div data-kito-action-head="">
              {title && <h2 id={titleId} data-kito-action-title="">{title}</h2>}
              {message && <p id={messageId} data-kito-action-message="">{message}</p>}
              {details != null && <div data-kito-action-details="">{details}</div>}
            </div>
          )}
          {actions.map((action, i) => (
            <button
              key={`${i}-${action.label}`}
              ref={i === 0 ? firstRef : undefined}
              type="button"
              data-kito-action=""
              data-kito-destructive={action.destructive ? "" : undefined}
              data-kito-checked={action.checked ? "" : undefined}
              aria-current={action.checked ? "true" : undefined}
              onClick={() => leave(action.onSelect)}
            >
              {action.label}
              {action.checked && <Check aria-hidden="true" data-kito-action-check="" />}
            </button>
          ))}
        </div>
        <div data-kito-action-card="">
          <button ref={cancelRef} type="button" data-kito-action-cancel="" onClick={() => leave(onClose)}>
            {cancelText}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
