import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import React, { useState } from 'react';
import { KITO_COMPOSE_TITLE_GAP, kitoComposeMaySettle, kitoComposeRoom, kitoComposeTitlePlace, useKitoComposeWander } from '../use-kito-compose-wander';

// kitomail (r6t, 20.12.2026): the composer's subject wanders into the head like the reader's -
// and never moves the page while the keyboard is up (kito-keyboard-host.tsx does that).

const rect = (left: number, right: number, top = 0, bottom = 52) =>
  ({ left, right, top, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON() {} }) as DOMRect;

afterEach(() => { document.documentElement.removeAttribute('data-kito-kb'); document.body.innerHTML = ''; });

describe('a halfway scroll settles only without the keyboard', () => {
  it('settles after a finger scrolled and let go', () => {
    expect(kitoComposeMaySettle(document, true, 0)).toBe(true);
  });
  it('never while a finger rests, or when the scroll did not come from a finger', () => {
    expect(kitoComposeMaySettle(document, true, 1)).toBe(false);
    expect(kitoComposeMaySettle(document, false, 0)).toBe(false);
  });
  it('never while the keyboard is up', () => {
    document.documentElement.setAttribute('data-kito-kb', '');
    expect(kitoComposeMaySettle(document, true, 0)).toBe(false);
  });
});

describe('a short draft gets room below, so the subject always wanders (r6u)', () => {
  it('adds what is missing to scroll the whole way, rounded up and one pixel more', () => {
    // shows 600, holds 500, the way is 50.4: 600 + 51 + 1 - 500 = 152
    expect(kitoComposeRoom(600, 500, 50.4)).toBe(152);
  });
  it('the room lets the composer scroll at least the way', () => {
    for (const [view, content, way] of [[734, 610.5, 63.2], [420, 390, 63.7], [600, 599.9, 16]] as const) {
      const room = kitoComposeRoom(view, content, way);
      expect(Math.floor(content + room) - view).toBeGreaterThanOrEqual(way);
    }
  });
  it('adds nothing to a draft long enough', () => {
    expect(kitoComposeRoom(600, 900, 60)).toBe(0);
    expect(kitoComposeRoom(600, 661, 59.2)).toBe(0);
  });
});

describe('the subject arrives between X and the buttons', () => {
  it('keeps the gap to both', () => {
    expect(kitoComposeTitlePlace(rect(0, 393), rect(16, 56), rect(260, 377))).toEqual({ left: 56 + KITO_COMPOSE_TITLE_GAP, right: 260 - KITO_COMPOSE_TITLE_GAP });
  });
  it('takes the whole head when there is no room', () => {
    expect(kitoComposeTitlePlace(rect(0, 393), rect(16, 200), rect(190, 377))).toEqual({ left: 0, right: 393 });
  });
});

function Composer({ enabled }: { enabled: boolean }) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [header, setHeader] = useState<HTMLDivElement | null>(null);
  const [main, setMain] = useState<HTMLDivElement | null>(null);
  useKitoComposeWander({ enabled, host, header, main, subjectKey: 'Hallo' });
  return (
    <div ref={setHost} data-testid="host">
      <div ref={setHeader}>
        <span data-kito-compose-title-slot="" />
        <span data-kito-subject-ghost="">Hallo</span>
      </div>
      <div ref={setMain} data-testid="main"><div data-kito-compose-title-row=""><h2 data-kito-compose-title="">Hallo</h2></div></div>
    </div>
  );
}

describe('the hook', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return this.hasAttribute('data-kito-compose-title') ? rect(16, 377, 120, 148) : rect(0, 393, 0, 52);
    });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(2000);
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('marks the composer and hands the head height to the stylesheet; cleans up', () => {
    const { getByTestId, rerender } = render(<Composer enabled />);
    const host = getByTestId('host');
    expect(host.hasAttribute('data-kito-subject-wander')).toBe(true);
    expect(host.style.getPropertyValue('--kito-compose-head')).toMatch(/px$/);
    const main = getByTestId('main');
    expect(main.style.getPropertyValue('--kito-compose-room')).toMatch(/^\d+px$/);
    rerender(<Composer enabled={false} />);
    expect(main.style.getPropertyValue('--kito-compose-room')).toBe('');
    expect(host.hasAttribute('data-kito-subject-wander')).toBe(false);
    expect(host.style.getPropertyValue('--kito-compose-head')).toBe('');
  });
  it('does nothing when off', () => {
    const { getByTestId } = render(<Composer enabled={false} />);
    expect(getByTestId('host').hasAttribute('data-kito-subject-wander')).toBe(false);
  });
});
