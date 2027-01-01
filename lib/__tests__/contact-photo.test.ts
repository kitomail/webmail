import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';
import { CONTACT_PHOTO_MAX_DIM, CONTACT_PHOTO_QUALITY, shrinkContactPhotos, shrinkPhotoUri } from '../contact-photo';

// kitomail r4s: imported photos are made as small as the contact form makes
// them. jsdom draws no pictures: Image reports the size the test gives it,
// the canvas hands back a fixed small JPEG.

const sizes: Record<string, [number, number] | 'broken'> = {};
class FakeImage {
  width = 0;
  height = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(value: string) {
    const size = sizes[value];
    setTimeout(() => {
      if (!size || size === 'broken') { this.onerror?.(); return; }
      [this.width, this.height] = size;
      this.onload?.();
    }, 0);
  }
}

const SMALL = 'data:image/jpeg;base64,SMALL';
let drawn: Array<[number, number]> = [];
let quality: unknown;

beforeEach(() => {
  vi.stubGlobal('Image', FakeImage);
  drawn = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    const size: [number, number] = [this.width, this.height];
    return { drawImage: () => { drawn.push(size); } } as unknown as CanvasRenderingContext2D;
  } as unknown as HTMLCanvasElement['getContext']);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation((_type?: string, q?: unknown) => { quality = q; return SMALL; });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const key of Object.keys(sizes)) delete sizes[key];
});

describe('kitomail: contact photos made small (r4s)', () => {
  it('draws a large photo at most 512 px, as JPEG 0.85', async () => {
    sizes['data:image/jpeg;base64,BIG'] = [2048, 1536];
    const small = await shrinkPhotoUri('data:image/jpeg;base64,BIG');
    expect(small).toEqual({ uri: SMALL, mediaType: 'image/jpeg' });
    expect(drawn).toEqual([[CONTACT_PHOTO_MAX_DIM, 384]]);
    expect(quality).toBe(CONTACT_PHOTO_QUALITY);
  });

  it('leaves a photo that is small enough as it is', async () => {
    sizes['data:image/png;base64,ICON'] = [300, 300];
    expect(await shrinkPhotoUri('data:image/png;base64,ICON')).toBeNull();
    expect(drawn).toEqual([]);
  });

  it('leaves a photo the browser cannot open, and a link, as they are', async () => {
    sizes['data:image/heic;base64,HEIC'] = 'broken';
    expect(await shrinkPhotoUri('data:image/heic;base64,HEIC')).toBeNull();
    expect(await shrinkPhotoUri('https://example.org/me.jpg')).toBeNull();
  });

  it('makes the photos of imported cards small and keeps everything else', async () => {
    sizes['data:image/jpeg;base64,BIG'] = [1024, 1024];
    const cards = [
      { id: 'a', name: { full: 'Ada' }, media: { m0: { kind: 'photo', uri: 'data:image/jpeg;base64,BIG', mediaType: 'image/jpeg' } } },
      { id: 'b', name: { full: 'Bob' } },
      { id: 'c', name: { full: 'Cy' }, media: { m0: { kind: 'logo', uri: 'data:image/jpeg;base64,BIG' } } },
    ] as unknown as ContactCard[];
    const out = await shrinkContactPhotos(cards);
    expect(out[0].media?.m0).toEqual({ kind: 'photo', uri: SMALL, mediaType: 'image/jpeg' });
    expect(out[0].name).toEqual({ full: 'Ada' });
    expect(out[1]).toBe(cards[1]);
    expect(out[2]).toBe(cards[2]);
  });
});
