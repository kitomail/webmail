import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoHeadAutoHide, KITO_TURN_SETTLE_MS } from '../kito-head-auto-hide';
import { KitoReadBars } from '../kito-read-bars';

// kitomail (r7f, 22.12.2026, phone, Mizu): turning the phone on its side and back keeps the
// head pill and the bars as they were, although the page makes a new pill.

let upright = true;
let turns: Set<() => void>;
const el = (sel: string) => document.querySelector(sel) as HTMLElement;
const foot = () => document.body.hasAttribute('data-kito-foot-away');
const away = () => el('header').hasAttribute('data-kito-head-away');

function shown(e: Element, on = true) {
  (e as HTMLElement).getClientRects = () => (on ? [{}] : []) as unknown as DOMRectList;
}
function scrollTo(list: Element, top: number) {
  list.scrollTop = top;
  list.dispatchEvent(new Event('scroll'));
}
function turn(to: boolean) {
  upright = to;
  turns.forEach((cb) => cb());
}
function newPill(on = true) {
  const pill = document.createElement('header');
  pill.setAttribute('data-mobile-mail-header', '');
  shown(pill, on);
  document.body.prepend(pill);
}
/** The observer that waits for the new pill answers in a microtask. */
const settled = () => Promise.resolve();

function mail() {
  document.body.innerHTML = '<div data-list=""></div>';
  newPill();
  const list = el('[data-list]');
  Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 3000 });
  Object.defineProperty(list, 'clientHeight', { configurable: true, value: 800 });
  shown(list);
  render(<><KitoHeadAutoHide /><KitoReadBars /></>);
  return list;
}

beforeEach(() => {
  upright = true;
  turns = new Set();
  window.matchMedia = vi.fn().mockImplementation(() => ({
    get matches() { return upright; },
    addEventListener: (_: string, cb: () => void) => turns.add(cb),
    removeEventListener: (_: string, cb: () => void) => turns.delete(cb),
  })) as unknown as typeof window.matchMedia;
  document.body.setAttribute('data-theme-skin', 'mizu');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
  for (const a of ['data-theme-skin', 'data-kito-foot-away']) document.body.removeAttribute(a);
  localStorage.clear();
});

describe('kitomail: a turn of the phone (r7f)', () => {
  it('what was away is away on the new pill from the start, without a slide', async () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    const shift = el('header').style.getPropertyValue('--kito-head-away');
    turn(false);
    el('header').remove();
    scrollTo(list, 200);
    expect(foot()).toBe(false);
    turn(true);
    newPill();
    await settled();
    expect(away()).toBe(true);
    expect(foot()).toBe(true);
    expect(el('header').style.getPropertyValue('--kito-head-away')).toBe(shift);
    expect(el('header').style.getPropertyValue('transition')).toBe('');
  });

  it('the list finding its place after the turn moves nothing; scrolling later does', async () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const list = mail();
    scrollTo(list, 100);
    turn(false);
    el('header').remove();
    turn(true);
    newPill();
    await settled();
    scrollTo(list, 160);
    expect(away()).toBe(false);
    now += KITO_TURN_SETTLE_MS + 1;
    scrollTo(list, 200);
    expect(away()).toBe(true);
    scrollTo(list, 180);
    expect(away()).toBe(false);
  });

  it('there when the list was scrolled to its top on its side', async () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    turn(false);
    el('header').remove();
    scrollTo(list, 0);
    turn(true);
    newPill();
    await settled();
    expect(away()).toBe(false);
    expect(foot()).toBe(false);
  });

  it('with a message open the pill keeps its state behind it', async () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    shown(el('header'), false); shown(list, false);
    turn(false);
    el('header').remove();
    turn(true);
    newPill(false);
    await settled();
    expect(away()).toBe(true);
    expect(foot()).toBe(false);
  });

  it('another page met on its side starts with its pill in place', async () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    turn(false);
    el('header').remove();
    list.remove();
    turn(true);
    newPill();
    await settled();
    expect(away()).toBe(false);
  });

  it('the bar of an open message is there after a turn and stays while the page settles', () => {
    let now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const list = mail();
    list.setAttribute('data-reader-scroll', '');
    const box = document.createElement('div');
    box.setAttribute('data-viewer-top-toolbar', 'column');
    box.innerHTML = '<div data-reader-toolbar-end=""></div>';
    document.body.append(box);
    const bar = el('[data-reader-toolbar-end]');
    shown(bar);
    scrollTo(list, 100); scrollTo(list, 140);
    expect(bar.hasAttribute('data-kito-bar-away')).toBe(true);
    turn(false);
    turn(true);
    scrollTo(list, 300);
    expect(bar.hasAttribute('data-kito-bar-away')).toBe(false);
    now += KITO_TURN_SETTLE_MS + 1;
    scrollTo(list, 340);
    expect(bar.hasAttribute('data-kito-bar-away')).toBe(true);
  });
});
