"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Check, X } from "@/components/icons";
import { KitoSheetPageContext, type KitoSheetPage, type KitoSheetPageApi } from "@/components/ui/kito-sheet-page";
import { isKitoPhone, kitoSheetCloseMs, useKitoPhone } from "@/hooks/use-kito-phone";
import { useKitoStep } from "@/hooks/use-kito-step";
import type { Email } from "@/lib/jmap/types";
import { clearKitoReturn, peekKitoReturn } from "@/lib/kito-return";
import type { MessageSubmenuKey } from "./message-actions";
import type { ReaderPhoneMorePanelProps } from "./reader-phone-actions";
import { ReaderMorePanelBody } from "./reader-more-menu";

/**
 * kitomail: the reader's ⋯ on a phone. A sheet in cards like every other menu, its submenus as
 * pages of the sheet, in place of Bulwark's panel from the side.
 */

/** On the phone the sheet slides down (data-closing, kitomail.css) before it goes; elsewhere it goes at once. */
export function useKitoSheetClose(closeNow: () => void) {
  const [closing, setClosing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => clearTimeout(timer.current ?? undefined), []);
  const closeAtOnce = useCallback(() => {
    closeNow();
    setClosing(false);
  }, [closeNow]);
  const close = useCallback(() => {
    const ms = isKitoPhone() ? kitoSheetCloseMs() : 0;
    if (ms === 0) { closeAtOnce(); return; }
    if (timer.current) return;
    setClosing(true);
    timer.current = setTimeout(() => { timer.current = null; closeAtOnce(); }, ms);
  }, [closeAtOnce]);
  return { closing, close, closeAtOnce };
}

/** The sheet's form page (e.g. "New tag"), its step for Back, and the way back from the settings. */
export function useKitoReaderSheet({ email, moreMenuOpen, setMoreMenuOpen, moreMenuSub, setMoreMenuSub, leaveMoreMenuSub, closing, closeAtOnce }: {
  email: Email | null;
  moreMenuOpen: boolean;
  setMoreMenuOpen: (open: boolean) => void;
  moreMenuSub: MessageSubmenuKey | null;
  setMoreMenuSub: (sub: MessageSubmenuKey | null) => void;
  leaveMoreMenuSub: () => void;
  closing: boolean;
  closeAtOnce: () => void;
}) {
  const phone = useKitoPhone();
  // A form page in the sheet sets its own head.
  const [formPage, setFormPage] = useState<KitoSheetPage | null>(null);
  const formPageApi = useMemo<KitoSheetPageApi>(() => ({ set: setFormPage }), []);
  useEffect(() => { if (!moreMenuOpen || !moreMenuSub) setFormPage(null); }, [moreMenuOpen, moreMenuSub]);
  // Back from settings (Rules › Manage rules): the sheet opens again on the page it was on.
  useEffect(() => {
    const back = peekKitoReturn();
    if (!back || !email || back.emailId !== email.id) return;
    clearKitoReturn();
    setMoreMenuOpen(true);
    if (back.sub === 'rules') setMoreMenuSub('rules');
  }, [email, setMoreMenuOpen, setMoreMenuSub]);
  // r8h: the sheet is one step for Back, each page in it one more.
  useKitoStep({
    levels: phone && moreMenuOpen && !closing ? 1 + (moreMenuSub ? 1 : 0) + (formPage ? 1 : 0) : 0,
    onBack: () => {
      if (formPage) formPage.onBack();
      else if (moreMenuSub) leaveMoreMenuSub();
      else closeAtOnce();
    },
  });
  return { phone, closing, formPage, formPageApi };
}

export type KitoReaderSheetState = ReturnType<typeof useKitoReaderSheet>;

export function KitoReaderSheet({ panel: p, sheet }: { panel: ReaderPhoneMorePanelProps; sheet: KitoReaderSheetState }): ReactNode {
  const { t, tCommon, tContextMenu, email, moreMenuSub: sub, closeMoreMenu, conversationSize } = p;
  const { closing, formPage, formPageApi } = sheet;
  if (p.isScheduled || !p.moreMenuOpen || typeof document === 'undefined') return null;
  const title = sub === 'move' ? t('move_to')
    : sub === 'tag' ? t('tag')
    : sub === 'rules' ? tContextMenu('rules.title')
    : sub === 'copy_to_account' ? tContextMenu('copy_to')
    : t('more_actions');
  const back = p.tSidebar('mobile.go_back');
  const body = (
    <ReaderMorePanelBody
      cards={!sub}
      conversationSize={sub ? undefined : conversationSize}
      options={p.readerActionOptions}
      sub={sub}
      openSub={p.setMoreMenuSub}
      close={closeMoreMenu}
      entryRefs={p.moreEntryRefs}
      moveModel={p.moveModel}
      onMoveToMailbox={p.onMoveToMailbox}
      currentTagIds={p.currentTagIds}
      sortedTagIds={p.sortedTagIds}
      tagScope={p.tagScope}
      onToggleTag={(tagId) => p.onSetTag?.(email.id, tagId)}
      rulesTarget={p.rulesAvailability === 'available' ? p.rulesTarget ?? null : null}
      pluginContext={p.readerActionContext}
      pluginTarget={p.readerActionTarget}
    />
  );
  return createPortal(
    <>
      <div aria-hidden="true" data-kito-sheet-backdrop="" data-no-pull-refresh="" data-closing={closing ? "" : undefined} className="fixed inset-0 z-50" onClick={closeMoreMenu} />
      <div
        ref={p.mobileMoreRef}
        onKeyDown={p.handleMobileMoreKeyDown}
        id={p.moreMenuId}
        role="menu"
        aria-label={title}
        tabIndex={-1}
        data-kito-sheet=""
        data-kito-reader-sheet=""
        data-no-pull-refresh=""
        data-closing={closing ? "" : undefined}
        className="fixed inset-x-0 bottom-0 z-50 flex flex-col outline-none"
      >
        {formPage ? (
          <div data-kito-sheet-head="" data-kito-sheet-form="">
            <button type="button" onClick={formPage.onBack} aria-label={back} data-kito-sheet-back="">
              <ArrowLeft className="w-6 h-6" aria-hidden="true" />
            </button>
            <span data-kito-sheet-title="">{formPage.title}</span>
            <button
              type="button"
              // Keeps the name field focused: a blur would close the keyboard
              // and move the sheet before the tap lands.
              onMouseDown={(e) => e.preventDefault()}
              onClick={formPage.confirm.onConfirm}
              disabled={formPage.confirm.disabled}
              aria-label={formPage.confirm.label}
              data-kito-sheet-save=""
            >
              <Check className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div data-kito-sheet-head="">
            {sub && (
              <button type="button" ref={p.mobileSubBackRef} onClick={p.leaveMoreMenuSub} aria-label={back} data-kito-sheet-back="">
                <ArrowLeft className="w-6 h-6" aria-hidden="true" />
              </button>
            )}
            <span data-kito-sheet-title="">{title}</span>
            <button type="button" onClick={closeMoreMenu} aria-label={tCommon('close')} data-kito-sheet-close="" data-testid="more-panel-close">
              <X className="w-6 h-6" aria-hidden="true" />
            </button>
          </div>
        )}
        <div ref={p.mobileSubListRef} className="flex-1 min-h-0 overflow-y-auto" data-menu-scroll="" data-kito-sheet-body="" data-kito-sheet-cards={sub ? undefined : ""}>
          {sub ? (
            <div data-kito-sheet-page="">
              <KitoSheetPageContext.Provider value={formPageApi}>{body}</KitoSheetPageContext.Provider>
            </div>
          ) : body}
        </div>
      </div>
    </>,
    document.body,
  );
}
