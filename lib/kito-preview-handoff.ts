// kitomail (r5o, 17.12.2026): what a preview already loaded for the file sliding in (a photo,
// a PDF's first page) is handed to the preview that opens next, so the photo is there at once
// instead of loading again behind a spinner.

import type { KitoPdf, KitoPdfPage } from "@/lib/kito-pdf-pages";

export interface KitoHanded {
  url: string;
  size?: { w: number; h: number };
  pdf?: KitoPdf;
  pages?: Map<number, KitoPdfPage>;
  /** Set once it is handed over: the next preview lets it go, not the one that loaded it. */
  handed?: boolean;
}

/** How long a handed-over picture waits for the next preview before it is let go. */
export const KITO_HANDOFF_MS = 5000;

const waiting = new Map<string, KitoHanded>();

export function releaseHanded(h: KitoHanded) {
  const urls = new Set([h.url, ...[...(h.pages?.values() ?? [])].map((p) => p.url)]);
  for (const url of urls) if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  h.pdf?.destroy();
}

export function handOver(name: string, h: KitoHanded) {
  const old = waiting.get(name);
  if (old && old !== h) releaseHanded(old);
  h.handed = true;
  waiting.set(name, h);
  setTimeout(() => {
    if (waiting.get(name) !== h) return;
    waiting.delete(name);
    releaseHanded(h);
  }, KITO_HANDOFF_MS);
}

export function takeOver(name: string): KitoHanded | undefined {
  const h = waiting.get(name);
  waiting.delete(name);
  return h;
}
