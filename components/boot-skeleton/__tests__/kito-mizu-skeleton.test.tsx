import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MailSkeleton } from '../mail-skeleton';

// kitomail r4v: the loading screen marks its phone bottom bar and its round
// Compose button, so kitomail.css can draw them as Mizu's floating buttons.

function html(element: React.ReactElement): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = renderToString(element);
  return container;
}

describe('kitomail: loading screen hooks for Mizu (r4v)', () => {
  it('marks the phone bottom bar and the Compose button', () => {
    const page = html(<MailSkeleton label="Loading" />);
    expect(page.querySelectorAll('[data-sk-bottom-bar]').length).toBe(1);
    expect(page.querySelector('[data-sk-fab="edit"]')).not.toBeNull();
  });
});
