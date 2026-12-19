export interface KitoSwipeInput {
  dx: number;
  dy: number;
  elapsedMs: number;
}

/**
 * kitomail (12.12.2026): a movement counts as sideways only within 20° of
 * the horizontal; anything steeper, diagonals included, is up and down.
 */
export const KITO_SIDEWAYS_MAX_DEG = 20;
const SIDEWAYS_SLOPE = Math.tan((KITO_SIDEWAYS_MAX_DEG * Math.PI) / 180);

/** Whether a movement lies within 20° of the horizontal. */
export function isKitoSideways(dx: number, dy: number): boolean {
  return dx !== 0 && Math.abs(dy) <= Math.abs(dx) * SIDEWAYS_SLOPE;
}

/**
 * A page swipe: more than 60 px, within 20° of the horizontal, within 400 ms
 * (Bulwark's month swipe took 1.5×, about 34°, which paged on diagonals).
 * Slow drags, diagonals and circles do not count.
 */
export function isKitoSwipe({ dx, dy, elapsedMs }: KitoSwipeInput): boolean {
  return Math.abs(dx) > 60 && isKitoSideways(dx, dy) && elapsedMs < 400;
}
