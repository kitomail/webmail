"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail (r8a, 26.12.2026): what the phone's month shows - titles (from the start), or a small
 * month over the picked day's list. Picked in the view menu. For Bulwark both are the view "month";
 * which one is kept on this device only (localStorage), like the switches for the bars: the form
 * exists only on the phone. A form that is gone (dots, until r8e) shows titles.
 */
export type KitoMonthForm = "titles" | "list";
export const KITO_MONTH_FORMS: readonly KitoMonthForm[] = ["titles", "list"];

const KEY = "kito-cal-month";
const EVENT = "kito-cal-month-change";

export function readKitoMonthForm(): KitoMonthForm {
  try {
    const kept = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return KITO_MONTH_FORMS.find((form) => form === kept) ?? "titles";
  } catch {
    return "titles";
  }
}

export function setKitoMonthForm(form: KitoMonthForm): void {
  try {
    localStorage.setItem(KEY, form);
  } catch {
    // No storage (blocked, full): the choice can't be kept.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useKitoMonthForm(): KitoMonthForm {
  return useSyncExternalStore(subscribe, readKitoMonthForm, () => "titles");
}
