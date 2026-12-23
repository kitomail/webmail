"use client";

import { useEffect, useRef } from "react";

/** Room between the head and a card brought back into view. */
const CARD_GAP = 12;

/**
 * kitomail (r7l, 23.12.2026, phone, Mizu): how far the composer has to scroll back so that a card
 * that scrolled away under the head shows again; 0 while it is in sight (or further down).
 */
export function attachmentScrollBack(cardTop: number, headBottom: number): number {
  const over = headBottom + CARD_GAP - cardTop;
  return over > 1 ? Math.ceil(over) : 0;
}

/**
 * kitomail (r7l): the attachments scroll with the message. A file attached further down in a long
 * text would arrive out of sight, so the composer goes back to it - only when one was added, only
 * upwards, and never with the keyboard open. Only the composer's own list scrolls: scrollIntoView
 * would move the page too, and the head with it (see kito-keyboard-host.tsx).
 */
export function useKitoAttachmentInView(enabled: boolean, main: HTMLElement | null, header: HTMLElement | null, count: number) {
  const before = useRef(count);
  useEffect(() => {
    const added = count > before.current;
    before.current = count;
    if (!enabled || !added || !main || !header) return;
    if (document.documentElement.hasAttribute("data-kito-kb")) return;
    const card = main.querySelector<HTMLElement>('[data-testid="composer-attachments"]')?.lastElementChild;
    if (!card) return;
    const back = attachmentScrollBack(card.getBoundingClientRect().top, header.getBoundingClientRect().bottom);
    if (!back) return;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    main.scrollTo?.({ top: Math.max(0, main.scrollTop - back), behavior: reduce ? "auto" : "smooth" });
  }, [enabled, main, header, count]);
}
