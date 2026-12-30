"use client";

import { useKitoPhone } from "@/hooks/use-kito-phone";
import { useMediaQuery } from "@/hooks/use-media-query";

/** Only iOS knows this property; kitomail.css tells an iPhone by it too. */
function hasIosPicker(): boolean {
  return typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("-webkit-touch-callout", "none");
}

/**
 * kitomail (r8o, 28.12.2026): whether dates and times are picked with kitomail's own wheels.
 * On Android the browser draws the picker, with three buttons side by side (Clear, Cancel, Set);
 * on some phones the third one is cut off and nothing can be confirmed.
 * A page can neither resize that window nor leave a button out. The iPhone keeps its own picker,
 * and so does a window as wide as a computer's.
 */
export function useKitoWheels(): boolean {
  const phone = useKitoPhone();
  const touch = useMediaQuery("(any-pointer: coarse)");
  return phone && touch && !hasIosPicker();
}
