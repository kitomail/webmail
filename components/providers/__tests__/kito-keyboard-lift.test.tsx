import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { KitoKeyboardHost, keepCaretAboveKeyboard, scrollFieldIntoView, swipeEscapes } from '../kito-keyboard-host';

// kitomail (12.12.2026): a field tapped in a sheet moves only when the
// keyboard covers it, and just far enough; a field in view stays put.

function sheet(rowTop: number) {
  document.body.innerHTML = `
    <div data-kito-dialog-sheet>
      <div data-kito-sheet-content>
        <div data-kito-row id="r1"><input id="title" /></div>
        <div data-kito-row id="r2"><input id="where" /></div>
        <div data-kito-row id="r3"><input id="date" type="date" /></div>
      </div>
    </div>`;
  const content = document.querySelector<HTMLElement>('[data-kito-sheet-content]')!;
  content.getBoundingClientRect = () => ({ top: 100, bottom: 800 } as DOMRect);
  document.getElementById('r2')!.getBoundingClientRect = () => ({ top: rowTop, bottom: rowTop + 52 } as DOMRect);
  content.scrollTop = 50;
  const scrollTo = vi.fn();
  content.scrollTo = scrollTo as unknown as typeof content.scrollTo;
  return { content, scrollTo };
}

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('a tapped field stays in view, as on iOS', () => {
  it('leaves a field the keyboard does not cover where it is', () => {
    const { scrollTo } = sheet(300);
    expect(scrollFieldIntoView(document.getElementById('where')!, 500)).toBe(false);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('moves a covered field just above the keyboard', () => {
    const { scrollTo } = sheet(600);
    // keyboard from 500: row bottom 652 must end at 500 - 12 = 488 -> 164 px
    expect(scrollFieldIntoView(document.getElementById('where')!, 500)).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith({ top: 50 + 164, behavior: 'smooth' });
  });

  it('does it on its own after a field takes the focus on the phone, but not for a date picker', () => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 500, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    const { scrollTo } = sheet(600);
    document.getElementById('date')!.focus();
    vi.advanceTimersByTime(400);
    expect(scrollTo).not.toHaveBeenCalled();
    document.getElementById('where')!.focus();
    vi.advanceTimersByTime(400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });
});

describe('the sheet follows iOS moving the page at once (12.12.2026)', () => {
  it('sets the visible area in the scroll event itself, not a frame later', () => {
    const listeners: Record<string, () => void> = {};
    const vv = { height: 424, offsetTop: 130, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    render(<KitoKeyboardHost />);
    vv.offsetTop = 264;
    listeners.scroll();
    expect(document.documentElement.style.getPropertyValue('--kito-vv-top')).toBe('264px');
    raf.mockRestore();
  });
});

describe('a tap on a field in a sheet: focused without iOS moving the page (12.12.2026)', () => {
  function setup() {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    const { content } = sheet(300);
    content.scrollTo = vi.fn() as unknown as typeof content.scrollTo;
    const field = document.getElementById('where') as HTMLInputElement;
    const focus = vi.spyOn(field, 'focus');
    return { field, focus };
  }

  it('focuses with preventScroll and keeps the tap from iOS', () => {
    const { field, focus } = setup();
    fireEvent.touchStart(field, { touches: [{ clientX: 10, clientY: 10 }] });
    const end = fireEvent.touchEnd(field, { touches: [] });
    expect(end).toBe(false); // default prevented
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('leaves a drag, a date picker and the field already typed in to iOS', () => {
    const { field, focus } = setup();
    fireEvent.touchStart(field, { touches: [{ clientX: 10, clientY: 10 }] });
    fireEvent.touchMove(field, { touches: [{ clientX: 10, clientY: 40 }] });
    expect(fireEvent.touchEnd(field, { touches: [] })).toBe(true);
    const date = document.getElementById('date')!;
    fireEvent.touchStart(date, { touches: [{ clientX: 10, clientY: 10 }] });
    expect(fireEvent.touchEnd(date, { touches: [] })).toBe(true);
    field.focus();
    focus.mockClear();
    fireEvent.touchStart(field, { touches: [{ clientX: 10, clientY: 10 }] });
    expect(fireEvent.touchEnd(field, { touches: [] })).toBe(true);
    expect(focus).not.toHaveBeenCalled();
  });
});

describe('the composer on the phone: iOS does not move the page (16.12.2026)', () => {
  function composer() {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <div data-composer-panels>
        <input id="subject" />
        <div id="text" contenteditable="true"><p id="line">Hello <a id="link" href="#x">there</a></p></div>
      </div>`);
    return {
      subject: document.getElementById('subject') as HTMLInputElement,
      text: document.getElementById('text') as HTMLElement,
    };
  }

  it('focuses Subject itself, without iOS moving the page', () => {
    const { subject } = composer();
    const focus = vi.spyOn(subject, 'focus');
    fireEvent.touchStart(subject, { touches: [{ clientX: 20, clientY: 300 }] });
    expect(fireEvent.touchEnd(subject, { touches: [] })).toBe(false);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('with the keyboard closed: opens it on the small field at the top, then puts the caret where the text was tapped', () => {
    const listeners: Record<string, () => void> = {};
    const vv = { height: 793, offsetTop: 0, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 793 });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <div data-composer-panels><div id="text" contenteditable="true"><p id="line">Hello</p></div></div>`);
    const text = document.getElementById('text')!;
    const line = document.getElementById('line')!;
    const range = document.createRange();
    range.setStart(line.firstChild!, 3);
    range.collapse(true);
    const fromPoint = vi.fn(() => range);
    Object.defineProperty(document, 'caretRangeFromPoint', { configurable: true, value: fromPoint });
    const focus = vi.spyOn(text, 'focus');
    fireEvent.touchStart(line, { touches: [{ clientX: 40, clientY: 420 }] });
    expect(fireEvent.touchEnd(line, { touches: [] })).toBe(false);
    expect(fromPoint).toHaveBeenCalledWith(40, 420);
    expect(focus).not.toHaveBeenCalled();
    expect(document.activeElement?.hasAttribute('data-kito-focus-proxy')).toBe(true);
    // the keyboard is up; two frames later the focus goes into the text
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
    vv.height = 424;
    listeners.resize();
    raf.mockRestore();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    const sel = document.getSelection()!;
    expect(sel.anchorNode).toBe(line.firstChild);
    expect(sel.anchorOffset).toBe(3);
    delete (document as unknown as Record<string, unknown>).caretRangeFromPoint;
    vv.height = 793;
  });

  it('with the keyboard already up: straight into the text', () => {
    const { text } = composer();
    document.documentElement.setAttribute('data-kito-kb', '');
    const line = document.getElementById('line')!;
    const focus = vi.spyOn(text, 'focus');
    fireEvent.touchStart(line, { touches: [{ clientX: 40, clientY: 420 }] });
    expect(fireEvent.touchEnd(line, { touches: [] })).toBe(false);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('leaves a link in the text, and the text already typed in, to iOS', () => {
    const { text } = composer();
    const link = document.getElementById('link')!;
    fireEvent.touchStart(link, { touches: [{ clientX: 40, clientY: 420 }] });
    expect(fireEvent.touchEnd(link, { touches: [] })).toBe(true);
    text.focus();
    // Typed in: the keyboard is up (without it, the first tap is ours: r7l below).
    document.documentElement.setAttribute('data-kito-kb', '');
    fireEvent.touchStart(text, { touches: [{ clientX: 40, clientY: 420 }] });
    expect(fireEvent.touchEnd(text, { touches: [] })).toBe(true);
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('brings the page back to the top once if iOS moved it anyway', () => {
    vi.useFakeTimers();
    const { subject } = composer();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 177 });
    subject.focus();
    vi.advanceTimersByTime(400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    scrollTo.mockRestore();
  });
});

describe('a swipe with the keyboard up does not push the composer up (16.12.2026)', () => {
  function pane() {
    document.body.innerHTML = `
      <section data-pane>
        <div id="head">head</div>
        <div data-composer-panels><div id="writing" style="overflow-y:auto"><p id="text">text</p></div></div>
      </section>
      <div id="strip">below</div>`;
    const writing = document.getElementById('writing')!;
    Object.defineProperty(writing, 'scrollHeight', { configurable: true, value: 900 });
    Object.defineProperty(writing, 'clientHeight', { configurable: true, value: 300 });
    return { section: document.querySelector('section')!, writing };
  }

  it('lets a list that can scroll that way take the swipe, and keeps the rest from iOS', () => {
    const { section, writing } = pane();
    const text = document.getElementById('text')!;
    writing.scrollTop = 0;
    expect(swipeEscapes(text, section, -20)).toBe(false); // finger up: the text scrolls on
    expect(swipeEscapes(text, section, 20)).toBe(true);   // finger down at the top: would pull the page
    writing.scrollTop = 600;
    expect(swipeEscapes(text, section, -20)).toBe(true);  // finger up at the end: would push the page
    expect(swipeEscapes(document.getElementById('head'), section, -20)).toBe(true);
  });

  it('keeps a swipe on the strip above the keyboard from iOS, only while typing in the composer', () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    pane();
    const strip = document.getElementById('strip')!;
    document.documentElement.removeAttribute('data-kito-kb');
    fireEvent.touchStart(strip, { touches: [{ clientX: 10, clientY: 480 }] });
    expect(fireEvent.touchMove(strip, { touches: [{ clientX: 10, clientY: 400 }] })).toBe(true);
    document.documentElement.setAttribute('data-kito-kb', '');
    fireEvent.touchStart(strip, { touches: [{ clientX: 10, clientY: 480 }] });
    expect(fireEvent.touchMove(strip, { touches: [{ clientX: 10, clientY: 400 }] })).toBe(false);
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('lets the list in a sheet over the composer scroll, and keeps its head from iOS (r5f)', () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    pane();
    document.body.insertAdjacentHTML('beforeend', `
      <div data-kito-dialog-sheet>
        <div id="sheet-head">Add recipients</div>
        <div data-kito-sheet-content id="sheet-list" style="overflow-y:auto"><p id="contact">contact</p></div>
      </div>`);
    const list = document.getElementById('sheet-list')!;
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: 1953 });
    Object.defineProperty(list, 'clientHeight', { configurable: true, value: 736 });
    list.scrollTop = 0;
    const contact = document.getElementById('contact')!;
    const head = document.getElementById('sheet-head')!;
    document.documentElement.setAttribute('data-kito-kb', '');
    fireEvent.touchStart(contact, { touches: [{ clientX: 10, clientY: 480 }] });
    expect(fireEvent.touchMove(contact, { touches: [{ clientX: 10, clientY: 400 }] })).toBe(true);  // finger up: the list scrolls
    fireEvent.touchStart(contact, { touches: [{ clientX: 10, clientY: 400 }] });
    expect(fireEvent.touchMove(contact, { touches: [{ clientX: 10, clientY: 480 }] })).toBe(false); // finger down at the top: kept
    fireEvent.touchStart(head, { touches: [{ clientX: 10, clientY: 480 }] });
    expect(fireEvent.touchMove(head, { touches: [{ clientX: 10, clientY: 400 }] })).toBe(false);    // the head: kept
    document.documentElement.removeAttribute('data-kito-kb');
  });
});

describe('the composer comes back to the top without a tap (16.12.2026: phone unlocked, caret in Subject)', () => {
  it('after iOS moved the page with the keyboard up, and when the page shows again', () => {
    vi.useFakeTimers();
    const listeners: Record<string, () => void> = {};
    const vv = { height: 424, offsetTop: 0, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 793 });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', '<div data-composer-panels><input id="subject" /></div>');
    const subject = document.getElementById('subject') as HTMLInputElement;
    subject.focus();
    vi.advanceTimersByTime(400);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    // iOS brings the keyboard back and moves the page: no tap, no new focus
    vv.offsetTop = 177;
    listeners.scroll();
    listeners.resize();
    expect(scrollTo).not.toHaveBeenCalled(); // not during the move
    vi.advanceTimersByTime(400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    scrollTo.mockClear();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(400);
    expect(scrollTo).toHaveBeenCalledTimes(1);
    scrollTo.mockRestore();
    vv.offsetTop = 0;
  });
});

describe('a tap low in the text: the caret is above the keyboard before it opens (16.12.2026)', () => {
  function writing(caretBottom: number, scrollHeight = 2000) {
    document.body.innerHTML = `
      <section data-pane><div id="writing" style="overflow-y:auto">
        <div id="text" contenteditable="true"><p id="line">Hello</p></div>
      </div></section>`;
    const scroller = document.getElementById('writing')!;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: scrollHeight });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 600 });
    scroller.scrollTop = 0;
    const line = document.getElementById('line')!;
    const range = document.createRange();
    range.setStart(line.firstChild!, 2);
    range.collapse(true);
    (range as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () => ({ bottom: caretBottom } as DOMRect);
    const sel = document.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    return { scroller, text: document.getElementById('text')! };
  }

  it('leaves a caret the keyboard will not cover where it is', () => {
    const { scroller, text } = writing(300);
    expect(keepCaretAboveKeyboard(text, 424)).toBeNull();
    expect(scroller.scrollTop).toBe(0);
  });

  it('moves the text so the caret ends two lines above the keyboard', () => {
    const { scroller, text } = writing(700);
    // limit 424 - 48 = 376: 324 px up
    expect(keepCaretAboveKeyboard(text, 424)).toBeNull();
    expect(scroller.scrollTop).toBe(324);
  });

  it('adds room below a text that cannot scroll that far', () => {
    const { scroller, text } = writing(700, 700); // 100 px of room only
    expect(keepCaretAboveKeyboard(text, 424)).toBe(scroller);
    expect(scroller.style.paddingBottom).toBe('224px');
  });
});

describe('locking the phone closes the keyboard in the composer (16.12.2026, variant A)', () => {
  it('takes the focus out of a composer field when the page goes out of sight', () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', '<div data-composer-panels><input id="subject" /></div><input id="elsewhere" />');
    const subject = document.getElementById('subject') as HTMLInputElement;
    subject.focus();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(document.activeElement).not.toBe(subject);
    const elsewhere = document.getElementById('elsewhere') as HTMLInputElement;
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    elsewhere.focus();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(document.activeElement).toBe(elsewhere); // outside the composer: left alone
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });
});

describe('a tap low in the text: the text moves before the focus arrives (16.12.2026)', () => {
  it('scrolls the text first, then focuses it with the caret at the tap', () => {
    const listeners: Record<string, () => void> = {};
    const vv = { height: 793, offsetTop: 0, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 793 });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <section data-pane><div data-composer-panels><div id="writing" style="overflow-y:auto">
        <div id="text" contenteditable="true"><p id="line">Hello</p></div>
      </div></div></section>`);
    const writing = document.getElementById('writing')!;
    Object.defineProperty(writing, 'scrollHeight', { configurable: true, value: 2000 });
    Object.defineProperty(writing, 'clientHeight', { configurable: true, value: 357 });
    const text = document.getElementById('text')!;
    const line = document.getElementById('line')!;
    const range = document.createRange();
    range.setStart(line.firstChild!, 2);
    range.collapse(true);
    (range as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () => ({ bottom: 700 } as DOMRect);
    Object.defineProperty(document, 'caretRangeFromPoint', { configurable: true, value: () => range });
    const order: string[] = [];
    vi.spyOn(text, 'focus').mockImplementation(() => { order.push('focus at ' + writing.scrollTop); });
    fireEvent.touchStart(line, { touches: [{ clientX: 40, clientY: 700 }] });
    fireEvent.touchEnd(line, { touches: [] });
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
    vv.height = 424;
    listeners.resize();
    raf.mockRestore();
    // 700 - (424 - 48) = 324: moved before the focus
    expect(order).toEqual(['focus at 324']);
    delete (document as unknown as Record<string, unknown>).caretRangeFromPoint;
    vv.height = 793;
  });
});

describe('a text with formatting in a sheet (Signature, Out of office): iOS does not move the sheet (r5g, 17.12.2026)', () => {
  function signatureSheet(height: number) {
    const listeners: Record<string, () => void> = {};
    const vv = { height, offsetTop: 0, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 793 });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <div data-kito-dialog-sheet><div data-kito-sheet-content>
        <div data-kito-signature-editor><div id="sig" contenteditable="true"><p id="sigline">Lena</p></div></div>
      </div></div>`);
    const text = document.getElementById('sig') as HTMLElement;
    // jsdom has no isContentEditable; Safari reports it for the editor
    Object.defineProperty(text, 'isContentEditable', { configurable: true, value: true });
    return { vv, listeners, text, line: document.getElementById('sigline') as HTMLElement };
  }

  it('with the keyboard closed: keeps the tap from iOS, opens the keyboard on the small field, then goes into the text', () => {
    const { vv, listeners, text, line } = signatureSheet(793);
    const range = document.createRange();
    range.setStart(line.firstChild!, 2);
    range.collapse(true);
    Object.defineProperty(document, 'caretRangeFromPoint', { configurable: true, value: vi.fn(() => range) });
    const focus = vi.spyOn(text, 'focus');
    fireEvent.touchStart(line, { touches: [{ clientX: 40, clientY: 250 }] });
    expect(fireEvent.touchEnd(line, { touches: [] })).toBe(false);
    expect(focus).not.toHaveBeenCalled();
    expect(document.activeElement?.hasAttribute('data-kito-focus-proxy')).toBe(true);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
    vv.height = 424;
    listeners.resize();
    raf.mockRestore();
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.getSelection()!.anchorOffset).toBe(2);
    delete (document as unknown as Record<string, unknown>).caretRangeFromPoint;
  });

  it('with the keyboard already up: straight into the text', () => {
    const { text, line } = signatureSheet(424);
    document.documentElement.setAttribute('data-kito-kb', '');
    const focus = vi.spyOn(text, 'focus');
    fireEvent.touchStart(line, { touches: [{ clientX: 40, clientY: 250 }] });
    expect(fireEvent.touchEnd(line, { touches: [] })).toBe(false);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('brings the page back once if iOS moved it anyway while a sheet is open', () => {
    vi.useFakeTimers();
    const { text } = signatureSheet(424);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 56 });
    text.focus();
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(400);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    document.documentElement.removeAttribute('data-kito-kb');
    scrollTo.mockRestore();
  });
});

describe('locking the phone closes the keyboard in sheets too (r5h, 17.12.2026, variant A)', () => {
  it('takes the focus out of a field or a text with formatting in a sheet when the page goes out of sight', () => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <div data-kito-dialog-sheet><div data-kito-sheet-content>
        <textarea id="notes"></textarea>
        <div data-kito-signature-editor><div id="sig2" contenteditable="true"><p>Lena</p></div></div>
      </div></div>`);
    for (const id of ['notes', 'sig2']) {
      const field = document.getElementById(id) as HTMLElement;
      if (id === 'sig2') field.tabIndex = 0; // jsdom: a contenteditable takes the focus only with a tabindex
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      field.focus();
      expect(document.activeElement).toBe(field);
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
      expect(document.activeElement).not.toBe(field);
    }
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  });
});

describe('a swipe with the keyboard up does not push a sheet up either (r5h, 17.12.2026: New folder)', () => {
  function sheet(listHeight: number) {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    document.body.innerHTML = `
      <div id="page">page</div>
      <div data-kito-dialog-sheet>
        <div id="sheet-head">New folder</div>
        <div data-kito-sheet-content id="sheet-content" style="overflow-y:auto"><input id="name" /><p id="row">row</p></div>
      </div>`;
    const content = document.getElementById('sheet-content')!;
    Object.defineProperty(content, 'scrollHeight', { configurable: true, value: listHeight });
    Object.defineProperty(content, 'clientHeight', { configurable: true, value: 300 });
    content.scrollTop = 0;
  }
  function swipe(id: string, from: number, to: number) {
    const el = document.getElementById(id)!;
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: from }] });
    return fireEvent.touchMove(el, { touches: [{ clientX: 10, clientY: to }] });
  }

  it('keeps every swipe from iOS where the sheet has nothing to scroll, only while the keyboard is up', () => {
    sheet(300);
    expect(swipe('row', 400, 300)).toBe(true); // keyboard closed: left to iOS
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(swipe('row', 400, 300)).toBe(false);
    expect(swipe('sheet-head', 400, 300)).toBe(false);
    expect(swipe('page', 400, 300)).toBe(false);
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('lets the sheet\'s own content scroll where it can (a contact\'s fields)', () => {
    sheet(900);
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(swipe('row', 400, 300)).toBe(true);  // finger up: the content scrolls on
    expect(swipe('row', 300, 400)).toBe(false); // finger down at the top: kept
    expect(swipe('sheet-head', 400, 300)).toBe(false);
    document.documentElement.removeAttribute('data-kito-kb');
  });
});

describe('a swipe with the keyboard up does not push a page of the app up (r5i, 17.12.2026: Contacts, search without hits)', () => {
  function page(listHeight: number, nav = true) {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: { height: 424, offsetTop: 0, addEventListener() {}, removeEventListener() {} } });
    render(<KitoKeyboardHost />);
    document.body.innerHTML = `
      <main data-pane="main">
        <div id="search"><input id="q" /></div>
        <div id="list" style="overflow-y:auto"><p id="empty">No contacts match your search</p></div>
      </main>
      ${nav ? '<nav data-mobile-navigation=""></nav>' : ''}`;
    const list = document.getElementById('list')!;
    Object.defineProperty(list, 'scrollHeight', { configurable: true, value: listHeight });
    Object.defineProperty(list, 'clientHeight', { configurable: true, value: 300 });
    list.scrollTop = 0;
  }
  function swipe(id: string, from: number, to: number) {
    const el = document.getElementById(id)!;
    fireEvent.touchStart(el, { touches: [{ clientX: 10, clientY: from }] });
    return fireEvent.touchMove(el, { touches: [{ clientX: 10, clientY: to }] });
  }

  it('keeps the swipe from iOS where nothing can scroll, only while the keyboard is up', () => {
    page(300);
    expect(swipe('empty', 400, 300)).toBe(true); // keyboard closed: left to iOS
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(swipe('empty', 400, 300)).toBe(false);
    expect(swipe('search', 400, 300)).toBe(false);
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('lets a list with hits scroll as before', () => {
    page(900);
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(swipe('empty', 400, 300)).toBe(true);  // finger up: the list scrolls on
    expect(swipe('empty', 300, 400)).toBe(false); // finger down at the top: kept
    document.documentElement.removeAttribute('data-kito-kb');
  });

  it('leaves the sign-in page (no navigation bar) to iOS', () => {
    page(300, false);
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(swipe('empty', 400, 300)).toBe(true);
    document.documentElement.removeAttribute('data-kito-kb');
  });
});

describe('moving between the composer fields with the keys above the keyboard (r6v)', () => {
  it('counts as such a move: keyboard up, in the composer, no finger just before', async () => {
    const { isArrowFocus, KITO_ARROW_TOUCH_GAP } = await import('../kito-keyboard-host');
    expect(isArrowFocus(true, true, KITO_ARROW_TOUCH_GAP + 1)).toBe(true);
    expect(isArrowFocus(true, true, Infinity)).toBe(true);
  });
  it('a tap, a closed keyboard or a field outside the composer is not', async () => {
    const { isArrowFocus } = await import('../kito-keyboard-host');
    expect(isArrowFocus(true, true, 120)).toBe(false);
    expect(isArrowFocus(false, true, Infinity)).toBe(false);
    expect(isArrowFocus(true, false, Infinity)).toBe(false);
  });
});

describe('the text has the focus before the keyboard is there, with attachments above it (r7l, 23.12.2026)', () => {
  function open(caretBottom: number) {
    const listeners: Record<string, () => void> = {};
    const vv = { height: 793, offsetTop: 0, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 793 });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <div data-composer-panels><div id="main" style="overflow-y:auto"><input id="subject" /><div id="text" contenteditable="true"><p id="line">Hello</p></div></div></div>`);
    const main = document.getElementById('main')!;
    Object.defineProperty(main, 'scrollHeight', { configurable: true, value: 2000 });
    Object.defineProperty(main, 'clientHeight', { configurable: true, value: 424 });
    // jsdom has no isContentEditable.
    Object.defineProperty(document.getElementById('text')!, 'isContentEditable', { configurable: true, value: true });
    const range = document.createRange();
    range.setStart(document.getElementById('line')!.firstChild!, 2);
    range.collapse(true);
    range.getBoundingClientRect = () => ({ bottom: caretBottom - main.scrollTop, top: caretBottom - main.scrollTop - 23 }) as DOMRect;
    vi.spyOn(document, 'getSelection').mockReturnValue({ rangeCount: 1, getRangeAt: () => range, removeAllRanges() {}, addRange() {} } as unknown as Selection);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
    const page = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    return { main, page, text: document.getElementById('text')!, subject: document.getElementById('subject')!, keyboard: (up: boolean) => { vv.height = up ? 424 : 793; listeners.resize(); } };
  }
  afterEach(() => { vi.restoreAllMocks(); document.documentElement.removeAttribute('data-kito-kb'); });

  it('the keyboard comes with the focus the app set: the message scrolls so the caret is seen, the page does not', () => {
    const { main, page, text, keyboard } = open(600);
    text.focus();
    expect(main.scrollTop).toBe(0);
    keyboard(true);
    expect(main.scrollTop).toBe(600 - (424 - 48));
    expect(page).not.toHaveBeenCalled();
  });

  it('a caret in sight stays where it is', () => {
    const { main, text, keyboard } = open(300);
    text.focus();
    keyboard(true);
    expect(main.scrollTop).toBe(0);
  });

  it('the first tap in a text that has the focus without a keyboard is ours, the next ones are iOS\'s', () => {
    const { text, keyboard } = open(600);
    text.focus();
    const tap = () => { fireEvent.touchStart(text, { touches: [{ clientX: 40, clientY: 420 }] }); return fireEvent.touchEnd(text, { touches: [] }); };
    expect(tap()).toBe(false);
    expect(document.activeElement?.hasAttribute('data-kito-focus-proxy')).toBe(true);
    keyboard(true);
    expect(document.activeElement).toBe(text);
    expect(tap()).toBe(true);
    // A hardware keyboard: nothing covers the page, but the text is typed in - its taps stay iOS's.
    keyboard(false);
    expect(document.activeElement).toBe(text);
    expect(tap()).toBe(true);
    text.blur();
    text.focus();
    expect(tap()).toBe(false);
  });

  it('from Subject into the text with the keys above the keyboard: the caret is seen', () => {
    const { main, text, subject, keyboard } = open(600);
    subject.focus();
    keyboard(true);
    expect(main.scrollTop).toBe(0);
    text.focus();
    expect(main.scrollTop).toBe(600 - (424 - 48));
  });
});

describe("a contact's note in the contact view: as the composer's text (r7t, 24.12.2026)", () => {
  it('opens the keyboard on the small field, moves the note above it, then puts the caret at the tap', () => {
    const listeners: Record<string, () => void> = {};
    const vv = { height: 793, offsetTop: 0, addEventListener: (type: string, fn: () => void) => { listeners[type] = fn; }, removeEventListener() {} };
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }) });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 793 });
    render(<KitoKeyboardHost />);
    document.body.insertAdjacentHTML('beforeend', `
      <div id="page" data-kito-cv-page style="overflow-y:auto"><div id="note" data-kito-cv-note-field contenteditable="plaintext-only">Hello</div></div>`);
    const page = document.getElementById('page')!;
    Object.defineProperty(page, 'scrollHeight', { configurable: true, value: 1200 });
    Object.defineProperty(page, 'clientHeight', { configurable: true, value: 424 });
    const note = document.getElementById('note')!;
    const range = document.createRange();
    range.setStart(note.firstChild!, 4);
    range.collapse(true);
    (range as unknown as { getBoundingClientRect: () => DOMRect }).getBoundingClientRect = () => ({ bottom: 600 } as DOMRect);
    Object.defineProperty(document, 'caretRangeFromPoint', { configurable: true, value: () => range });
    const order: string[] = [];
    const focus = note.focus.bind(note);
    vi.spyOn(note, 'focus').mockImplementation((options) => { order.push(`focus at ${page.scrollTop}`); focus(options); });
    fireEvent.touchStart(note, { touches: [{ clientX: 40, clientY: 600 }] });
    expect(fireEvent.touchEnd(note, { touches: [] })).toBe(false);
    expect(order).toEqual([]);
    expect(document.activeElement?.hasAttribute('data-kito-focus-proxy')).toBe(true);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { cb(0); return 0; });
    vv.height = 424;
    listeners.resize();
    raf.mockRestore();
    // 600 - (424 - 48) = 224: moved before the focus.
    expect(order).toEqual(['focus at 224']);
    expect(document.getSelection()!.anchorOffset).toBe(4);
    delete (document as unknown as Record<string, unknown>).caretRangeFromPoint;
    vv.height = 793;
  });
});
