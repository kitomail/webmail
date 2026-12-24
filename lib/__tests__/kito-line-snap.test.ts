import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  KITO_LINE_REACH, KITO_LINE_SWING_MS, lineSnapFrames, lineSnapPosition, lineSnapRoom, lineSnapSwing, lineSnapTarget,
  messageLinePositions, readerHeadEdge,
} from '../kito-line-snap';

describe('kitomail: the line above a message comes to rest at the head\'s line (r7w)', () => {
  it('brings the lower edge of the line under the head\'s lower edge, in whole pixels', () => {
    expect(lineSnapPosition(0, 354.4, 80)).toBe(275);
    expect(lineSnapPosition(255, 99.4, 80)).toBe(275);
    expect(lineSnapPosition(100, 80, 80)).toBe(100);
  });

  it('goes on to a line it stopped close to, from either side, and leaves it alone further away', () => {
    expect(lineSnapTarget(255, [112, 193, 275], 400)).toBe(275);
    expect(lineSnapTarget(275 + KITO_LINE_REACH, [112, 193, 275], 400)).toBe(275);
    expect(lineSnapTarget(275 + KITO_LINE_REACH + 1, [112, 193, 275], 400)).toBeNull();
    expect(lineSnapTarget(234, [112, 193, 275], 400)).toBeNull();
    expect(lineSnapTarget(0, [], 400)).toBeNull();
  });

  it('takes the nearer of two lines', () => {
    expect(lineSnapTarget(110, [100, 124], 400)).toBe(100);
    expect(lineSnapTarget(114, [100, 124], 400)).toBe(124);
  });

  it('is in place at the page\'s end too, which may lie on a part of a pixel', () => {
    expect(lineSnapTarget(275, [275], 400)).toBeNull();
    expect(lineSnapTarget(274.4, [275], 274.4)).toBeNull();
  });

  it('never goes where the page does not scroll, nor back into the subject\'s way', () => {
    expect(lineSnapTarget(255, [275], 255)).toBeNull();
    expect(lineSnapTarget(60, [50], 400, 57)).toBeNull();
    expect(lineSnapTarget(4, [-3], 400)).toBeNull();
  });

  it('gives the page the few pixels it is short of a line in place', () => {
    expect(lineSnapRoom([112, 193, 275], 255)).toBe(20);
    expect(lineSnapRoom([112, 193, 275], 254.4)).toBeCloseTo(20.6);
    expect(lineSnapRoom([112, 193, 275], 275)).toBe(0);
    expect(lineSnapRoom([112, 193, 275], 275 - KITO_LINE_REACH - 1)).toBe(0);
    expect(lineSnapRoom([112, 118], 100)).toBe(12);
  });

  it('does not make a page scroll that does not', () => {
    expect(lineSnapRoom([12], 0)).toBe(0);
    expect(lineSnapRoom([12], -4)).toBe(0);
  });

  it.each([24, -24, 18, 3, -3, 1])('swings from %s px off into place, a little past it and back', (off) => {
    expect(lineSnapSwing(off, 0)).toBeCloseTo(off);
    expect(lineSnapSwing(off, KITO_LINE_SWING_MS)).toBe(0);
    const way = Array.from({ length: KITO_LINE_SWING_MS }, (_, ms) => lineSnapSwing(off, ms) * Math.sign(off));
    const past = -Math.min(...way);
    expect(past).toBeGreaterThan(2);
    expect(past).toBeLessThan(6);
    expect(Math.max(...way)).toBeLessThanOrEqual(Math.abs(off) + 0.01);
    expect(Math.abs(way[KITO_LINE_SWING_MS - 1])).toBeLessThan(0.5);
  });

  it('hands the swing over as keyframes from where the content stood to its place', () => {
    const frames = lineSnapFrames(20);
    expect(frames[0].transform).toBe('translateY(20.00px)');
    expect(frames[frames.length - 1].transform).toBe('translateY(0.00px)');
  });

  describe('in the reader', () => {
    const box = (el: Element, top: number, height: number) => {
      vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + height, height, left: 0, right: 393, width: 393, x: 0, y: top, toJSON: () => ({}) });
      vi.spyOn(el, 'getClientRects').mockReturnValue((height > 0 ? [{}] : []) as unknown as DOMRectList);
    };
    let phone = true;
    beforeEach(() => {
      phone = true;
      vi.stubGlobal('matchMedia', () => ({ matches: phone, addEventListener: () => {}, removeEventListener: () => {} }));
      document.body.setAttribute('data-theme-skin', 'mizu');
      document.body.innerHTML = `<div><div data-viewer-top-toolbar="column" style="--mz-lesekopf-luft:12px"></div><div data-reader-scroll><div>
        <button data-mv-conversation-card style="border-top:1px solid"></button>
        <div data-mv-conversation-expanded style="border-top:1px solid"></div>
        <div data-kito-message-start></div><div data-kito-message-start data-hidden></div></div></div></div>`;
      box(document.querySelector('[data-viewer-top-toolbar]')!, 0, 68);
      box(document.querySelector('button')!, 111, 81);
      box(document.querySelector('[data-mv-conversation-expanded]')!, 192, 400);
      box(document.querySelector('[data-kito-message-start]')!, 592.4, 110);
      box(document.querySelector('[data-hidden]')!, 0, 0);
    });
    afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.removeAttribute('data-theme-skin'); document.body.innerHTML = ''; });
    const scroll = () => document.querySelector<HTMLElement>('[data-reader-scroll]')!;

    it('finds the head\'s lower edge and every message\'s line on screen', () => {
      expect(readerHeadEdge(scroll())).toBe(80);
      expect(messageLinePositions(scroll())).toEqual([32, 113, 513]);
      scroll().scrollTop = 100;
      expect(messageLinePositions(scroll())).toEqual([132, 213, 613]);
    });

    it('has no lines on the desktop and in another design', () => {
      phone = false;
      expect(messageLinePositions(scroll())).toEqual([]);
      phone = true;
      document.body.setAttribute('data-theme-skin', 'bulwark');
      expect(messageLinePositions(scroll())).toEqual([]);
    });
  });
});
