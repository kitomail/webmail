// kitomail (r5n, 17.12.2026): a PDF's pages as pictures for the phone's preview, so a PDF
// is shown like the photos - each page whole between the bands, in its own proportions, one
// page at a time (up and down), zoomed and panned like a picture.
//
// pdf.js is imported only when a PDF is opened, so it never reaches the desktop bundle. It is
// fed the bytes, not a blob: URL (CSP connect-src, see components/files/pdf-mobile-viewer.tsx).

import { liteMountedAssetUrl } from "@/lib/lite";

/** iOS WebKit caps the area of a canvas and is short of memory: a page stays well below. */
export const KITO_PDF_MAX_CANVAS_AREA = 4_000_000;
/** Room for zooming in before the text turns soft: the page is drawn this much larger. */
export const KITO_PDF_ZOOM_ROOM = 2;

export interface KitoPdfPage {
  url: string;
  size: { w: number; h: number };
}

export interface KitoPdf {
  pages: number;
  /** Page `n` (from 1) drawn for a box of this size (CSS px). */
  render(n: number, box: { w: number; h: number }): Promise<KitoPdfPage>;
  destroy(): void;
}

/** How large page `page` (in PDF points) is drawn for `box`: fitted, sharp on the screen, room to zoom. */
export function pageRenderScale(page: { w: number; h: number }, box: { w: number; h: number }, dpr: number): number {
  const fit = Math.min(box.w / page.w, box.h / page.h) || 1;
  let scale = fit * Math.min(Math.max(dpr, 1), 2) * KITO_PDF_ZOOM_ROOM;
  const area = page.w * scale * (page.h * scale);
  if (area > KITO_PDF_MAX_CANVAS_AREA) scale *= Math.sqrt(KITO_PDF_MAX_CANVAS_AREA / area);
  return scale;
}

export async function openKitoPdf(blob: Blob): Promise<KitoPdf> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = liteMountedAssetUrl(new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString());
  // A fresh copy of the bytes: pdf.js takes the buffer over.
  const data = new Uint8Array(await blob.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  let destroyed = false;
  return {
    pages: doc.numPages,
    async render(n, box) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: pageRenderScale({ w: base.width, h: base.height }, box, window.devicePixelRatio || 1) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        // Paper is white, also where the PDF leaves it empty.
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvas, viewport }).promise;
      if (destroyed) throw new Error("closed");
      // A PNG drawn here is a picture of our own making: always a plain image type.
      const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no picture"))), "image/png"));
      // Let iOS have the canvas's memory back at once.
      canvas.width = 0;
      canvas.height = 0;
      return { url: URL.createObjectURL(png), size: { w: Math.floor(viewport.width), h: Math.floor(viewport.height) } };
    },
    destroy() {
      destroyed = true;
      void task.destroy().catch(() => {});
    },
  };
}
