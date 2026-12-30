import { afterEach, describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import Document from '@tiptap/extension-document';
import Paragraph from '@tiptap/extension-paragraph';
import Text from '@tiptap/extension-text';
import type { Editor as ReactEditor } from '@tiptap/react';

import { fitQuote, quoteFitScale } from '../kito-quote-fit';
import { QuotedHtml, buildQuotedHtmlBlock, serializeEditorContent } from '@/components/email/quoted-html';

/**
 * jsdom lays nothing out: give the element the sizes a browser would, with a
 * quote `natural` px wide that takes `room` px when it is not given a width.
 */
function sized(el: HTMLElement, room: number, natural: number, height: number): HTMLElement {
  Object.defineProperty(el, 'clientWidth', { configurable: true, get: () => (el.style.width ? parseFloat(el.style.width) : room) });
  Object.defineProperty(el, 'scrollWidth', { configurable: true, get: () => Math.max(natural, el.style.width ? parseFloat(el.style.width) : room) });
  Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => height });
  return el;
}

describe('quoteFitScale', () => {
  it('shrinks a 600px newsletter to a phone composer', () => {
    expect(quoteFitScale(600, 344)).toBeCloseTo(344 / 600, 5);
  });

  it('leaves a quote that fits, or a desktop composer, at 1:1', () => {
    expect(quoteFitScale(340, 344)).toBe(1);
    expect(quoteFitScale(345, 344)).toBe(1);
    expect(quoteFitScale(1200, 700)).toBe(1);
  });

  it('fits a very wide quote too: the composer cannot scroll sideways', () => {
    expect(quoteFitScale(2000, 344)).toBeCloseTo(0.172, 3);
  });
});

describe('fitQuote', () => {
  it('lays a wide quote out at its own width and shrinks it, giving the height back', () => {
    const inner = sized(document.createElement('div'), 344, 600, 1000);
    const scale = fitQuote(inner);
    expect(scale).toBeCloseTo(344 / 600, 5);
    expect(inner.style.width).toBe('600px');
    expect(parseFloat(inner.style.transform.slice(6))).toBeCloseTo(344 / 600, 5);
    expect(inner.style.transformOrigin).toMatch(/^(top left|left top)$/);
    expect(parseFloat(inner.style.marginBottom)).toBeCloseTo(-1000 * (1 - 344 / 600), 3);
  });

  it('measures afresh every time, so running it again changes nothing', () => {
    const inner = sized(document.createElement('div'), 344, 600, 1000);
    fitQuote(inner);
    const first = inner.style.cssText;
    fitQuote(inner);
    expect(inner.style.cssText).toBe(first);
  });

  it('takes a fit back when the quote fits again', () => {
    const inner = sized(document.createElement('div'), 344, 600, 1000);
    fitQuote(inner);
    sized(inner, 700, 600, 1000);
    expect(fitQuote(inner)).toBe(1);
    expect(inner.style.width).toBe('');
    expect(inner.style.transform).toBe('');
    expect(inner.style.marginBottom).toBe('');
  });

  it('keeps the island its own styles', () => {
    const inner = sized(document.createElement('div'), 344, 600, 1000);
    inner.style.cssText = 'outline-style:none;';
    fitQuote(inner);
    expect(inner.style.outlineStyle).toBe('none');
  });
});

describe('quote island (r6x)', () => {
  let editor: Editor | null = null;
  afterEach(() => {
    editor?.destroy();
    editor = null;
  });

  const NEWSLETTER = '<table width="600"><tbody><tr><td>Neue Kollektion</td></tr></tbody></table>';

  it('keeps the island as it was: no style of its own on the quote', () => {
    editor = new Editor({ extensions: [Document, Paragraph, Text, QuotedHtml], content: buildQuotedHtmlBlock(NEWSLETTER) });
    const host = editor.view.dom.querySelector('.quoted-html-island') as HTMLElement;
    expect(host.shadowRoot!.querySelectorAll('div')).toHaveLength(1);
    expect(host.shadowRoot!.querySelector('div')!.innerHTML).toBe(NEWSLETTER);
  });

  it('sends the quote as it came, however it is shown', () => {
    editor = new Editor({ extensions: [Document, Paragraph, Text, QuotedHtml], content: buildQuotedHtmlBlock(NEWSLETTER) });
    const before = serializeEditorContent(editor as unknown as ReactEditor);
    const host = editor.view.dom.querySelector('.quoted-html-island') as HTMLElement;
    const inner = sized(host.shadowRoot!.firstElementChild as HTMLElement, 344, 600, 400);
    fitQuote(inner);
    expect(inner.style.transform).not.toBe('');
    inner.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    expect(serializeEditorContent(editor as unknown as ReactEditor)).toBe(before);
    expect(serializeEditorContent(editor as unknown as ReactEditor)).not.toContain('scale(');
  });
});
