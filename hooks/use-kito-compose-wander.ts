"use client";

import { useEffect } from "react";
import { canSubjectWander, mix, subjectWanderProgress, subjectWanderSnapTarget, subjectWanderStep } from "@/lib/kito-subject-wander";

/**
 * kitomail (r6t, 20.12.2026, phone, Mizu): in the composer the subject stands as the title over
 * the fields and wanders into the head with the scroll, as the reader's subject does (r4q/r4r,
 * lib/kito-subject-wander.ts): one text (data-kito-subject-ghost, in the head) makes the whole
 * way - it starts on the title, grows smaller to the head's size (data-kito-compose-title-slot),
 * moves to the middle between X and the buttons and arrives there; a second line fades. A draft
 * too short to scroll that far keeps its title in place.
 *
 * Kept from the keyboard work (components/providers/kito-keyboard-host.tsx), which moves the
 * text itself so the caret stays above the keyboard: a halfway scroll settles at the nearer end
 * only when a finger scrolled and no keyboard is up (html[data-kito-kb]). With the keyboard up
 * the subject only follows the scroll. Nothing here moves the page, focuses or blurs.
 *
 * The head lies over the content as the reader's glass band (kitomail.css); its height is handed
 * to the stylesheet as --kito-compose-head on the composer (`host`).
 */

/** Room between the head's buttons and the subject arrived there (px). */
export const KITO_COMPOSE_TITLE_GAP = 12;

/**
 * kitomail (r6u, 21.12.2026): the room a draft needs below its end so the subject can always
 * wander into the head, also a short one that fits the screen (variant A). Without it a short
 * draft kept its title in place under the head's glass band, which blurred it; the keyboard,
 * making the composer scroll, then switched to the sharp wandering subject.
 * `view` is the composer's visible height, `content` the height of what it holds without this
 * room, `distance` the subject's way into the head. Rounded up and one pixel more: a fraction
 * short and the subject would not wander.
 */
export function kitoComposeRoom(view: number, content: number, distance: number): number {
  const need = view + Math.ceil(distance) + 1 - content;
  return need > 0 ? Math.ceil(need) : 0;
}

/** Height of what a block holds, measured from its children - not the height it was stretched to. */
function contentHeight(el: HTMLElement): number {
  const top = el.getBoundingClientRect().top;
  let bottom = 0;
  for (const child of Array.from(el.children)) {
    if (!(child instanceof HTMLElement)) continue;
    const style = getComputedStyle(child);
    if (style.position === "absolute" || style.position === "fixed" || style.display === "none") continue;
    bottom = Math.max(bottom, child.getBoundingClientRect().bottom + (parseFloat(style.marginBottom) || 0) - top);
  }
  return bottom + (parseFloat(getComputedStyle(el).paddingBottom) || 0);
}

/** Whether a scroll that stopped halfway may settle: a finger scrolled, it rests, no keyboard. */
export function kitoComposeMaySettle(doc: Document, fingerMoved: boolean, touching: number): boolean {
  return fingerMoved && touching === 0 && !doc.documentElement.hasAttribute("data-kito-kb");
}

/** Where the subject arrives in the head, between X and the buttons, in the head's pixels. */
export function kitoComposeTitlePlace(head: DOMRect, close: DOMRect | null, actions: DOMRect | null): { left: number; right: number } {
  const left = (close ? close.right : head.left) - head.left + KITO_COMPOSE_TITLE_GAP;
  const right = (actions ? actions.left : head.right) - head.left - KITO_COMPOSE_TITLE_GAP;
  return right > left ? { left, right } : { left: 0, right: head.width };
}

interface Options {
  enabled: boolean;
  host: HTMLElement | null;
  header: HTMLElement | null;
  main: HTMLElement | null;
  /** Changes when the subject's text changes: measure again. */
  subjectKey: string;
}

export function useKitoComposeWander({ enabled, host, header, main, subjectKey }: Options) {
  useEffect(() => {
    if (!enabled || !host || !header || !main) return;
    const heading = main.querySelector<HTMLElement>("[data-kito-compose-title]");
    const ghost = header.querySelector<HTMLElement>("[data-kito-subject-ghost]");
    const slot = header.querySelector<HTMLElement>("[data-kito-compose-title-slot]");
    if (!heading || !ghost || !slot) return;
    const way = { top0: 0, left0: 0, width0: 0, size0: 0, line0: 0, top1: 0, mid1: 0, width1: 0, size1: 0, line1: 0 };
    let distance = 0;
    let wander = false;
    let frame = 0;
    let touching = 0;
    let fingerMoved = false;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;

    const draw = () => {
      frame = 0;
      const p = wander ? subjectWanderProgress(main.scrollTop, distance) : 0;
      const step = subjectWanderStep(p);
      const line = mix(way.line0, way.line1, step.move);
      ghost.style.fontSize = `${mix(way.size0, way.size1, step.move).toFixed(2)}px`;
      ghost.style.lineHeight = `${line.toFixed(2)}px`;
      ghost.style.maxWidth = `${mix(way.width0, way.width1, step.move).toFixed(1)}px`;
      host.toggleAttribute("data-kito-subject-arrived", step.arrived);
      const width = ghost.offsetWidth;
      ghost.style.left = `${mix(way.left0, way.mid1 - width / 2, step.move).toFixed(1)}px`;
      ghost.style.top = `${mix(way.top0, way.top1, step.move).toFixed(1)}px`;
      host.style.setProperty("--kito-subject-line", `${line.toFixed(2)}px`);
      host.style.setProperty("--kito-subject-rest", step.rest.toFixed(3));
    };

    const measure = () => {
      host.style.setProperty("--kito-compose-head", `${header.offsetHeight}px`);
      const headRect = header.getBoundingClientRect();
      const mainRect = main.getBoundingClientRect();
      const headingRect = heading.getBoundingClientRect();
      const close = header.querySelector<HTMLElement>('button[data-testid="composer-close"]');
      const actions = header.querySelector<HTMLElement>("[data-kito-compose-actions]");
      const place = kitoComposeTitlePlace(headRect, close?.getBoundingClientRect() ?? null, actions?.getBoundingClientRect() ?? null);
      const middle = close ? close.getBoundingClientRect() : headRect;
      // Safari leaves the font shorthand empty: the parts one by one.
      const start = getComputedStyle(heading);
      const end = getComputedStyle(slot);
      way.size0 = parseFloat(start.fontSize) || 0;
      way.line0 = parseFloat(start.lineHeight) || way.size0 * 1.25;
      way.size1 = parseFloat(end.fontSize) || way.size0;
      way.line1 = parseFloat(end.lineHeight) || way.size1 * 1.25;
      way.top0 = headingRect.top - mainRect.top + main.scrollTop + (mainRect.top - headRect.top);
      way.left0 = headingRect.left - headRect.left;
      way.width0 = headingRect.width;
      way.top1 = middle.top + middle.height / 2 - headRect.top - way.line1 / 2;
      way.mid1 = (place.left + place.right) / 2;
      way.width1 = place.right - place.left;
      ghost.style.letterSpacing = start.letterSpacing;
      distance = Math.max(0, way.top0 - way.top1);
      // The room below (r6u): what the composer holds - its top room for the head, title, fields,
      // the text at its own height and the room under the floating bar (kitomail.css, main::after) -
      // against what it shows. The keyboard's own room (kito-keyboard-host.tsx, padding at the
      // bottom) is left out: it comes on top, so the caret still gets above the keyboard.
      const roomNow = parseFloat(main.style.getPropertyValue("--kito-compose-room")) || 0;
      const after = parseFloat(getComputedStyle(main, "::after").height) || 0;
      let content = (parseFloat(getComputedStyle(main).paddingTop) || 0) + Math.max(0, after - roomNow);
      for (const child of Array.from(main.children)) {
        if (!(child instanceof HTMLElement)) continue;
        const style = getComputedStyle(child);
        if (style.position === "absolute" || style.position === "fixed" || style.display === "none") continue;
        content += (child.hasAttribute("data-composer-writing") ? contentHeight(child) : child.offsetHeight)
          + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0);
      }
      const room = kitoComposeRoom(main.clientHeight, content, distance);
      if (room !== roomNow) main.style.setProperty("--kito-compose-room", `${room}px`);
      wander = canSubjectWander(main.scrollHeight - main.clientHeight, distance);
      host.toggleAttribute("data-kito-subject-wander", wander);
      draw();
    };

    const settle = () => {
      if (!wander || !kitoComposeMaySettle(document, fingerMoved, touching)) return;
      fingerMoved = false;
      const target = subjectWanderSnapTarget(main.scrollTop, distance);
      if (target === null) return;
      const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      main.scrollTo({ top: target, behavior: reduce ? "auto" : "smooth" });
    };
    const hasScrollEnd = "onscrollend" in main;
    const settleLater = () => {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 140);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(draw);
      if (!hasScrollEnd) settleLater();
    };
    const onTouchStart = (e: TouchEvent) => { touching = e.touches.length; };
    const onTouchMove = () => { fingerMoved = true; };
    const onTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length;
      if (!hasScrollEnd && touching === 0) settleLater();
    };

    measure();
    main.addEventListener("scroll", onScroll, { passive: true });
    if (hasScrollEnd) main.addEventListener("scrollend", settle);
    main.addEventListener("touchstart", onTouchStart, { passive: true });
    main.addEventListener("touchmove", onTouchMove, { passive: true });
    main.addEventListener("touchend", onTouchEnd, { passive: true });
    main.addEventListener("touchcancel", onTouchEnd, { passive: true });
    // The keyboard, a growing text, pictures, the phone turning: the way changes.
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => measure());
    ro?.observe(main);
    for (const child of Array.from(main.children)) {
      ro?.observe(child);
      // The text growing or shrinking while it is shorter than the screen (typing, a signature
      // loading): the room below follows, so the subject keeps its way and nothing jumps.
      if (child.hasAttribute("data-composer-writing")) for (const part of Array.from(child.children)) ro?.observe(part);
    }
    ro?.observe(heading);
    ro?.observe(header);
    return () => {
      ro?.disconnect();
      main.removeEventListener("scroll", onScroll);
      if (hasScrollEnd) main.removeEventListener("scrollend", settle);
      main.removeEventListener("touchstart", onTouchStart);
      main.removeEventListener("touchmove", onTouchMove);
      main.removeEventListener("touchend", onTouchEnd);
      main.removeEventListener("touchcancel", onTouchEnd);
      if (frame) cancelAnimationFrame(frame);
      if (settleTimer) clearTimeout(settleTimer);
      host.removeAttribute("data-kito-subject-wander");
      host.removeAttribute("data-kito-subject-arrived");
      for (const name of ["--kito-subject-line", "--kito-subject-rest", "--kito-compose-head"]) host.style.removeProperty(name);
      main.style.removeProperty("--kito-compose-room");
      for (const name of ["fontSize", "lineHeight", "maxWidth", "left", "top", "letterSpacing"] as const) ghost.style[name] = "";
    };
  }, [enabled, host, header, main, subjectKey]);
}
