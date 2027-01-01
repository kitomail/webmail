import { readFileSync } from 'node:fs';
import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Mailbox } from '@/lib/jmap/types';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';

// kitomail (29.12.2026): customers never learn about each other, so nothing can
// be shared with another account: no folder, calendar, address book or file.

describe('sharing', () => {
  it('is off', () => {
    expect(KITOMAIL_FEATURES.sharing).toBe(false);
  });

  // Each list offers "Share…" only when its app hands it the way to.
  it.each([
    ['mail folders', 'components/mail/mail-app.tsx', /onShareFolder: KITOMAIL_FEATURES\.sharing && /, /onShareFolder: (?!KITOMAIL_FEATURES\.sharing && )/],
    ['calendars', 'components/calendar/calendar-page-sidebar.tsx', /onShareCalendar=\{KITOMAIL_FEATURES\.sharing && /, /onShareCalendar=\{(?!KITOMAIL_FEATURES\.sharing && )/],
    ['address books', 'components/contacts/contacts-app.tsx', /onShareAddressBook=\{KITOMAIL_FEATURES\.sharing && /, /onShareAddressBook=\{(?!KITOMAIL_FEATURES\.sharing && )/],
    ['files', 'components/files/use-files-sharing.ts', /const sharingEnabled = KITOMAIL_FEATURES\.sharing && /, /const sharingEnabled = (?!KITOMAIL_FEATURES\.sharing && )/],
  ])('of %s goes by that switch', (_what, file, gated, open) => {
    const text = readFileSync(file, 'utf8');
    expect(text).toMatch(gated);
    expect(text).not.toMatch(open);
  });

  it('is not in a folder\'s menu', async () => {
    const { MailboxContextMenu } = await import('@/components/layout/mailbox-context-menu');
    const mailbox = { id: 'a', name: 'Rechnungen', isShared: false, myRights: { mayShare: true, mayRename: true } } as unknown as Mailbox;
    const props: ComponentProps<typeof MailboxContextMenu> = {
      target: { kind: 'mailbox', mailbox, hasChildren: false }, position: { x: 1, y: 1 }, isOpen: true, onClose: vi.fn(), menuRef: { current: null }, mailboxes: [mailbox], onRenameFolder: vi.fn(),
    };
    const { rerender } = render(<MailboxContextMenu {...props} />);
    expect(screen.getByTestId('mailbox-rename')).toBeInTheDocument();
    expect(screen.queryByTestId('mailbox-share')).toBeNull();
    rerender(<MailboxContextMenu {...props} onShareFolder={vi.fn()} />);
    expect(screen.getByTestId('mailbox-share')).toBeInTheDocument();
  });
});
