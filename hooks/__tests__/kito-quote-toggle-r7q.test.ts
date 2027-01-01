import { describe, expect, it } from 'vitest';
import { paintKitoQuoteToggle } from '@/lib/kito-mail-frame';
import { setupQuoteCollapse } from '@/lib/quote-collapse';

// kitomail (r7q): the "..." over a quote in the colours of the buttons under the message.

function frame(look: 'light' | 'dark') {
  const doc = new DOMParser().parseFromString(
    `<!DOCTYPE html><html><head></head><body><p>Hi</p><blockquote type="cite"><p>Before</p></blockquote></body></html>`,
    'text/html',
  );
  setupQuoteCollapse(doc, { show: 'Show', hide: 'Hide' });
  const toggle = doc.querySelector<HTMLElement>('[data-quote-toggle]')!;
  // What the dark pass leaves on it.
  toggle.style.setProperty('background-color', 'rgb(61, 60, 65)', 'important');
  paintKitoQuoteToggle(doc, look);
  return toggle;
}

describe('kitomail: the "..." over a quote (r7q)', () => {
  it.each([
    ['light', 'rgb(240, 240, 240)', 'rgb(26, 25, 30)'],
    ['dark', 'rgb(38, 37, 42)', 'rgb(250, 250, 253)'],
  ] as const)('%s', (look, surface, text) => {
    const toggle = frame(look);
    expect(toggle.style.backgroundColor).toBe(surface);
    expect(toggle.style.getPropertyPriority('background-color')).toBe('important');
    expect(toggle.querySelector('span')!.style.color).toBe(text);
  });
});
