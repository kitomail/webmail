import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Email, Mailbox } from '@/lib/jmap/types';
import { useSettingsStore } from '@/stores/settings-store';

// kitomail r7q (23.12.2026, phone, Mizu): the row under a message says when "Reply all" would
// reach somebody more (kitomail.css shows the button only then), and a mail's frame says
// which colours the "..." over a quote takes.

vi.mock('@/hooks/use-media-query', () => ({
  useDeviceDetection: () => ({ isMobile: true, isTablet: false, isDesktop: false }),
  useMediaQuery: () => false,
}));

vi.mock('@/components/tour/tour-provider', () => ({
  useTour: () => ({ activeTour: null, startTour: vi.fn(), endTour: vi.fn(), registerStep: vi.fn() }),
}));

vi.mock('@/components/plugins/plugin-slot', () => ({
  PluginSlot: () => null,
}));

vi.mock('@/hooks/use-plugin-slot-offers', () => ({
  usePluginSlotOffers: () => [],
}));

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', NoopResizeObserver);

const { EmailViewer } = await import('../email-viewer');

const mailboxes: Mailbox[] = [
  { id: 'inbox', name: 'Inbox', role: 'inbox', parentId: null, myRights: { mayAddItems: true } },
] as unknown as Mailbox[];

function mail(n: number, overrides: Partial<Email> = {}): Email {
  return {
    id: `m${n}`,
    blobId: `b${n}`,
    threadId: 't1',
    mailboxIds: { inbox: true },
    keywords: { $seen: true },
    from: [{ name: `Sender ${n}`, email: `s${n}@example.com` }],
    to: [{ name: 'Me', email: 'me@example.com' }],
    subject: 'Subject',
    receivedAt: `2026-01-0${n}T10:00:00Z`,
    preview: `Preview ${n}`,
    hasAttachment: false,
    size: 100,
    textBody: [{ partId: '1', type: 'text/plain' }],
    htmlBody: [],
    attachments: [],
    bodyValues: { '1': { value: `Body ${n}`, isTruncated: false } },
    ...overrides,
  } as unknown as Email;
}

const row = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-mv-reply-row]')!;
const CC = { cc: [{ name: 'Ben', email: 'ben@example.org' }] };

describe('kitomail: "Reply all" under a message (r7q)', () => {
  const show = (messages: Email[], open = messages[messages.length - 1]) => render(
    <EmailViewer email={open} mailboxes={mailboxes} selectedMailbox="inbox" currentMailboxRole="inbox"
      currentUserEmail="me@example.com" mvConversation={messages} />,
  ).container;
  beforeEach(() => {
    document.body.setAttribute('data-theme-skin', 'mizu');
    useSettingsStore.setState({ interfaceLayout: 'mountain-view', markAsReadDelay: -1 });
  });
  afterEach(() => document.body.removeAttribute('data-theme-skin'));

  it('is marked with another recipient, between the two others', () => {
    const buttons = row(show([mail(1, CC)]));
    expect(buttons.hasAttribute('data-kito-reply-more')).toBe(true);
    expect(buttons.children).toHaveLength(3);
  });

  it('is not marked when only the user got it', () => {
    expect(row(show([mail(1)])).hasAttribute('data-kito-reply-more')).toBe(false);
  });

  it('goes by the newest message, which the buttons answer, not by the open one', () => {
    const [older, newest] = [mail(1), mail(2, CC)];
    expect(row(show([older, newest], older)).hasAttribute('data-kito-reply-more')).toBe(true);
    const [olderCc, newestAlone] = [mail(1, CC), mail(2)];
    expect(row(show([olderCc, newestAlone], olderCc)).hasAttribute('data-kito-reply-more')).toBe(false);
  });

  it('a mail\'s frame names the colours of the "..." only with Mizu', () => {
    const html = { htmlBody: [{ partId: '1', type: 'text/html' }], bodyValues: { '1': { value: '<p>Hi</p>', isTruncated: false } } } as unknown as Partial<Email>;
    expect(show([mail(1, html)]).querySelector('iframe')!.getAttribute('srcdoc')).toContain('data-kito-quote="light"');
    document.body.removeAttribute('data-theme-skin');
    expect(show([mail(1, html)]).querySelector('iframe')!.getAttribute('srcdoc')).not.toContain('data-kito-quote');
  });
});
