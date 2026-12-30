import { act, render, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoHeadAutoHide, KITO_LIST_REST_MS } from '../kito-head-auto-hide';
import { KitoReadBars } from '../kito-read-bars';
import { setMizuNavPinned } from '@/hooks/use-mizu-nav-pinned';
import { setMizuHeadPinned } from '@/hooks/use-mizu-head-pinned';

// kitomail (r7b, 22.12.2026, phone, Mizu): the bars at the bottom go and come back with the
// head pill; the bar of an open message and the composer's do so by themselves.

type Observed = { cb: () => void; els: Set<Element> };
let observers: Observed[] = [];
const resized = (el: Element) => observers.filter((o) => o.els.has(el)).forEach((o) => (o.cb as unknown as (e: { target: Element }[]) => void)([{ target: el }]));

function shown(el: Element, on = true) {
  (el as HTMLElement).getClientRects = () => (on ? [{}] : []) as unknown as DOMRectList;
}

function size(list: Element, scrollHeight: number, clientHeight = 800) {
  Object.defineProperty(list, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(list, 'clientHeight', { configurable: true, value: clientHeight });
}

function scrollTo(list: Element, top: number) {
  list.scrollTop = top;
  list.dispatchEvent(new Event('scroll'));
}

function phone(on = true) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: on, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
}

const el = (sel: string) => document.querySelector(sel) as HTMLElement;
const foot = () => document.body.hasAttribute('data-kito-foot-away');
const barAway = (sel: string) => el(sel).hasAttribute('data-kito-bar-away');

beforeEach(() => {
  phone();
  observers = [];
  vi.useFakeTimers();
  document.body.setAttribute('data-theme-skin', 'mizu');
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
    o: Observed;
    constructor(cb: () => void) { this.o = { cb, els: new Set() }; observers.push(this.o); }
    observe(e: Element) { this.o.els.add(e); }
    unobserve(e: Element) { this.o.els.delete(e); }
    disconnect() { this.o.els.clear(); }
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.getSelection()?.removeAllRanges();
  document.body.innerHTML = '';
  for (const a of ['data-theme-skin', 'data-kito-foot-away']) document.body.removeAttribute(a);
  localStorage.clear();
  delete (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver;
});

describe('kitomail: navigation, Compose and "+" follow the head pill (r7b)', () => {
  function mail() {
    document.body.innerHTML = '<header data-mobile-mail-header=""></header><div data-list=""><p></p></div>';
    shown(el('header'));
    size(el('[data-list]'), 2000);
    render(<KitoHeadAutoHide />);
    return el('[data-list]');
  }

  it('away with the pill, back with it, and always there at the top', () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    expect(foot()).toBe(true);
    scrollTo(list, 130);
    expect(foot()).toBe(false);
    scrollTo(list, 300);
    expect(foot()).toBe(true);
    scrollTo(list, 0);
    expect(foot()).toBe(false);
  });

  it('there while the pill is only hidden (a contact open over its list), away again after', () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    shown(el('header'), false);
    resized(el('header'));
    expect(foot()).toBe(false);
    expect(el('header').hasAttribute('data-kito-head-away')).toBe(true);
    // The list's own size (none while hidden) changes nothing either.
    resized(list);
    vi.advanceTimersByTime(KITO_LIST_REST_MS + 10);
    expect(el('header').hasAttribute('data-kito-head-away')).toBe(true);
    shown(el('header'));
    resized(el('header'));
    expect(foot()).toBe(true);
  });

  it('there on a page without a pill (the calendar)', () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    const pill = el('header');
    pill.remove();
    shown(pill, false);
    resized(pill);
    expect(foot()).toBe(false);
  });

  it('a list too short to scroll brings pill and bars back by itself (mails deleted)', () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    size(list, 1900);
    resized(el('[data-list] p'));
    vi.advanceTimersByTime(KITO_LIST_REST_MS + 10);
    expect(foot()).toBe(true);
    size(list, 800);
    resized(el('[data-list] p'));
    vi.advanceTimersByTime(KITO_LIST_REST_MS + 10);
    expect(foot()).toBe(false);
    expect(el('header').hasAttribute('data-kito-head-away')).toBe(false);
  });

  it('"Always show search bar" holds the pill alone: the bars still go and come back (r7g)', () => {
    act(() => setMizuHeadPinned(true));
    const list = mail();
    const pill = () => el('header').hasAttribute('data-kito-head-away');
    scrollTo(list, 100); scrollTo(list, 140);
    expect([pill(), foot()]).toEqual([false, true]);
    scrollTo(list, 130);
    expect([pill(), foot()]).toEqual([false, false]);
    scrollTo(list, 300);
    expect(foot()).toBe(true);
    // A message open over the list: the bars are away again on the way back.
    shown(el('header'), false); resized(el('header'));
    expect(foot()).toBe(false);
    shown(el('header')); resized(el('header'));
    expect([pill(), foot()]).toEqual([false, true]);
    scrollTo(list, 0);
    expect(foot()).toBe(false);
  });

  it('the switch for the search bar, turned on while both are away, brings the pill alone (r7g)', () => {
    const list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    act(() => setMizuHeadPinned(true));
    expect(el('header').hasAttribute('data-kito-head-away')).toBe(false);
    expect(foot()).toBe(true);
    act(() => setMizuHeadPinned(false));
    scrollTo(list, 200);
    expect(el('header').hasAttribute('data-kito-head-away')).toBe(true);
  });

  it('nothing on a wider screen or in Shimo', () => {
    document.body.setAttribute('data-theme-skin', 'shimo');
    let list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    expect(foot()).toBe(false);
    cleanup();
    document.body.setAttribute('data-theme-skin', 'mizu');
    phone(false);
    list = mail();
    scrollTo(list, 100); scrollTo(list, 140);
    expect(foot()).toBe(false);
  });
});

describe('kitomail: the bar of an open message (r7b)', () => {
  const BAR = '[data-reader-toolbar-end]';
  function reader(height = 3000) {
    document.body.innerHTML = '<div data-viewer-top-toolbar="column"><div data-reader-toolbar-end=""><button aria-expanded="false"></button></div></div>'
      + '<div data-reader-scroll=""><p>Text of the message</p><div data-wide=""></div></div>';
    shown(el(BAR));
    size(el('[data-reader-scroll]'), height);
    render(<KitoReadBars />);
    return el('[data-reader-scroll]');
  }
  const mark = () => {
    document.getSelection()!.selectAllChildren(el('[data-reader-scroll] p'));
    document.dispatchEvent(new Event('selectionchange'));
  };

  it('goes while reading on, comes back when scrolling up and at the top', () => {
    const list = reader();
    scrollTo(list, 100); scrollTo(list, 140);
    expect(barAway(BAR)).toBe(true);
    scrollTo(list, 130);
    expect(barAway(BAR)).toBe(false);
    scrollTo(list, 200);
    expect(barAway(BAR)).toBe(true);
    scrollTo(list, 4);
    expect(barAway(BAR)).toBe(false);
  });

  it('stays while text is marked, and comes back when some is', () => {
    const list = reader();
    scrollTo(list, 100); scrollTo(list, 140);
    mark();
    expect(barAway(BAR)).toBe(false);
    scrollTo(list, 200); scrollTo(list, 300);
    expect(barAway(BAR)).toBe(false);
  });

  it('stays for a short message and while one of its menus is open', () => {
    let list = reader(805);
    scrollTo(list, 2); scrollTo(list, 5);
    expect(barAway(BAR)).toBe(false);
    cleanup();
    list = reader();
    el(`${BAR} button`).setAttribute('aria-expanded', 'true');
    scrollTo(list, 100); scrollTo(list, 200);
    expect(barAway(BAR)).toBe(false);
  });

  it('is there again for the next message, also a short one', () => {
    const list = reader();
    scrollTo(list, 100); scrollTo(list, 140);
    size(list, 800);
    resized(el('[data-reader-scroll] p'));
    vi.advanceTimersByTime(KITO_LIST_REST_MS + 10);
    expect(barAway(BAR)).toBe(false);
  });

  it('scrolling a wide table in the message changes nothing', () => {
    const list = reader();
    scrollTo(list, 100); scrollTo(list, 140);
    scrollTo(el('[data-wide]'), 0);
    expect(barAway(BAR)).toBe(true);
  });

  it('"Always show navigation" keeps it, also when switched on while it is away', () => {
    const list = reader();
    scrollTo(list, 100); scrollTo(list, 140);
    expect(barAway(BAR)).toBe(true);
    act(() => setMizuNavPinned(true));
    expect(barAway(BAR)).toBe(false);
    scrollTo(list, 200); scrollTo(list, 300);
    expect(barAway(BAR)).toBe(false);
  });

  it('nothing in Shimo', () => {
    const list = reader();
    document.body.setAttribute('data-theme-skin', 'shimo');
    scrollTo(list, 100); scrollTo(list, 200);
    expect(barAway(BAR)).toBe(false);
  });
});

describe('kitomail: the bar of the composer (r7b)', () => {
  const BAR = '[data-composer-footer]';
  function composer() {
    document.body.innerHTML = '<div data-testid="email-composer"><div data-page=""><div data-chips=""></div><div data-composer-writing=""><p>Letter</p></div></div><div data-composer-footer=""></div></div>';
    shown(el(BAR));
    size(el('[data-page]'), 2400);
    size(el('[data-chips]'), 2400);
    render(<KitoReadBars />);
    return el('[data-page]');
  }

  it('goes and comes back with the letter, not with the recipients', () => {
    const page = composer();
    scrollTo(el('[data-chips]'), 100); scrollTo(el('[data-chips]'), 200);
    expect(barAway(BAR)).toBe(false);
    scrollTo(page, 100); scrollTo(page, 140);
    expect(barAway(BAR)).toBe(true);
    scrollTo(page, 120);
    expect(barAway(BAR)).toBe(false);
  });

  it('is there after the keyboard was open', () => {
    const page = composer();
    scrollTo(page, 100); scrollTo(page, 140);
    shown(el(BAR), false);
    resized(el(BAR));
    expect(barAway(BAR)).toBe(false);
  });
});
