"use client";

import { useEffect } from "react";
import { kitoFrames, kitoTextMarked } from "@/components/providers/kito-read-bars";
import { KITO_LINE_MOVING, KITO_LINE_SWING_MS, lineSnapFrames, lineSnapRoom, lineSnapTarget, messageLinePositions } from "@/lib/kito-line-snap";
import { canSubjectWander, mix, subjectWanderProgress, subjectWanderSnapTarget, subjectWanderStep } from "@/lib/kito-subject-wander";

/**
 * kitomail: the subject of the open message on the phone. It scrolls with the message and hands
 * its place to the title in the top bar; with Mizu it wanders there, and the line above a
 * message settles at the glass head. `root` is the reader, `phone` its phone view.
 */
export function useKitoReaderSubject({ root, phone, mizu, emailId: subjectEmailId }: {
  root: HTMLElement | null;
  phone: boolean;
  mizu: boolean;
  emailId: string | undefined;
}) {
  // kitomail: on the phone the subject scrolls with the message. Once it has
  // gone under the toolbar, the root carries data-subject-out and the
  // toolbar shows the subject instead (kitomail.css draws the change).
  useEffect(() => {
    if (!phone || !root || typeof IntersectionObserver === 'undefined') return;
    const scroll = root.querySelector<HTMLElement>('[data-reader-scroll]');
    const heading = scroll?.querySelector<HTMLElement>('[data-reader-subject] h2');
    if (!scroll || !heading) return;
    const bar = root.querySelector<HTMLElement>('[data-viewer-top-toolbar]');
    const barHeight = bar ? Math.round(bar.getBoundingClientRect().height) : 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry) return;
      const out = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0) + barHeight + 1;
      root.toggleAttribute('data-subject-out', out);
    }, { root: scroll, rootMargin: `-${barHeight}px 0px 0px 0px`, threshold: 0 });
    observer.observe(heading);
    return () => {
      observer.disconnect();
      root.removeAttribute('data-subject-out');
    };
  }, [phone, root, subjectEmailId]);
  // kitomail (Mizu, r4q/r4r): the subject wanders into the top bar with the
  // scroll. One text makes the whole way (data-kito-subject-ghost, in the bar
  // and above its glass, so it is never blurred): it starts exactly on the
  // subject, grows smaller to the bar title's size, moves to the middle
  // between the buttons (or to the title's start when kitomail.css sets
  // --kito-subject-align: start on it) and arrives where the title sits; a second line fades
  // on the way. The bar's own title stays hidden (kitomail.css). Too short a
  // message keeps its subject (no data-kito-subject-wander); a scroll that
  // stops halfway settles at the nearer end.
  // r7w: the line above a message settles too, exactly at the glass head's
  // line and with a soft swing (lib/kito-line-snap.ts).
  useEffect(() => {
    if (!phone || !mizu || !root) return;
    const scroll = root.querySelector<HTMLElement>('[data-reader-scroll]');
    const heading = scroll?.querySelector<HTMLElement>('[data-reader-subject] h2');
    const bar = root.querySelector<HTMLElement>('[data-viewer-top-toolbar]');
    const ghost = bar?.querySelector<HTMLElement>('[data-kito-subject-ghost]');
    const title = bar?.querySelector<HTMLElement>('[data-reader-toolbar-title]');
    if (!scroll || !heading || !bar || !ghost || !title) return;
    // Start (on the subject) and end (the bar's title), in the bar's pixels.
    const way = { top0: 0, left0: 0, width0: 0, size0: 0, line0: 0, top1: 0, mid1: 0, width1: 0, size1: 0, line1: 0, atStart: false, start1: 0, rtl: false };
    let distance = 0;
    let wander = false;
    let frame = 0;
    let touching = 0;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const content = scroll.firstElementChild;
    const roomEl = scroll.querySelector<HTMLElement>(':scope > [data-kito-line-room]');
    let swing: Animation | null = null;
    const draw = () => {
      frame = 0;
      const p = wander ? subjectWanderProgress(scroll.scrollTop, distance) : 0;
      const step = subjectWanderStep(p);
      const line = mix(way.line0, way.line1, step.move);
      ghost.style.fontSize = `${mix(way.size0, way.size1, step.move).toFixed(2)}px`;
      ghost.style.lineHeight = `${line.toFixed(2)}px`;
      ghost.style.maxWidth = `${mix(way.width0, way.width1, step.move).toFixed(1)}px`;
      root.toggleAttribute('data-kito-subject-arrived', step.arrived);
      // Its width now, to move its middle to the middle between the buttons,
      // or its start to the title's start.
      const width = ghost.offsetWidth;
      const left1 = way.atStart ? (way.rtl ? way.start1 - width : way.start1) : way.mid1 - width / 2;
      ghost.style.left = `${mix(way.left0, left1, step.move).toFixed(1)}px`;
      ghost.style.top = `${mix(way.top0, way.top1, step.move).toFixed(1)}px`;
      root.style.setProperty('--kito-subject-line', `${line.toFixed(2)}px`);
      root.style.setProperty('--kito-subject-rest', step.rest.toFixed(3));
    };
    const measure = () => {
      watchFrames();
      const barRect = bar.getBoundingClientRect();
      const scrollRect = scroll.getBoundingClientRect();
      // The page's end brings the next line into place where it is short of a few pixels.
      if (roomEl && content && !swing) {
        const end = content.getBoundingClientRect().bottom - scrollRect.bottom + scroll.scrollTop + (parseFloat(getComputedStyle(scroll).paddingBottom) || 0);
        roomEl.style.height = `${lineSnapRoom(messageLinePositions(scroll), end).toFixed(2)}px`;
      }
      const headingRect = heading.getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      // Safari leaves the font shorthand empty: the parts one by one.
      const start = getComputedStyle(heading);
      const end = getComputedStyle(title);
      way.size0 = parseFloat(start.fontSize) || 0;
      way.line0 = parseFloat(start.lineHeight) || way.size0 * 1.25;
      way.size1 = parseFloat(end.fontSize) || way.size0;
      way.line1 = parseFloat(end.lineHeight) || way.size1 * 1.25;
      way.top0 = headingRect.top - scrollRect.top + scroll.scrollTop + (scrollRect.top - barRect.top);
      way.left0 = headingRect.left - barRect.left;
      way.width0 = headingRect.width;
      way.top1 = titleRect.top + titleRect.height / 2 - barRect.top - way.line1 / 2;
      way.mid1 = titleRect.left + titleRect.width / 2 - barRect.left;
      way.atStart = end.getPropertyValue('--kito-subject-align').trim() === 'start';
      way.rtl = end.direction === 'rtl';
      way.start1 = way.rtl
        ? titleRect.right - (parseFloat(end.paddingRight) || 0) - barRect.left
        : titleRect.left + (parseFloat(end.paddingLeft) || 0) - barRect.left;
      way.width1 = titleRect.width;
      ghost.style.letterSpacing = start.letterSpacing;
      distance = Math.max(0, way.top0 - way.top1);
      wander = canSubjectWander(scroll.scrollHeight - scroll.clientHeight, distance);
      root.toggleAttribute('data-kito-subject-wander', wander);
      draw();
    };
    // The last few pixels: the page is there at once, its content swings into place.
    const swingTo = (target: number, reduce: boolean) => {
      const before = scroll.scrollTop;
      scroll.setAttribute(KITO_LINE_MOVING, '');
      scroll.scrollTop = target;
      const off = scroll.scrollTop - before;
      requestAnimationFrame(() => requestAnimationFrame(() => scroll.removeAttribute(KITO_LINE_MOVING)));
      if (reduce || off === 0 || typeof content?.animate !== 'function') return;
      const running = content.animate(lineSnapFrames(off), { duration: KITO_LINE_SWING_MS, easing: 'linear' });
      swing = running;
      running.onfinish = () => {
        swing = null;
        measure();
        // Scrolled on by hand meanwhile: that comes to rest as well.
        settleLater();
      };
    };
    const settle = () => {
      settleTimer = undefined;
      if (touching > 0 || swing) return;
      const max = scroll.scrollHeight - scroll.clientHeight;
      const at = Math.min(Math.max(scroll.scrollTop, 0), max);
      const end = wander ? subjectWanderSnapTarget(at, distance) : null;
      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const busy = kitoTextMarked(scroll) || (scroll.contains(document.activeElement) && !!document.activeElement?.matches('input, textarea, [contenteditable="true"]'));
      const line = busy || end === 0 ? null : lineSnapTarget(end ?? at, messageLinePositions(scroll), max, wander ? distance : 0);
      if (end !== null) scroll.scrollTo({ top: line ?? end, behavior: reduce ? 'auto' : 'smooth' });
      else if (line !== null) swingTo(line, reduce);
    };
    const hasScrollEnd = 'onscrollend' in scroll;
    const settleLater = () => {
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 140);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(draw);
      // Safari before 26.2 has no scrollend: settle once the scroll has rested.
      if (!hasScrollEnd || settleTimer) settleLater();
    };
    const onTouchStart = (e: TouchEvent) => { touching = e.touches.length; };
    const onTouchEnd = (e: TouchEvent) => {
      touching = e.touches.length;
      if (!hasScrollEnd && touching === 0) settleLater();
    };
    // A finger on an HTML message is felt in its frame only.
    const watched = new Set<Document>();
    const watchFrames = () => {
      for (const doc of kitoFrames(scroll)) {
        if (watched.has(doc)) continue;
        watched.add(doc);
        doc.addEventListener('touchstart', onTouchStart, { passive: true });
        doc.addEventListener('touchend', onTouchEnd, { passive: true });
        doc.addEventListener('touchcancel', onTouchEnd, { passive: true });
      }
    };
    measure();
    scroll.addEventListener('scroll', onScroll, { passive: true });
    if (hasScrollEnd) scroll.addEventListener('scrollend', settle);
    scroll.addEventListener('touchstart', onTouchStart, { passive: true });
    scroll.addEventListener('touchend', onTouchEnd, { passive: true });
    scroll.addEventListener('touchcancel', onTouchEnd, { passive: true });
    // Pictures, a quoted reply opening, the phone turning: the way changes.
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => measure());
    ro?.observe(scroll);
    if (scroll.firstElementChild) ro?.observe(scroll.firstElementChild);
    ro?.observe(heading);
    ro?.observe(title);
    return () => {
      ro?.disconnect();
      scroll.removeEventListener('scroll', onScroll);
      if (hasScrollEnd) scroll.removeEventListener('scrollend', settle);
      scroll.removeEventListener('touchstart', onTouchStart);
      scroll.removeEventListener('touchend', onTouchEnd);
      scroll.removeEventListener('touchcancel', onTouchEnd);
      for (const doc of watched) {
        doc.removeEventListener('touchstart', onTouchStart);
        doc.removeEventListener('touchend', onTouchEnd);
        doc.removeEventListener('touchcancel', onTouchEnd);
      }
      if (frame) cancelAnimationFrame(frame);
      if (settleTimer) clearTimeout(settleTimer);
      if (swing) { swing.onfinish = null; swing.cancel(); }
      scroll.removeAttribute(KITO_LINE_MOVING);
      root.removeAttribute('data-kito-subject-wander');
      root.removeAttribute('data-kito-subject-arrived');
      root.style.removeProperty('--kito-subject-line');
      root.style.removeProperty('--kito-subject-rest');
      for (const name of ['fontSize', 'lineHeight', 'maxWidth', 'left', 'top', 'letterSpacing'] as const) ghost.style[name] = '';
    };
  }, [phone, mizu, root, subjectEmailId]);
}
