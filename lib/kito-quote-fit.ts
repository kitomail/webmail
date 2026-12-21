/**
 * kitomail (r6x, phone): the quoted original in a reply or forward is shrunk to
 * the composer's width, as the reader does with the message itself.
 *
 * A newsletter is laid out 600 px wide or more; on a phone the composer has
 * about 340 px for it, and the quote's island clips the rest (it must: a
 * sender's layout may not spill over the app), so half of it was missing.
 *
 * Only the display is scaled: the island's inner element is laid out at the
 * quote's own width and shrunk with a transform, and a negative bottom margin
 * gives back the height the transform leaves behind. The quoted HTML itself is
 * never touched - unlike the reader, no table is let go to reflow - because
 * what the island holds is what gets sent. Where the reader keeps a mail it
 * would have to shrink below FIT_MIN_SCALE at full size and lets it scroll
 * sideways, the composer has no sideways scroll, so here the whole quote
 * always fits. As in the reader, only narrow composers are scaled (a phone);
 * a desktop composer keeps the quote at 1:1.
 */
import { computeFitScale, FIT_VIEWPORT_MAX } from '@/lib/email-fit-width';

/** The factor a quote `contentWidth` wide is shown at in `available` px (1 = as it is). */
export function quoteFitScale(contentWidth: number, available: number): number {
  return computeFitScale(contentWidth, available, { viewportMax: FIT_VIEWPORT_MAX, minScale: 0 });
}

function clear(inner: HTMLElement): void {
  inner.style.removeProperty('width');
  inner.style.removeProperty('transform');
  inner.style.removeProperty('transform-origin');
  inner.style.removeProperty('margin-bottom');
}

/**
 * Lay `inner` out as it is and shrink it to its parent's width if it is wider.
 * Returns the scale it is shown at. Idempotent: every call measures the quote
 * unscaled, so it can run again after an image loads or a word is redacted.
 */
export function fitQuote(inner: HTMLElement): number {
  clear(inner);
  const available = inner.clientWidth;
  let content = inner.scrollWidth;
  let scale = quoteFitScale(content, available);
  if (scale === 1) return 1;
  // At its own width a layout with percentage parts can grow a little more;
  // settle before scaling, as the reader does.
  for (let pass = 0; pass < 3; pass += 1) {
    inner.style.setProperty('width', `${content}px`);
    const wider = inner.scrollWidth;
    if (wider <= content + 1) break;
    content = wider;
  }
  scale = quoteFitScale(content, available);
  if (scale === 1) {
    clear(inner);
    return 1;
  }
  const rtl = getComputedStyle(inner).direction === 'rtl';
  inner.style.setProperty('transform-origin', rtl ? 'top right' : 'top left');
  inner.style.setProperty('transform', `scale(${scale})`);
  // A transform keeps the unscaled height in the layout; give the rest back.
  inner.style.setProperty('margin-bottom', `${-(inner.offsetHeight * (1 - scale))}px`);
  return scale;
}

/**
 * Keep `inner` fitted to `host`: when the host changes width (the phone turns,
 * the composer opens), an image in the quote finishes loading, or the quote is
 * edited. `refit` is for content the caller replaced itself; `stop` ends it.
 */
export function keepQuoteFitted(host: HTMLElement, inner: HTMLElement): { refit: () => void; stop: () => void } {
  let frame = 0;
  const refit = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (host.isConnected) fitQuote(inner);
    });
  };
  let width = -1;
  const observer = typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(() => {
      // Only the host's width matters; its height changes with every fit.
      if (host.clientWidth === width) return;
      width = host.clientWidth;
      refit();
    });
  observer?.observe(host);
  // load and error do not bubble: listen on the way down.
  inner.addEventListener('load', refit, true);
  inner.addEventListener('error', refit, true);
  inner.addEventListener('input', refit);
  refit();
  return {
    refit,
    stop: () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      inner.removeEventListener('load', refit, true);
      inner.removeEventListener('error', refit, true);
      inner.removeEventListener('input', refit);
    },
  };
}
