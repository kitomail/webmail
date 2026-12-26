/**
 * kitomail (r8a, 26.12.2026): where the month was left for one of its days. The way back finds the
 * same place, with the bars as they were. Any other way out of the day forgets it.
 */
export interface KitoCalPlace {
  /** The month at the head and how far the list was scrolled from its start (px). */
  month: string;
  offset: number;
  /** The months that were on screen: the way back from a day in another one goes there instead. */
  shown: string[];
  /** The bars were away. */
  away: boolean;
  form: string;
}

let place: KitoCalPlace | null = null;

export function keepKitoCalPlace(next: KitoCalPlace | null): void {
  place = next;
}

export function takeKitoCalPlace(): KitoCalPlace | null {
  const kept = place;
  place = null;
  return kept;
}
