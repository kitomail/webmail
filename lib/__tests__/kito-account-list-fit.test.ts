import { describe, expect, it } from 'vitest';

import { fitAccountList, wholeRowsThatFit } from '../kito-account-list-fit';

/**
 * jsdom lays nothing out: a list `room` px high (inside a 1px top line) with
 * rows of the given heights, laid out one under the other after `padTop` px.
 */
function listOf(heights: number[], room: number, padTop = 0): HTMLElement {
  const list = document.createElement('div');
  Object.defineProperty(list, 'clientHeight', { configurable: true, get: () => room });
  Object.defineProperty(list, 'clientTop', { configurable: true, get: () => 1 });
  list.getBoundingClientRect = () => ({ top: 100, bottom: 100 + 1 + room } as DOMRect);
  let y = 100 + 1 + padTop;
  for (const h of heights) {
    const row = document.createElement('div');
    const top = y;
    Object.defineProperty(row, 'offsetHeight', { configurable: true, get: () => h });
    row.getBoundingClientRect = () => ({ top, bottom: top + h } as DOMRect);
    list.appendChild(row);
    y += h;
  }
  return list;
}

describe('wholeRowsThatFit', () => {
  it('counts the rows that end inside the room', () => {
    expect(wholeRowsThatFit([63, 126, 189, 252, 315], 230)).toBe(3);
    expect(wholeRowsThatFit([63, 126, 189], 400)).toBe(3);
  });

  it('stops at the most rows asked for (four on a wider screen)', () => {
    expect(wholeRowsThatFit([56, 112, 168, 224, 280, 336], 1000, 4)).toBe(4);
  });

  it('always shows one row, even on a very small screen', () => {
    expect(wholeRowsThatFit([63, 126], 40)).toBe(1);
    expect(wholeRowsThatFit([], 40)).toBe(0);
  });
});

describe('fitAccountList (r6y)', () => {
  it('cuts the list between two rows, not through one', () => {
    // Five accounts of 63 px, 230 px of room: the fourth was cut in half.
    const list = listOf([63, 63, 63, 63, 63], 230);
    expect(fitAccountList(list)).toBe(3);
    expect(list.style.maxHeight).toBe(`${1 + 189}px`);
  });

  it('shows at most four accounts on a wider screen, taller rows included', () => {
    const list = listOf([56, 56, 72, 56, 56, 56], 400, 4);
    expect(fitAccountList(list, 4)).toBe(4);
    expect(list.style.maxHeight).toBe(`${1 + 4 + 56 + 56 + 72 + 56}px`);
  });

  it('leaves a list that fits as it is', () => {
    const list = listOf([63, 63], 230);
    list.style.maxHeight = '50px';
    expect(fitAccountList(list)).toBe(2);
    expect(list.style.maxHeight).toBe('');
  });
});
