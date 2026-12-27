"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail (r8a, 26.12.2026): what the phone's month shows - titles (from the start), or a small
 * month over the picked day's list. Picked in the view menu. For Bulwark both are the view "month";
 * which one is kept on this device only (localStorage), like the switches for the bars: the form
 * exists only on the phone. A form that is gone (dots, until r8e) shows titles.
 *
 * r8j (27.12.2026): the year is a third one. As a day it is a look at something, not what the
 * calendar starts with next time: it is not kept, and leaving the month leaves it.
 */
export type KitoMonthForm = "year" | "titles" | "list";
/** In the order of the view menu. */
export const KITO_MONTH_FORMS: readonly KitoMonthForm[] = ["year", "titles", "list"];

const KEY = "kito-cal-month";
const EVENT = "kito-cal-month-change";

let year = false;

function keptForm(): KitoMonthForm {
  try {
    const kept = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return kept === "list" ? kept : "titles";
  } catch {
    return "titles";
  }
}

export function readKitoMonthForm(): KitoMonthForm {
  return year ? "year" : keptForm();
}

export function setKitoMonthForm(form: KitoMonthForm): void {
  year = form === "year";
  try {
    if (!year) localStorage.setItem(KEY, form);
  } catch {
    // No storage (blocked, full): the choice can't be kept.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** From the year to the month in the form it was last picked in. */
export function leaveKitoYear(): void {
  if (year) setKitoMonthForm(keptForm());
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
