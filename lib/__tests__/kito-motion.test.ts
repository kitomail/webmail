import { describe, expect, it } from 'vitest';
import { decelerate, releaseVelocity, rubberBand, rubberBandClamp, settleDuration } from '../kito-motion';

describe('motion as on Apple devices (kitomail r5l)', () => {
  it('gives like UIScrollView past an edge: b = (1 - 1 / (x * 0.55 / d + 1)) * d', () => {
    expect(rubberBand(0, 960)).toBe(0);
    expect(rubberBand(100, 960)).toBeCloseTo((1 - 1 / ((100 * 0.55) / 960 + 1)) * 960, 6);
    // ever less the further it is pulled, never as far as the finger
    expect(rubberBand(400, 960)).toBeLessThan(400);
    expect(rubberBand(1e9, 960)).toBeLessThan(960);
  });

  it('keeps a value inside its limits and gives on both sides', () => {
    expect(rubberBandClamp(5, 0, 10, 100)).toBe(5);
    expect(rubberBandClamp(30, 0, 10, 100)).toBeGreaterThan(10);
    expect(rubberBandClamp(30, 0, 10, 100)).toBeLessThan(30);
    expect(rubberBandClamp(-20, 0, 10, 100)).toBeLessThan(0);
    expect(rubberBandClamp(-20, 0, 10, 100)).toBeGreaterThan(-20);
  });

  it('slows a flick by 0.998 per millisecond, the same however the frames fall', () => {
    // a flick of 1 px/ms comes to rest about 499.5 px further (UIScrollView .normal)
    expect(decelerate(0, 1, 1e6).position).toBeCloseTo(-1 / Math.log(0.998), 3);
    let a = { position: 0, velocity: 2 };
    for (let i = 0; i < 60; i++) a = decelerate(a.position, a.velocity, 16);
    const b = decelerate(0, 2, 960);
    expect(a.position).toBeCloseTo(b.position, 6);
    expect(a.velocity).toBeCloseTo(b.velocity, 9);
  });

  it('takes the speed of the last 100 ms on letting go', () => {
    const v = releaseVelocity([
      { t: 0, x: 0, y: 0 },
      { t: 200, x: 10, y: 0 },
      { t: 250, x: 60, y: -5 },
      { t: 300, x: 110, y: -10 },
    ]);
    expect(v.x).toBeCloseTo(1, 6);
    expect(v.y).toBeCloseTo(-0.1, 6);
  });

  it('lets the rest of a swipe carry on at the finger\'s speed, between 0.35 s and 0.5 s (r5m)', () => {
    expect(settleDuration(300, 0)).toBe(350);           // no speed (‹ ›, keys): the usual pace
    expect(settleDuration(300, 3)).toBe(350);           // a quick flick: not faster than 0.35 s
    expect(settleDuration(200, 1)).toBe(450);           // 2.25 * 200 / 1
    expect(settleDuration(-200, -1)).toBe(450);         // either way
    expect(settleDuration(900, 0.2)).toBe(500);         // a slow hand: at most 0.5 s
  });
});
