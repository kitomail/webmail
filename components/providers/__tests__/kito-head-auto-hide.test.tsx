import { act, render, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoHeadAutoHide, kitoHeadAway, kitoHeadNext, kitoHeadPill, kitoHeadRest, kitoHeadStays, kitoTranslateY, KITO_CAL_AWAY, KITO_FOOT_AWAY, KITO_HEAD_SETTLE_MS, KITO_HEAD_THRESHOLD } from '../kito-head-auto-hide';

// kitomail (r6g, 19.12.2026, phone, Mizu): the head pill slides away while a list scrolls down
// and comes back when it scrolls up - in Mail, Contacts, Files and the calendar (r7z).

function shown(el: Element, on = true) {
  (el as HTMLElement).getClientRects = () => (on ? [{}] : []) as unknown as DOMRectList;
}

function phone(on: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: on, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
}

function page(html: string) {
  document.body.innerHTML = html;
  document.body.setAttribute('data-theme-skin', 'mizu');
  document.querySelectorAll('header, [data-kito-files-head]').forEach((el) => shown(el));
  const list = document.querySelector('[data-list]') as HTMLElement;
  if (list) size(list, 2000, 800);
  return list;
}

function size(list: HTMLElement, scrollHeight: number, clientHeight: number) {
  Object.defineProperty(list, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(list, 'clientHeight', { configurable: true, value: clientHeight });
}

function scrollTo(list: HTMLElement, top: number) {
  list.scrollTop = top;
  list.dispatchEvent(new Event('scroll'));
}

const away = (sel = 'header') => document.querySelector(sel)!.hasAttribute('data-kito-head-away');

describe('kitomail: head pill gives the list its room (r6g)', () => {
  beforeEach(() => phone(true));
  afterEach(() => { cleanup(); document.body.innerHTML = ''; document.body.removeAttribute('data-theme-skin'); });

  it('goes while the list scrolls down and comes back when it scrolls up', () => {
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100);
    scrollTo(list, 140);
    expect(away()).toBe(true);
    expect((document.querySelector('header') as HTMLElement).style.getPropertyValue('--kito-head-away')).toMatch(/^-\d+px$/);
    scrollTo(list, 130);
    expect(away()).toBe(false);
  });

  it('always shows at the top of a list', () => {
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(true);
    scrollTo(list, 5);
    expect(away()).toBe(false);
  });

  it('takes the pill of Files too', () => {
    const list = page('<div data-kito-files-head=""></div><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 140);
    expect(away('[data-kito-files-head]')).toBe(true);
  });

  it('takes the pill of the settings list too (r6j)', () => {
    const list = page('<div data-kito-settings-head=""><input placeholder="Search settings" /></div><div data-list=""></div>');
    shown(document.querySelector('[data-kito-settings-head]')!);
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 140);
    expect(away('[data-kito-settings-head]')).toBe(true);
    scrollTo(list, 120);
    expect(away('[data-kito-settings-head]')).toBe(false);
    // Typing in its search keeps it.
    (document.querySelector('[data-kito-settings-head] input') as HTMLInputElement).focus();
    scrollTo(list, 200); scrollTo(list, 300);
    expect(away('[data-kito-settings-head]')).toBe(false);
  });

  it('leaves the calendar\'s pill in place', () => {
    const list = page('<div data-kito-cal-head=""><header data-mobile-mail-header=""></header></div><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
  });

  it('moves the calendar\'s own head in Mizu, which marks itself (r7z)', () => {
    const list = page('<div data-kito-kal-kopf=""><header data-mobile-mail-header=""></header><div data-kito-kal-band=""></div></div><div data-list=""></div>');
    const head = document.querySelector('[data-kito-kal-kopf]')!;
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(true);
    expect(head.hasAttribute(KITO_CAL_AWAY)).toBe(true);
    scrollTo(list, 150);
    expect(away()).toBe(false);
    expect(head.hasAttribute(KITO_CAL_AWAY)).toBe(false);
  });

  it('another view or Today brings everything back, and the page\'s own scrolling after it moves nothing (r7z)', () => {
    const list = page('<div data-kito-kal-kopf=""><header data-mobile-mail-header=""></header></div><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(document.body.hasAttribute(KITO_FOOT_AWAY)).toBe(true);
    kitoHeadRest();
    expect(away()).toBe(false);
    expect(document.body.hasAttribute(KITO_FOOT_AWAY)).toBe(false);
    scrollTo(list, 700);
    expect(away()).toBe(false);
  });
  it('a list that is back the way it was left has the bars away at once, and scrolling up brings them (r8a)', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const list = page('<div data-kito-kal-kopf=""><header data-mobile-mail-header=""></header></div><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    kitoHeadAway(list);
    // At its top a list always has them.
    expect(document.body.hasAttribute(KITO_FOOT_AWAY)).toBe(false);
    list.scrollTop = 400;
    kitoHeadAway(list);
    expect(away()).toBe(true);
    expect(document.querySelector(`[${KITO_CAL_AWAY}]`)).not.toBeNull();
    expect(document.body.hasAttribute(KITO_FOOT_AWAY)).toBe(true);
    scrollTo(list, 380);
    expect(away()).toBe(true);
    vi.advanceTimersByTime(KITO_HEAD_SETTLE_MS + 1);
    scrollTo(list, 360);
    expect(away()).toBe(false);
    vi.useRealTimers();
  });


  it('keeps the calendar\'s pill while its search is open (r7z)', () => {
    const list = page('<div data-kito-kal-kopf="" data-kito-kal-sucht=""><header data-mobile-mail-header=""></header></div><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
  });

  it('stays while rows are ticked or a menu of the pill is open', () => {
    let list = page('<header data-mobile-mail-header="" data-kito-select-head=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
    cleanup();
    list = page('<header data-mobile-mail-header=""><button aria-expanded="true"></button></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
  });

  it('ignores scrolling in sheets and menus', () => {
    const list = page('<header data-mobile-mail-header=""></header><div data-kito-dialog-sheet=""><div data-list=""></div></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
  });

  it('the bounce past the end of a list does not bring the pill back', () => {
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 1100); scrollTo(list, 1200);
    expect(away()).toBe(true);
    scrollTo(list, 1260);
    scrollTo(list, 1230);
    scrollTo(list, 1200);
    expect(away()).toBe(true);
  });

  it('keeps the pill when the list hardly scrolls (a few files)', () => {
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    size(list, 830, 800);
    (document.querySelector('header') as HTMLElement).getBoundingClientRect = () => ({ bottom: 60 }) as DOMRect;
    render(<KitoHeadAutoHide />);
    scrollTo(list, 10); scrollTo(list, 30);
    expect(away()).toBe(false);
  });

  it('does nothing on a wider screen or in Shimo', () => {
    phone(false);
    let list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
    cleanup();
    phone(true);
    list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    document.body.setAttribute('data-theme-skin', 'shimo');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(false);
  });
});

describe('kitomail: head pill keeps its state while a message is open (r6k, r6l)', () => {
  beforeEach(() => phone(true));
  afterEach(() => {
    cleanup(); document.body.innerHTML = ''; document.body.removeAttribute('data-theme-skin');
    vi.useRealTimers();
  });

  function mail() {
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div><div data-reader=""></div>');
    const reader = document.querySelector('[data-reader]') as HTMLElement;
    size(reader, 3000, 800);
    return { list, reader, pill: document.querySelector('header') as HTMLElement };
  }

  it('away stays away while a message is open and on the way back', () => {
    vi.useFakeTimers();
    const { list, reader, pill } = mail();
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(true);
    // A message opens over the list: list and pill are hidden; the message is scrolled.
    shown(pill, false);
    scrollTo(reader, 300); scrollTo(reader, 100);
    expect(away()).toBe(true);
    // Back: the list finds its place again (here first at 0+, then where it was).
    shown(pill, true);
    scrollTo(list, 900); scrollTo(list, 200);
    expect(away()).toBe(true);
    // Once settled the user's scrolling counts again.
    vi.advanceTimersByTime(KITO_HEAD_SETTLE_MS + 50);
    scrollTo(list, 150);
    expect(away()).toBe(false);
  });

  it('there stays there while a message is open and on the way back', () => {
    vi.useFakeTimers();
    const { list, reader, pill } = mail();
    render(<KitoHeadAutoHide />);
    scrollTo(list, 200); scrollTo(list, 100);
    expect(away()).toBe(false);
    shown(pill, false);
    scrollTo(reader, 300); scrollTo(reader, 600);
    shown(pill, true);
    scrollTo(list, 300); scrollTo(list, 600);
    expect(away()).toBe(false);
    vi.advanceTimersByTime(KITO_HEAD_SETTLE_MS + 50);
    scrollTo(list, 700);
    expect(away()).toBe(true);
  });

  it('back at the top of the list it shows, settled or not', () => {
    const { list, reader, pill } = mail();
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    shown(pill, false);
    scrollTo(reader, 300);
    shown(pill, true);
    scrollTo(list, 0);
    expect(away()).toBe(false);
  });

  it('a pill hidden without any scrolling meanwhile is noticed too (ResizeObserver)', () => {
    vi.useFakeTimers();
    const cbs: ((entries: { target: Element }[]) => void)[] = [];
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class {
      constructor(c: (entries: { target: Element }[]) => void) { cbs.push(c); }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    try {
      const { list, pill } = mail();
      render(<KitoHeadAutoHide />);
      scrollTo(list, 100); scrollTo(list, 200);
      expect(away()).toBe(true);
      shown(pill, false);
      cbs[0]([{ target: pill }]);
      shown(pill, true);
      scrollTo(list, 900); scrollTo(list, 150);
      expect(away()).toBe(true);
    } finally {
      delete (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver;
    }
  });

  it('its way out is measured from where it rests, not from a slide under way', () => {
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    const pill = document.querySelector('header') as HTMLElement;
    // Half way back: drawn 40 px up, so its edge shows at 20 instead of 60.
    pill.getBoundingClientRect = () => ({ bottom: 20 }) as DOMRect;
    pill.style.transform = 'matrix(1, 0, 0, 1, 0, -40)';
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(pill.style.getPropertyValue('--kito-head-away')).toBe('-72px');
  });
});

describe('kitomail: "Always show search bar" keeps the pill in place (r6m)', () => {
  beforeEach(() => phone(true));
  afterEach(() => {
    cleanup(); document.body.innerHTML = ''; document.body.removeAttribute('data-theme-skin');
    localStorage.removeItem('kito-mz-head-pinned');
  });

  it('switched on, the pill never goes; switched on while away, it comes back at once', async () => {
    const { setMizuHeadPinned } = await import('@/hooks/use-mizu-head-pinned');
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 200);
    expect(away()).toBe(true);
    act(() => { setMizuHeadPinned(true); });
    expect(away()).toBe(false);
    scrollTo(list, 400); scrollTo(list, 800);
    expect(away()).toBe(false);
    act(() => { setMizuHeadPinned(false); });
    scrollTo(list, 900); scrollTo(list, 1000);
    expect(away()).toBe(true);
  });

  it('read when the page starts: already on, the pill stays from the first scroll', () => {
    localStorage.setItem('kito-mz-head-pinned', '1');
    const list = page('<header data-mobile-mail-header=""></header><div data-list=""></div>');
    render(<KitoHeadAutoHide />);
    scrollTo(list, 100); scrollTo(list, 300);
    expect(away()).toBe(false);
  });
});

describe('kitomail: head pill helpers (r6g)', () => {
  it('reads the vertical shift of a transform', () => {
    expect(kitoTranslateY('none')).toBe(0);
    expect(kitoTranslateY('matrix(1, 0, 0, 1, 0, -32)')).toBe(-32);
    expect(kitoTranslateY('matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, -18, 0, 1)')).toBe(-18);
    expect(kitoTranslateY(undefined)).toBe(0);
  });

  it('a turn starts the count again, and it takes more than the threshold', () => {
    let s = { run: 0, away: false };
    s = kitoHeadNext(s, 100, KITO_HEAD_THRESHOLD);
    expect(s.away).toBe(false);
    s = kitoHeadNext(s, 101, 1);
    expect(s.away).toBe(true);
    s = kitoHeadNext(s, 99, -2);
    expect(s).toEqual({ run: -2, away: true });
  });

  it('finds only a pill on screen', () => {
    document.body.innerHTML = '<header data-mobile-mail-header="" id="a"></header><header data-mobile-mail-header="" id="b"></header>';
    shown(document.getElementById('a')!, false);
    shown(document.getElementById('b')!);
    expect(kitoHeadPill(document)?.id).toBe('b');
  });

  it('stays while typing in the pill', () => {
    document.body.innerHTML = '<header data-mobile-mail-header=""><input /></header>';
    const pill = document.querySelector('header') as HTMLElement;
    expect(kitoHeadStays(pill, pill.querySelector('input'))).toBe(true);
    expect(kitoHeadStays(pill, null)).toBe(false);
  });
});
