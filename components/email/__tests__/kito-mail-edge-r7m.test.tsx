import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Email, Mailbox } from '@/lib/jmap/types';
import { useSettingsStore } from '@/stores/settings-store';

// kitomail r7m (23.12.2026, phone, Mizu): one left edge for the text of every mail, and the
// other messages of a conversation look like the open one.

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

const FILES = [
  { partId: '2', blobId: 'blob-a', name: 'foto.png', type: 'image/png', size: 2048, disposition: 'attachment' },
  { partId: '3', blobId: 'blob-b', name: 'plan.pdf', type: 'application/pdf', size: 4096, disposition: 'attachment' },
] as unknown as Email['attachments'];
const html = (value: string): Partial<Email> => ({
  htmlBody: [{ partId: '1', type: 'text/html' }], bodyValues: { '1': { value, isTruncated: false } },
} as unknown as Partial<Email>);
const NEWSLETTER = '<style>p{margin:0}</style><table width="100%" bgcolor="#dddddd"><tr><td>News</td></tr></table>';
const doc = (frame: Element | null) => frame?.getAttribute('srcdoc') ?? '';
/** The edge around the mail (on the frame's root), or null: it runs to the screen's edge. */
const edge = (frame: Element | null) => /:root:root:root \{ padding-inline: ([^ ]+) !important; \}/.exec(doc(frame))?.[1] ?? null;

describe('kitomail: one edge for every mail, and a conversation that looks like the open message (r7m)', () => {
  const onDownloadAttachment = vi.fn();
  const show = (older: Partial<Email>, open: Partial<Email> = {}) => {
    const last = mail(2, open);
    const { container } = render(
      <EmailViewer email={last} mailboxes={mailboxes} selectedMailbox="inbox" currentMailboxRole="inbox"
        mvConversation={[mail(1, older), last]} onDownloadAttachment={onDownloadAttachment} />,
    );
    const card = container.querySelector('[data-mv-conversation-card]');
    if (card) fireEvent.click(card);
    return { container, older: container.querySelector<HTMLElement>('[data-mv-conversation-expanded]')! };
  };
  beforeEach(() => {
    onDownloadAttachment.mockClear();
    document.body.setAttribute('data-theme-skin', 'mizu');
    document.documentElement.style.fontSize = '19px';
    useSettingsStore.setState({ interfaceLayout: 'mountain-view', markAsReadDelay: -1, messageSpacing: 'auto', mailAttachmentAction: 'preview' });
  });
  afterEach(() => {
    document.body.removeAttribute('data-theme-skin');
    document.documentElement.style.fontSize = '';
  });

  it('gives an HTML body the edge of the app, in the open message and in the others', () => {
    const { container, older } = show(html('<p>Hello</p>'), html('<p>Hi</p>'));
    const frames = [...container.querySelectorAll('iframe')];
    expect(frames).toHaveLength(2);
    expect(frames.map(edge)).toEqual(['19px', '19px']);
    expect(older.contains(frames[0])).toBe(true);
    // On the root, not as the body's padding, and after the frame's own rules for a narrow screen.
    expect(doc(frames[1]).indexOf(':root:root:root')).toBeGreaterThan(doc(frames[1]).indexOf('@media (max-width: 640px) { body'));
    expect(doc(frames[1])).toContain('body { padding: 16px 0; }');
  });

  it('follows a change of the text size', async () => {
    const { container } = show({}, html('<p>Hi</p>'));
    await act(async () => { document.documentElement.style.fontSize = '22px'; });
    await waitFor(() => expect(edge(container.querySelector('iframe'))).toBe('22px'));
  });

  it('lets a mail with a coloured canvas of its own run to the edge, in both places', () => {
    const { container } = show(html(NEWSLETTER), html(NEWSLETTER));
    expect([...container.querySelectorAll('iframe')].map(edge)).toEqual([null, null]);
  });

  it('a plain text mail starts at the same edge', () => {
    const { container } = show({});
    expect(container.querySelector<HTMLElement>('.email-content-text')!.style.paddingInline).toBe('1rem');
  });

  it('a plain text message in the conversation has the open message\'s text size and lines (r7w)', () => {
    const { container, older } = show({});
    const open = container.querySelector<HTMLElement>('.email-content-text')!;
    const other = older.querySelector<HTMLElement>('[data-plugin-source="email-body"]')!;
    expect(open.style.fontSize).not.toBe('');
    expect(other.style.fontSize).toBe(open.style.fontSize);
    expect(other.style.lineHeight).toBe(open.style.lineHeight);
  });

  it('shows the files of another message with the open message\'s cards', () => {
    const { older } = show({ attachments: FILES, hasAttachment: true });
    expect(older.hasAttribute('data-kito-like-open')).toBe(true);
    expect(older.querySelector('[data-conversation-attachments]')).toBeNull();
    expect(older.querySelectorAll('[data-testid="attachment"]')).toHaveLength(2);
  });

  it('a tap opens the file, Download saves it, both from that message\'s own source', () => {
    const { older } = show({ attachments: FILES, hasAttachment: true });
    const card = older.querySelectorAll<HTMLElement>('[data-testid="attachment"]')[1];
    const buttons = card.querySelectorAll('button');
    fireEvent.click(buttons[0]);
    expect(onDownloadAttachment.mock.calls[0].slice(0, 4)).toEqual(['blob-b', 'plan.pdf', 'application/pdf', false]);
    expect(onDownloadAttachment.mock.calls[0][4]).toBeTruthy();
    fireEvent.click(buttons[buttons.length - 1]);
    expect(onDownloadAttachment.mock.calls[1].slice(0, 4)).toEqual(['blob-b', 'plan.pdf', 'application/pdf', true]);
    // Neither folded the message.
    expect(screen.getAllByTestId('attachment')).toHaveLength(2);
  });

  it('other designs keep Bulwark\'s chips and its own padding', () => {
    document.body.removeAttribute('data-theme-skin');
    const { container, older } = show({ ...html('<p>Hello</p>'), attachments: FILES, hasAttachment: true }, html('<p>Hi</p>'));
    expect(older.hasAttribute('data-kito-like-open')).toBe(false);
    expect(older.querySelector('[data-conversation-attachments]')).not.toBeNull();
    expect(older.querySelector('[data-testid="attachment"]')).toBeNull();
    const frames = [...container.querySelectorAll('iframe')];
    expect(frames.map(edge)).toEqual([null, null]);
    expect(doc(frames[1])).toContain('padding: 1rem 1.25rem;');
    expect(frames[1].getAttribute('srcdoc')).toContain('body { padding-left: 0.75rem; padding-right: 0.75rem; }');
  });
});
