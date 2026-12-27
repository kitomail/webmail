/**
 * kitomail (r8a, 26.12.2026): where the month was left for one of its days. The way back finds the
 * same place, with the bars as they were. Any other way out of the day forgets it.
 */
export interface KitoCalPlace {
  /** r8j: whose place it is: a form of the month, or the agenda. */
  view: "titles" | "list" | "year" | "agenda";
  /** The month at the head (in the agenda of the day there) and how far the list was scrolled from its start (px). */
  month: string;
  offset: number;
  /** The months that were on screen: the way back from a day in another one goes there instead. */
  shown: string[];
  /** The bars were away. */
  away: boolean;
  /**
   * r8j: the view goes to this day (yyyy-MM-dd) in any case: Back from Mail or another area, where
   * it is drawn once before it hears of the picked day, and always in the agenda.
   */
  exact?: string;
}

let place: KitoCalPlace | null = null;
let placeLeft: KitoCalPlace | null = null;

export function keepKitoCalPlace(next: KitoCalPlace | null): void {
  place = next;
}

/** Taken once, by the view it belongs to. */
export function takeKitoCalPlace(view: KitoCalPlace["view"]): KitoCalPlace | null {
  if (place?.view !== view) return null;
  const kept = place;
  place = null;
  return kept;
}

/** r8i: where the month was as it went, whatever came after it (use-kito-cal-steps.ts keeps that for Back). */
export function leaveKitoCalPlace(last: KitoCalPlace): void {
  placeLeft = last;
}

export function takeKitoCalPlaceLeft(view: KitoCalPlace["view"] | null): KitoCalPlace | null {
  const kept = placeLeft;
  placeLeft = null;
  return kept?.view === view ? kept : null;
}

/**
 * r8j (27.12.2026): the month on screen in one form of the month, for the form picked next. Without
 * one a form starts with the picked day. Back clears it, so that a form is found as it was left and
 * not at the month seen last.
 */
export const kitoCalFormMonth: { current: Date | null } = { current: null };
