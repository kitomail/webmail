import type { ContactCard } from "@/lib/jmap/types";

/**
 * kitomail: one size for contact photos, wherever they come from (r4s).
 * The contact form has always made a picture this small; an import now does
 * the same, so a phone's address book does not fill the mailbox with photos
 * at full size (15.12.2026).
 */
export const CONTACT_PHOTO_MAX_DIM = 512;
export const CONTACT_PHOTO_QUALITY = 0.85;

interface ShrunkPhoto {
  uri: string;
  mediaType: string;
}

/** Load a picture from a data URI or file reader result. */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("invalid-image"));
    img.src = src;
  });
}

/** The picture drawn at most CONTACT_PHOTO_MAX_DIM wide or high, as JPEG. */
function drawSmall(img: HTMLImageElement): ShrunkPhoto {
  const ratio = Math.min(1, CONTACT_PHOTO_MAX_DIM / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * ratio));
  const h = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  ctx.drawImage(img, 0, 0, w, h);
  return { uri: canvas.toDataURL("image/jpeg", CONTACT_PHOTO_QUALITY), mediaType: "image/jpeg" };
}

/** A picture the person chose in the contact form, made small. */
export async function shrinkPhotoFile(file: File): Promise<ShrunkPhoto> {
  const src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("read-failed"));
    reader.readAsDataURL(file);
  });
  return drawSmall(await loadImage(src));
}

/**
 * A photo carried in an imported card, made small. Null when it stays as it
 * is: not an inline picture, already small enough, or one the browser cannot
 * open (nothing is lost then).
 */
export async function shrinkPhotoUri(uri: string): Promise<ShrunkPhoto | null> {
  if (!uri.startsWith("data:image/")) return null;
  let img: HTMLImageElement;
  try {
    img = await loadImage(uri);
  } catch {
    return null;
  }
  if (!(img.width > 0 && img.height > 0)) return null;
  if (Math.max(img.width, img.height) <= CONTACT_PHOTO_MAX_DIM) return null;
  try {
    return drawSmall(img);
  } catch {
    return null;
  }
}

/** The cards of an import with their photos made small, one photo after another. */
export async function shrinkContactPhotos(contacts: ContactCard[]): Promise<ContactCard[]> {
  const out: ContactCard[] = [];
  for (const card of contacts) {
    if (!card.media) {
      out.push(card);
      continue;
    }
    let media: ContactCard["media"] | undefined;
    for (const [key, item] of Object.entries(card.media)) {
      if (item?.kind !== "photo" || typeof item.uri !== "string") continue;
      const small = await shrinkPhotoUri(item.uri);
      if (!small) continue;
      media ??= { ...card.media };
      media[key] = { ...item, uri: small.uri, mediaType: small.mediaType };
    }
    out.push(media ? { ...card, media } : card);
  }
  return out;
}
