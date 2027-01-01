/**
 * kitomail: a label without its trailing note in brackets, e.g. "Swipe right action (mobile)"
 * → "Swipe right action" on the phone, where the note says nothing. Bulwark's own wording
 * otherwise; no new text.
 */
export function withoutTrailingNote(label: string): string {
  const trimmed = label.replace(/\s*[(（][^()（）]*[)）]\s*$/u, '');
  return trimmed || label;
}

/**
 * kitomail: the first sentence of a Bulwark text, e.g. the signatures hint without
 * "… or uses the signature of another address" once that choice is hidden
 * (09.12.2026). Bulwark's own wording in every language; no new text.
 */
export function firstSentence(text: string): string {
  const match = /^[\s\S]*?(?:[.!?](?=\s|$)|[。！？])/u.exec(text.trim());
  return match ? match[0] : text;
}
