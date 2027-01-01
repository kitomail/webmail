import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachmentScrollBack, useKitoAttachmentInView } from '../use-kito-attachment-in-view';

const box = (top: number, bottom: number) => ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) }) as DOMRect;

describe('kitomail: a file attached further down in the message comes into view (r7l)', () => {
  let main: HTMLElement;
  let header: HTMLElement;
  let scrollTo: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    main = document.createElement('div');
    main.innerHTML = '<div data-testid="composer-attachments"><div></div><div></div></div>';
    header = document.createElement('div');
    header.getBoundingClientRect = () => box(0, 120);
    scrollTo = vi.fn();
    main.scrollTo = scrollTo as unknown as typeof main.scrollTo;
    main.scrollTop = 700;
  });
  afterEach(() => { document.documentElement.removeAttribute('data-kito-kb'); });
  const cardAt = (top: number) => { (main.querySelector('[data-testid="composer-attachments"]')!.lastElementChild as HTMLElement).getBoundingClientRect = () => box(top, top + 48); };
  const run = (enabled = true, first = 1) => renderHook(({ n }) => useKitoAttachmentInView(enabled, main, header, n), { initialProps: { n: first } });

  it('counts only what lies above the head', () => {
    expect(attachmentScrollBack(-268, 120)).toBe(400);
    expect(attachmentScrollBack(132, 120)).toBe(0);
    expect(attachmentScrollBack(900, 120)).toBe(0);
  });

  it('scrolls the composer back to the new card, and nothing but the composer', () => {
    cardAt(-268);
    const page = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { rerender } = run();
    rerender({ n: 2 });
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo.mock.calls[0][0].top).toBe(300);
    expect(page).not.toHaveBeenCalled();
    page.mockRestore();
  });

  it('stays where it is on opening, on removing, with the card in sight, with the keyboard open and off the phone', () => {
    cardAt(-268);
    const first = run(true, 3);
    first.rerender({ n: 2 });
    expect(scrollTo).not.toHaveBeenCalled();
    cardAt(400);
    first.rerender({ n: 3 });
    expect(scrollTo).not.toHaveBeenCalled();
    cardAt(-268);
    document.documentElement.setAttribute('data-kito-kb', '');
    first.rerender({ n: 4 });
    expect(scrollTo).not.toHaveBeenCalled();
    document.documentElement.removeAttribute('data-kito-kb');
    run(false).rerender({ n: 2 });
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
