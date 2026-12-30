import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MailConversationSkeleton, MailMessageSkeleton, MailMessageToolbarSkeleton, MailSkeleton } from '../mail-skeleton';

// kitomail r6k (20.12.2026): the reader's loading placeholders are marked, so kitomail.css can
// leave them out on the phone in Mizu (they flashed Bulwark's grey blocks on every opened
// message). In the page's own loading screen they sit inside [data-boot-skeleton].

function html(element: React.ReactElement): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = renderToString(element);
  return container;
}

describe('kitomail: reader loading placeholders are marked (r6k)', () => {
  it('marks the message, the conversation and the lifted toolbar placeholder', () => {
    expect(html(<MailMessageSkeleton />).firstElementChild!.hasAttribute('data-kito-reader-skeleton')).toBe(true);
    expect(html(<MailConversationSkeleton />).firstElementChild!.hasAttribute('data-kito-reader-skeleton')).toBe(true);
    expect(html(<MailMessageToolbarSkeleton />).firstElementChild!.hasAttribute('data-kito-reader-skeleton')).toBe(true);
  });

  it('in the loading screen the marked placeholders are inside [data-boot-skeleton]', () => {
    const page = html(<MailSkeleton label="Loading" />);
    const marked = page.querySelectorAll('[data-kito-reader-skeleton]');
    expect(marked.length).toBeGreaterThan(0);
    marked.forEach((el) => expect(el.closest('[data-boot-skeleton]')).not.toBeNull());
  });
});
