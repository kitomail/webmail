import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitoStatusStrip, kitoStatusStripKind, kitoStatusStripSync, kitoStatusStripWanted } from '../kito-status-strip';

// kitomail (r6j, 20.12.2026, phone): while a sheet's dimming is on the page, a real element sits at
// the top so the iPhone keeps its status bar in the page's colour; it goes with the dimming.

function media(phone: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: phone, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
}

const strip = () => document.querySelector('[data-kito-status-strip]');
const flush = () => act(async () => { await Promise.resolve(); });

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('kitomail: status bar element while a sheet is open (r6j)', () => {
  it('is wanted only while a sheet or action sheet dims the page', () => {
    expect(kitoStatusStripWanted(document)).toBe(false);
    document.body.innerHTML = '<div data-kito-sheet-backdrop=""></div>';
    expect(kitoStatusStripWanted(document)).toBe(true);
    document.body.innerHTML = '<div data-kito-action-backdrop=""></div>';
    expect(kitoStatusStripWanted(document)).toBe(true);
  });

  it('adds one element, hidden from screen readers, and takes it away again', () => {
    const el = kitoStatusStripSync(document, true)!;
    expect(el.getAttribute('aria-hidden')).toBe('true');
    kitoStatusStripSync(document, true);
    expect(document.querySelectorAll('[data-kito-status-strip]').length).toBe(1);
    kitoStatusStripSync(document, false);
    expect(strip()).toBeNull();
  });

  it('comes with a sheet\'s dimming and goes with it on the phone', async () => {
    media(true);
    render(<KitoStatusStrip />);
    expect(strip()).toBeNull();
    const dim = document.createElement('div');
    dim.setAttribute('data-kito-sheet-backdrop', '');
    document.body.appendChild(dim);
    await flush();
    expect(strip()).not.toBeNull();
    dim.remove();
    await flush();
    expect(strip()).toBeNull();
  });

  it('stays away on the desktop', async () => {
    media(false);
    render(<KitoStatusStrip />);
    const dim = document.createElement('div');
    dim.setAttribute('data-kito-sheet-backdrop', '');
    document.body.appendChild(dim);
    await flush();
    expect(strip()).toBeNull();
  });
});

describe('kitomail: status bar element while the sidebar is open (r6n)', () => {
  it('stands for the sidebar\'s dimming, and for a sheet when one lies over it', () => {
    document.body.innerHTML = '<div data-drawer-scrim=""></div>';
    expect(kitoStatusStripKind(document)).toBe('drawer');
    document.body.innerHTML += '<div data-kito-sheet-backdrop=""></div>';
    expect(kitoStatusStripKind(document)).toBe('sheet');
  });

  it('comes with the sidebar, is marked as the sidebar\'s, and goes with it', async () => {
    media(true);
    render(<KitoStatusStrip />);
    const dim = document.createElement('div');
    dim.setAttribute('data-drawer-scrim', '');
    document.body.appendChild(dim);
    await flush();
    expect(strip()?.getAttribute('data-kito-status-strip')).toBe('drawer');
    const sheet = document.createElement('div');
    sheet.setAttribute('data-kito-sheet-backdrop', '');
    document.body.appendChild(sheet);
    await flush();
    expect(document.querySelectorAll('[data-kito-status-strip]').length).toBe(1);
    expect(strip()?.getAttribute('data-kito-status-strip')).toBe('sheet');
    sheet.remove();
    await flush();
    expect(strip()?.getAttribute('data-kito-status-strip')).toBe('drawer');
    dim.remove();
    await flush();
    expect(strip()).toBeNull();
  });
});
