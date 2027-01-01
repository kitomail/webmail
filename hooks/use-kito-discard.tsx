"use client";

import { useCallback, useRef, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useConfirmDialog } from "@/hooks/use-confirm-dialog";

/**
 * kitomail (30.12.2026): on the phone a calendar form with changes asks before it drops them, as
 * before (Style Guide, Rückfragen). Bulwark closes at once and offers Undo in a toast, which the
 * phone's notices don't have.
 */
export function useKitoDiscard(isDirty: boolean): { whenDiscarded: (then: () => void) => void; dialog: ReactNode } {
  const t = useTranslations("calendar");
  const { dialogProps, confirm } = useConfirmDialog();
  const asking = useRef(false);
  const whenDiscarded = useCallback((then: () => void) => {
    if (!isDirty) { then(); return; }
    if (asking.current) return;
    asking.current = true;
    void confirm({
      title: t("discard.title"),
      message: t("discard.message"),
      confirmText: t("discard.confirm"),
      cancelText: t("discard.keep"),
      variant: "destructive",
    }).then((ok) => {
      asking.current = false;
      if (ok) then();
    });
  }, [isDirty, confirm, t]);
  return { whenDiscarded, dialog: <ConfirmDialog {...dialogProps} /> };
}
