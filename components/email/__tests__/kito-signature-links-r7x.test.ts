import { describe, expect, it } from 'vitest';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { SignatureBlock } from '../signature-block';
import { buildSignatureBlock } from '@/components/email/signature-markers';
import { SIGNATURE_BLOCK_MARKER } from '@/components/email/signature-markers';
import { serializeEditorContent } from '../quoted-html';
import { KITO_DARK_LINK, KITO_DARK_LINK_CSS, KITO_SIGNATURE_EDGE_CSS, markDarkLinks } from '@/lib/kito-signature-links';

const box = (html: string) => {
  const root = document.createElement('div');
  root.innerHTML = html;
  markDarkLinks(root);
  return root;
};
const marked = (root: ParentNode) => [...root.querySelectorAll(`[${KITO_DARK_LINK}]`)].map((e) => e.textContent);

// kitomail (r7x): the link of the standard signature is readable while writing on the dark page.
describe('signature links on the dark page (kitomail)', () => {
  it('marks a dark link and keeps its own colour for the light page', () => {
    const root = box('<p>Sent with <a href="https://example.org" style="color:#534474">us</a></p>');
    const link = root.querySelector('a')!;
    expect(marked(root)).toEqual(['us']);
    expect(link.style.getPropertyValue('--kito-sig-own')).toBe(link.style.color);
    expect(KITO_DARK_LINK_CSS).toContain('var(--kito-sig-link,var(--kito-sig-own))');
  });

  it('marks dark text inside a link', () => {
    expect(marked(box('<a href="https://example.org"><span style="color:#111111">us</span></a>'))).toEqual(['us']);
  });

  it('leaves light links, uncoloured links and plain text alone', () => {
    expect(marked(box('<a href="https://example.org" style="color:#E3DDF3">a</a><a href="https://example.org">b</a><span style="color:#111111">c</span>'))).toEqual([]);
  });

  it('leaves a link on a background of its own alone', () => {
    expect(marked(box('<a href="https://example.org" style="color:#111111;background:#FFFFFF">a</a><div style="background-color:#FFFFFF"><a href="https://example.org" style="color:#111111">b</a></div><table><tbody><tr><td bgcolor="#FFFFFF"><a href="https://example.org" style="color:#111111">c</a></td></tr></tbody></table>'))).toEqual([]);
  });

  it('changes only what the composer shows, not the message', () => {
    const html = '<p>Sent with <a href="https://example.org" style="color:#534474">us</a></p>';
    const editor = new Editor({
      element: document.createElement('div'),
      extensions: [StarterKit, SignatureBlock],
      content: `<p>Hi</p>${buildSignatureBlock(html)}`,
    });
    const shadow = editor.view.dom.querySelector(`[${SIGNATURE_BLOCK_MARKER}]`)!.shadowRoot!;
    expect(marked(shadow)).toEqual(['us']);
    expect(shadow.querySelector('style')!.textContent).toBe(KITO_DARK_LINK_CSS + KITO_SIGNATURE_EDGE_CSS);
    const sent = serializeEditorContent(editor);
    expect(sent).toContain('color:#534474');
    expect(sent).not.toContain('kito');
    editor.destroy();
  });
});
