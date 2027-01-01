/**
 * kitomail (Mizu, phone): the subject wanders from above the message into the
 * reader's top bar while the message scrolls (Style Guide R3, r4q).
 *
 * The distance is how far the message has to scroll for the subject to reach
 * the bar. A message too short to scroll that far keeps its subject in place
 * (variant A); a scroll that stops halfway settles at the nearer end
 * (variant B). One text makes the whole way (r4r): it grows smaller, moves to
 * the middle and arrives where the bar's title sits; a second line fades.
 */

/** Below this the subject has hardly anywhere to go: no wandering. */
export const KITO_SUBJECT_WANDER_MIN = 16;

/** How far along its way the subject is, 0 (above the message) to 1 (in the bar). */
export function subjectWanderProgress(scrollTop: number, distance: number): number {
  if (!(distance > 0)) return 0;
  const p = scrollTop / distance;
  return p <= 0 ? 0 : p >= 1 ? 1 : p;
}

/** Whether the message scrolls far enough to take the subject all the way. */
export function canSubjectWander(maxScroll: number, distance: number): boolean {
  return distance >= KITO_SUBJECT_WANDER_MIN && maxScroll >= distance;
}

/**
 * Where a scroll that stopped on the subject's way should settle: back to the
 * top or on to the bar, whichever is nearer. Null when it stopped at an end or
 * past the way, where nothing needs to move.
 */
export function subjectWanderSnapTarget(scrollTop: number, distance: number): number | null {
  if (!(distance > 0)) return null;
  if (scrollTop <= 0.5 || scrollTop >= distance - 0.5) return null;
  return scrollTop < distance / 2 ? 0 : distance;
}

/** Between a and b, t of the way (0 to 1). */
export function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface SubjectWanderStep {
  /** How far size, place and width have gone, eased in and out (0 to 1). */
  move: number;
  /** How much of the lines below the first still shows (1 to 0). */
  rest: number;
  /** In the bar: one line, cut with an ellipsis where it is too long. */
  arrived: boolean;
}

/** What the subject looks like at a point of its way (r4r, 15.12.2026). */
export function subjectWanderStep(progress: number): SubjectWanderStep {
  const p = progress <= 0 ? 0 : progress >= 1 ? 1 : progress;
  const move = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
  const fade = (p - 0.25) / 0.6;
  const rest = 1 - (fade <= 0 ? 0 : fade >= 1 ? 1 : fade);
  return { move, rest, arrived: p >= 0.999 };
}
