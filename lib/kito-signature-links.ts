import { getLuminance, parseColor } from "@/lib/color-transform";

/** kitomail: set on a coloured link (or coloured text in one) that is hard to read on a dark page. */
export const KITO_DARK_LINK = "data-kito-dark-link";

/** Contrast that small text needs; the dark page is #0A0A0C. */
const READABLE = 4.5;
const DARK_PAGE = getLuminance(10, 10, 12);

function paintsBackground(el: HTMLElement): boolean {
  return !!(el.style.background || el.style.backgroundColor || el.style.backgroundImage || el.getAttribute("bgcolor"));
}

/**
 * kitomail (r7x, 25.12.2026): the signature in the composer keeps its own colours, also on the dark
 * page. The link of the standard signature (#534474) reached a contrast of only 2.3 : 1 there.
 *
 * Marks such links, so that the stylesheet can give them another colour while writing
 * (--kito-sig-link in kitomail.css, 1z-z217; without it they keep their own). Links on a background
 * of the signature's own stay as they are. Only what the composer shows is touched: the message that
 * goes out is built from the signature's HTML, not from this copy.
 */
export function markDarkLinks(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>("a[href], a[href] [style]").forEach((el) => {
    const own = el.style.color;
    const rgb = parseColor(own);
    if (!rgb || rgb.a === 0) return;
    if ((getLuminance(rgb.r, rgb.g, rgb.b) + 0.05) / (DARK_PAGE + 0.05) >= READABLE) return;
    for (let at: HTMLElement | null = el; at && at !== root; at = at.parentElement) {
      if (paintsBackground(at)) return;
    }
    el.style.setProperty("--kito-sig-own", own);
    el.setAttribute(KITO_DARK_LINK, "");
  });
}

/** kitomail: goes into the signature's shadow root, which the page's stylesheet cannot reach. */
export const KITO_DARK_LINK_CSS = `[${KITO_DARK_LINK}]{color:var(--kito-sig-link,var(--kito-sig-own))!important}`;

/**
 * kitomail (30.12.2026): since 1.26 the signature stands in a box of its own (nothing in it can
 * reach the page around it), so the space above and below its first and last paragraph no longer
 * runs into that of the lines next to it (0.25rem). Taken off here, so that the distance stays.
 */
export const KITO_SIGNATURE_EDGE_CSS =
  ":host>div>p:first-child{margin-top:calc(1em - .25rem)}:host>div>p:last-child{margin-bottom:calc(1em - .25rem)}";
