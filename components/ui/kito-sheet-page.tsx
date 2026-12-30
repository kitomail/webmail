"use client";

import { createContext, useContext } from "react";

/**
 * kitomail: a page inside a phone sheet that brings its own head - a form
 * page such as "New tag": ← goes back to the list, the title names the page,
 * the round ✓ on the right saves. The sheet draws the head; the page only
 * describes it. Pages set it while they are shown and clear it (null) when
 * they leave.
 */
export interface KitoSheetPage {
  title: string;
  onBack: () => void;
  confirm: { label: string; disabled: boolean; onConfirm: () => void };
}

export interface KitoSheetPageApi {
  set: (page: KitoSheetPage | null) => void;
}

export const KitoSheetPageContext = createContext<KitoSheetPageApi | null>(null);

/** Null outside a phone sheet: the page then stays inline, as on the desktop. */
export function useKitoSheetPage(): KitoSheetPageApi | null {
  return useContext(KitoSheetPageContext);
}
