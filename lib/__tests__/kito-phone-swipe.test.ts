import { describe, expect, it } from 'vitest';
import { isKitoSideways, isKitoSwipe, KITO_SIDEWAYS_MAX_DEG } from '../kito-phone-swipe';

// kitomail (12.12.2026, Variante B): on the phone Week and Day scroll only up and down;
// a deliberate sideways swipe pages. Circles and slow drags must not move the calendar.

describe('isKitoSwipe', () => {
  it('takes a quick, clearly sideways swipe', () => {
    expect(isKitoSwipe({ dx: -120, dy: 20, elapsedMs: 200 })).toBe(true);
    expect(isKitoSwipe({ dx: 90, dy: -30, elapsedMs: 350 })).toBe(true);
  });
  it('ignores short, slow, diagonal and circular movements', () => {
    expect(isKitoSwipe({ dx: -50, dy: 0, elapsedMs: 100 })).toBe(false);
    expect(isKitoSwipe({ dx: -150, dy: 0, elapsedMs: 600 })).toBe(false);
    expect(isKitoSwipe({ dx: -100, dy: 80, elapsedMs: 200 })).toBe(false);
    // a circle ends near where it started
    expect(isKitoSwipe({ dx: 10, dy: -5, elapsedMs: 900 })).toBe(false);
  });
});

describe('20° limit (12.12.2026: diagonals are up and down)', () => {
  it('is 20°', () => { expect(KITO_SIDEWAYS_MAX_DEG).toBe(20); });
  it('pages only within 20° of the horizontal', () => {
    // from the measurement on the iPhone: 19° and 4° page, 22°–52° do not
    expect(isKitoSwipe({ dx: -98, dy: 33, elapsedMs: 200 })).toBe(true);
    expect(isKitoSwipe({ dx: -120, dy: 8, elapsedMs: 200 })).toBe(true);
    expect(isKitoSwipe({ dx: -141, dy: 58, elapsedMs: 200 })).toBe(false);
    expect(isKitoSwipe({ dx: 76, dy: -51, elapsedMs: 200 })).toBe(false);
    expect(isKitoSwipe({ dx: 90, dy: -114, elapsedMs: 200 })).toBe(false);
  });
  it('isKitoSideways is false without sideways travel', () => {
    expect(isKitoSideways(0, 0)).toBe(false);
    expect(isKitoSideways(0, 10)).toBe(false);
  });
});
