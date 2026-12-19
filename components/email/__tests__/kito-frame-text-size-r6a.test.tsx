import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Email, Mailbox } from '@/lib/jmap/types';

// kitomail (r6a, 18.12.2026): turned on its side and back, iOS enlarged the text of a mail
// (text autosizing in the frame). Both frames that show a mail keep the text size as set.

const stable = vi.hoisted(() => {
  const t = Object.assign((key: string) => key, { raw: (k: string) => k, rich: (k: string) => k });
  const format = { dateTime: (d: Date | string) => String(d), relativeTime: (d: Date | string) => String(d), number: (n: number) => String(n) };
  return { t, format };
});
vi.mock('next-intl', () => ({ useTranslations: () => stable.t, useLocale: () => 'en', useFormatter: () => stable.format }));
vi.mock('@/hooks/use-media-query', () => ({
  useDeviceDetection: () => ({ isMobile: false, isTablet: false, isDesktop: true }),
  useMediaQuery: () => false,
}));
vi.mock('@/components/tour/tour-provider', () => ({
  useTour: () => ({ activeTour: null, startTour: vi.fn(), endTour: vi.fn(), registerStep: vi.fn() }),
}));
vi.mock('@/components/plugins/plugin-slot', () => ({ PluginSlot: () => null }));
vi.mock('@/hooks/use-plugin-slot-offers', () => ({ usePluginSlotOffers: () => [] }));
vi.mock('@/hooks/use-wopi-status', () => ({ useWopiStatus: () => ({ enabled: false }), canWopiOpen: () => false }));
vi.mock('@/hooks/use-own-domain-address', () => ({ useOwnDomainAddress: () => () => false }));
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

const message = {
  id: 'e1', blobId: 'b-e1', threadId: 't1', mailboxIds: { inbox: true }, keywords: { $seen: true },
  from: [{ name: 'Anna', email: 'a@example.org' }], to: [{ email: 'me@example.org' }],
  subject: 'Test PDF', receivedAt: '2026-12-18T02:56:00Z', preview: 'Sent with kitomail', hasAttachment: false, size: 100,
  textBody: [], htmlBody: [{ partId: '1', type: 'text/html' }], attachments: [],
  bodyValues: { '1': { value: '<p>Sent with kitomail</p>' } },
} as unknown as Email;
const frameCss = (container: HTMLElement) => {
  const srcdoc = container.querySelector('iframe')?.getAttribute('srcdoc') ?? '';
  return /<style>([\s\S]*?)<\/style>/.exec(srcdoc)?.[1] ?? '';
};
const keepsSize = /-webkit-text-size-adjust:\s*100%/;

describe('mail frames keep their text size when the phone turns (r6a)', () => {
  it('the reader', async () => {
    const { EmailViewer } = await import('../email-viewer');
    const mailboxes = [{ id: 'inbox', name: 'Inbox', role: 'inbox', parentId: null, myRights: { mayAddItems: true } }] as unknown as Mailbox[];
    const { container } = render(<EmailViewer email={message} isLoading={false} mailboxes={mailboxes} selectedMailbox="inbox" currentMailboxRole="inbox" />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(frameCss(container)).toMatch(keepsSize);
  });

  it('the conversation view', async () => {
    const { ThreadConversationView } = await import('../thread-conversation-view');
    const { container } = render(
      <ThreadConversationView thread={{ threadId: 't1', emails: [message], latestEmail: message } as never} emails={[message] as never} onBack={() => {}} />,
    );
    expect(frameCss(container)).toMatch(keepsSize);
  }, 30_000);
});
