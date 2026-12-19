import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { JMAPClient } from '@/lib/jmap/client';
import { useEmailStore } from '@/stores/email-store';
import { useAuthStore } from '@/stores/auth-store';
import type { Email, Mailbox } from '@/lib/jmap/types';
import { EmailList } from '../email-list';

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

// kitomail (Style Guide, like Files › Trash; 09.12.2026, variant A): on the phone
// Trash and Spam have a round bin button instead of the banner.

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key),
  useLocale: () => 'en',
  useFormatter: () => ({
    dateTime: (d: Date | string) => String(d),
    relativeTime: (d: Date | string) => String(d),
    number: (n: number) => String(n),
  }),
}));
vi.mock('@/components/plugins/plugin-slot', () => ({ PluginSlot: () => null }));
vi.mock('@/hooks/use-email-drag', () => ({ useEmailDrag: () => ({ dragHandlers: {}, isDragging: false }) }));
vi.mock('@/components/ui/avatar', () => ({ Avatar: () => null }));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ stalwartFeaturesEnabled: false, isLoading: false }) }));

const initialEmail = useEmailStore.getState();
const initialAuth = useAuthStore.getState();

function mailbox(id: string, name: string, role: string): Mailbox {
  return { id, name, role, accountId: 'c', totalEmails: 1, unreadEmails: 0, totalThreads: 1, unreadThreads: 0,
    myRights: { mayReadItems: true, mayAddItems: true, mayRemoveItems: true } } as Mailbox;
}

function LiveEmailList() {
  const emails = useEmailStore(state => state.emails);
  return <EmailList emails={emails} />;
}

function show(selected: string, withRefusedMessage = false) {
  const emails = [{ id: 'm1', threadId: 't1', blobId: 'b1', mailboxIds: { [selected]: true }, keywords: {}, subject: 'Hello',
    receivedAt: '2026-10-01T00:00:00Z', from: [{ email: 'someone@example.org' }], size: 1, hasAttachment: false } as Email];
  const refused = withRefusedMessage
    ? { ...emails[0], id: 'kept', threadId: 'kept', subject: 'Kept message', keywords: { $seen: true } }
    : null;
  if (refused) emails.push(refused);
  const trash = mailbox('trash', 'Deleted Items', 'trash');
  if (refused) Object.assign(trash, { totalEmails: 2, unreadEmails: 1, totalThreads: 2, unreadThreads: 1 });
  useEmailStore.setState({
    emails,
    selectedEmail: refused,
    mailboxes: [mailbox('junk', 'Junk', 'junk'), trash],
    selectedMailbox: selected,
    totalEmails: emails.length,
  });
  render(<LiveEmailList />);
  return trash;
}

beforeEach(() => {
  const client = JMAPClient.withBearer('https://list.example.invalid', 'synthetic', 'someone@example.org');
  Object.assign(client, { apiUrl: 'https://list.example.invalid/jmap', accountId: 'c' });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ methodResponses: [] }))));
  useAuthStore.setState({ activeAccountId: 'acc', client, getClientForAccount: () => client } as never);
  useEmailStore.setState(initialEmail, true);
});

afterEach(() => {
  useAuthStore.setState(initialAuth, true);
  vi.unstubAllGlobals();
});

describe('EmailList empty-folder button on the phone', () => {
  it('shows the bin button in Trash, not the banner', () => {
    show('trash');
    const fab = screen.getByTestId('kito-empty-folder-fab');
    expect(fab.getAttribute('aria-label')).toBe('mail_p2_folders.empty_trash');
    expect(screen.queryByText(/empty_hint/)).toBeNull();
  });

  it('names Spam in the button of the Spam folder', () => {
    show('junk');
    expect(screen.getByTestId('kito-empty-folder-fab').getAttribute('aria-label')).toBe('mail_p2_folders.empty_spam');
  });
});
