import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// kitomail (09.12.2026): Composing shows only the signature and Undo send,
// Reading only Downloads; "Always show emails in light mode" sits on Appearance.

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'en' }));
let phone = true;
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone,
}));

const { ComposingSettings } = await import('@/components/settings/composing-settings');
const { ReadingSettings } = await import('@/components/settings/reading-settings');
const { AppearanceSettings } = await import('@/components/settings/appearance-settings');
const { tabSearchEntries } = await import('@/lib/settings-search');
const { firstSentence } = await import('@/lib/kito-label');
const { KITOMAIL_FEATURES } = await import('@/lib/kitomail-features');

const FIXED = [
  'plain_text_mode.label', 'recipient_mentions.label', 'shared_sent_recipients.label', 'rtl_editing.label',
  'quick_reply.label', 'reply_quote.label', 'signature_position.label', 'signature_new_mail.label',
  'signature_reply_forward.label', 'signature_separator.label', 'attachment_reminder.label',
  'empty_subject_warning.label', 'placeholder_warning.label', 'archive_after_reply.label', 'reply_from_received.label',
];

afterEach(() => { phone = true; });

describe('Composing', () => {
  it('on the phone: a Signature row and Undo send, nothing else', () => {
    render(<ComposingSettings />);
    expect(screen.getByTestId('kito-composing-signature').textContent).toContain('signature_label');
    expect(screen.getByTestId('kito-composing-undo-send')).toBeTruthy();
    expect(screen.getByText('sections.sending')).toBeTruthy();
    for (const label of FIXED) expect(screen.queryByText(label)).toBeNull();
    // The editor is on its own page, not on this one.
    expect(screen.queryByTestId('kito-signature-page')).toBeNull();
  });

  it('on the desktop: the signatures and Undo send, nothing else', () => {
    phone = false;
    render(<ComposingSettings />);
    expect(screen.getByText('undo_send.label')).toBeTruthy();
    expect(screen.getAllByText('title').length).toBeGreaterThan(0);
    for (const label of FIXED) expect(screen.queryByText(label)).toBeNull();
  });
});

describe('Reading', () => {
  it('keeps only Downloads', () => {
    phone = false;
    render(<ReadingSettings />);
    for (const label of ['mark_read.label', 'message_spacing.label', 'always_light_mode.label', 'attachment_click_action.label']) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });
});

describe('Appearance', () => {
  it('on the phone: light mode for emails in the card under Light or dark', () => {
    render(<AppearanceSettings />);
    expect(screen.getByTestId('kito-appearance-light-mail')).toBeTruthy();
  });

  it('on the desktop: the same row on the page', () => {
    phone = false;
    render(<AppearanceSettings />);
    expect(screen.getByText('always_light_mode.label')).toBeTruthy();
  });
});

describe('Settings search', () => {
  it('finds only what the pages show', () => {
    const composing = tabSearchEntries.composing.map((e) => e.label);
    expect(composing).toContain('compose_words.undo_send.label');
    expect(composing).not.toContain('settings.email_behavior.plain_text_mode.label');
    expect(composing).not.toContain('settings.email_behavior.attachment_reminder.label');
    const reading = tabSearchEntries.reading.map((e) => e.label);
    expect(reading.every((label) => label.startsWith('settings.downloads.'))).toBe(true);
    expect(tabSearchEntries.appearance.map((e) => e.label)).toContain('settings.email_behavior.always_light_mode.label');
  });
});

describe('Signature hint', () => {
  it('keeps the first sentence of Bulwark\'s text', () => {
    expect(KITOMAIL_FEATURES.signatureSources).toBe(false);
    expect(firstSentence('Steht am Ende der Nachrichten, die du schreibst. Jede Adresse hat ihre eigene.'))
      .toBe('Steht am Ende der Nachrichten, die du schreibst.');
    expect(firstSentence('Added at the end of the messages you write. Each address has its own.'))
      .toBe('Added at the end of the messages you write.');
    expect(firstSentence('書いたメッセージの最後に付きます。各アドレス')).toBe('書いたメッセージの最後に付きます。');
    expect(firstSentence('No full stop here')).toBe('No full stop here');
  });
});

describe('Accessibility', () => {
  it('has no links to the settings that are fixed now', async () => {
    phone = false;
    const { AccessibilitySettings } = await import('@/components/settings/accessibility-settings');
    render(<AccessibilitySettings />);
    for (const label of ['light_mode.label', 'reading.label', 'send_warnings_link.label']) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });
});
