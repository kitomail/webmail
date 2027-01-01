// kitomail (31.12.2026, r9c): no bar with a link's address under a message, on any screen, also where the
// browser skips the frame's listeners (WebKit) and while a link check listens.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

vi.mock('@/hooks/use-wopi-status', () => ({ useWopiStatus: () => ({ enabled: false }), canWopiOpen: () => false }));
vi.mock('@/components/plugins/plugin-slot', () => ({ PluginSlot: () => null }));
vi.mock('@/hooks/use-plugin-slot-offers', () => ({ usePluginSlotOffers: () => [] }));

class NoopResizeObserver { observe() {} unobserve() {} disconnect() {} }
beforeEach(() => { vi.stubGlobal('ResizeObserver', NoopResizeObserver); });

const { ConversationEmailBody } = await import('../thread-conversation-view');
const { clearAllHooks, uiHooks } = await import('@/lib/plugin-hooks');
const { resetLinkGateHolder } = await import('@/lib/link-gate-holder');

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); act(() => clearAllHooks()); resetLinkGateHolder(); });

function open(skipListeners: boolean) {
  const email = {
    id: 'e1', threadId: 't1', mailboxIds: { a: true }, keywords: { $seen: true },
    from: [{ name: 'Sender', email: 'sender@t.example' }], to: [{ email: 'me@example.org' }],
    subject: 's', receivedAt: '2026-09-26T10:00:00Z', size: 1, preview: 'hi', hasAttachment: false,
    htmlBody: [{ partId: '1', type: 'text/html' }], textBody: [], attachments: [],
    bodyValues: { '1': { value: '<p>hi</p><a id="web" href="https://site.example/a">web</a>' } },
  };
  const { container } = render(<ConversationEmailBody email={email as never} allowExternal={false} onAllowExternal={() => {}} />);
  const iframe = container.querySelector('iframe')!;
  const doc = iframe.contentDocument!;
  doc.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(iframe.getAttribute('srcdoc')!)![1];
  if (skipListeners) vi.spyOn(doc, 'dispatchEvent').mockReturnValue(true);
  fireEvent.load(iframe);
  return doc.getElementById('web')!;
}

describe('kitomail: no bar with a link\'s address under a message', () => {
  it.each([['where the listeners run', false], ['where the browser skips them', true]])('%s', (_name, skip) => {
    act(() => { uiHooks.onBeforeExternalLink.register('check', async () => undefined as never); });
    const link = open(skip as boolean);
    expect(link.getAttribute('href')).toContain('open-link');
    if (!skip) { fireEvent.mouseOver(link); fireEvent.focusIn(link); }
    act(() => link.focus());
    expect(screen.queryByRole('status')).toBeNull();
    expect(document.body.textContent).not.toContain('site.example');
  });
});
