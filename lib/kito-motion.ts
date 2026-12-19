/**
 * kitomail (r5l, 17.12.2026): motion as on Apple's devices, one building block for every
 * gesture kitomail draws itself (the picture viewer first; the PDF viewer, swipes on mails,
 * pull to refresh, the sidebar, toasts and dragging in the calendar to follow one by one).
 *
 * The values are UIScrollView's:
 * - rubber band past an edge: b = (1 - 1 / (x * c / d + 1)) * d with c = 0.55 (x = distance
 *   past the edge, d = the width or height it moves in)
 * - deceleration after a flick: the speed is multiplied by 0.998 each millisecond
 *   (UIScrollView.DecelerationRate.normal), past an edge by 0.99 (.fast) so it comes to rest soon
 * - the way back to an edge, a reset or a zoom: 0.35 s on the iOS curve, the same as the sheets
 *   (a spring without overshoot)
 */

/** UIScrollView's rubber band constant. */
export const KITO_RUBBER_BAND = 0.55;
/** UIScrollView.DecelerationRate.normal: the speed kept per millisecond. */
export const KITO_DECELERATION = 0.998;
/** UIScrollView.DecelerationRate.fast: used past an edge, so a flick into it ends soon. */
export const KITO_DECELERATION_EDGE = 0.99;
/** Below this speed (px per ms) a flick has come to rest. */
export const KITO_REST_SPEED = 0.02;
/** How long back to an edge, a reset or a zoom takes, and on which curve (the sheets' motion). */
export const KITO_SETTLE_MS = 350;
export const KITO_SETTLE_EASE = "cubic-bezier(.32,.72,0,1)";
export const KITO_SETTLE_TRANSITION = `transform ${KITO_SETTLE_MS}ms ${KITO_SETTLE_EASE}`;

/** How far something shows when pulled `past` (>= 0) beyond an edge, in a space `dimension` long. */
export function rubberBand(past: number, dimension: number): number {
  if (past <= 0 || dimension <= 0) return 0;
  return (1 - 1 / ((past * KITO_RUBBER_BAND) / dimension + 1)) * dimension;
}

/**
 * A value that may go past [min, max] - shown with the rubber band beyond either limit.
 * `dimension` is the space the rubber band is measured against.
 */
export function rubberBandClamp(value: number, min: number, max: number, dimension: number): number {
  if (value < min) return min - rubberBand(min - value, dimension);
  if (value > max) return max + rubberBand(value - max, dimension);
  return value;
}

/**
 * One step of a flick: where `position` gets to in `dt` ms at `velocity` (px per ms), and the
 * velocity after it, slowing by `rate` per millisecond (the exact integral, not a sum of steps,
 * so the result does not depend on the frame rate).
 */
export function decelerate(position: number, velocity: number, dt: number, rate = KITO_DECELERATION): { position: number; velocity: number } {
  if (dt <= 0 || velocity === 0) return { position, velocity };
  const keep = Math.pow(rate, dt);
  const travelled = (velocity * (keep - 1)) / Math.log(rate);
  return { position: position + travelled, velocity: velocity * keep };
}

/** A pointer's speed from its recent positions (px per ms), from the samples of the last `windowMs`. */
export function releaseVelocity(samples: ReadonlyArray<{ t: number; x: number; y: number }>, windowMs = 100): { x: number; y: number } {
  if (samples.length < 2) return { x: 0, y: 0 };
  const last = samples[samples.length - 1];
  let first = samples[0];
  for (const s of samples) {
    if (last.t - s.t <= windowMs) { first = s; break; }
  }
  const dt = last.t - first.t;
  if (dt <= 0) return { x: 0, y: 0 };
  return { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt };
}

/** The longest the rest of a slow swipe may take (r5m): a slow hand gets a gentle finish, not a jolt. */
export const KITO_SETTLE_MAX_MS = 500;

/**
 * How long the rest of a swipe takes so it carries on at the finger's speed (r5m): the iOS curve
 * starts at 0.72 / 0.32 = 2.25 times its average speed, so `remaining` px at `speed` px per ms take
 * 2.25 * remaining / speed - kept between KITO_SETTLE_MS and KITO_SETTLE_MAX_MS.
 */
export function settleDuration(remaining: number, speed: number): number {
  const v = Math.abs(speed);
  if (!(v > 0)) return KITO_SETTLE_MS;
  return Math.round(Math.min(KITO_SETTLE_MAX_MS, Math.max(KITO_SETTLE_MS, (2.25 * Math.abs(remaining)) / v)));
}
