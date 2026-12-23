import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { EmailComposer } from '../email-composer';


// kitomail (r6t, 20.12.2026, phone, Mizu): the subject as the composer's title, wandering into the head;
// title, fields and text scroll as one.

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('@/hooks/use-kito-phone', async (orig) => ({
  ...(await orig<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.on,
}));
// ─── Heavy component mocks ────────────────────────────────────────────────────

vi.mock('@/components/email/rich-text-editor', () => ({
  RichTextEditor: ({ onChange }: { onChange?: (html: string) => void }) => (
    React.createElement('div', { 'data-testid': 'rich-text-editor', onClick: () => onChange?.('') })
  ),
}));

vi.mock('@/components/plugins/plugin-slot', () => ({ PluginSlot: () => null }));
vi.mock('@/components/identity/sub-address-helper', () => ({ SubAddressHelper: () => null }));
vi.mock('@/components/templates/template-picker', () => ({ TemplatePicker: () => null }));
vi.mock('@/components/templates/template-form', () => ({ TemplateForm: () => null }));
vi.mock('@/components/files/file-preview-modal', () => ({ FilePreviewModal: () => null }));
vi.mock('@/hooks/use-focus-trap', () => ({
  useFocusTrap: () => ({ ref: { current: null } }),
}));
vi.mock('@/hooks/use-pro-multi-account-identities', () => ({
  useProMultiAccountIdentities: () => ({ enabled: false, groups: [], allIdentities: [] }),
  stripCrossAccountIdentityPrefix: (id: string) => ({ localAccountId: null, rawId: id }),
}));

// ─── Store mocks ──────────────────────────────────────────────────────────────
// vi.mock factories are hoisted, so all values must be defined inline.

vi.mock('@/stores/auth-store', () => {
  const state = {
    client: null,
    identities: [],
    primaryIdentity: null,
    isAuthenticated: false,
    isDemoMode: false,
    activeAccountId: null,
    connectionLost: false,
    getClientForAccount: () => undefined,
    getAllConnectedClients: () => new Map(),
    syncIdentities: () => {},
    refreshIdentities: async () => {},
  };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useAuthStore: hook };
});

vi.mock('@/stores/identity-store', () => {
  const state = { identities: [
    { id: 'i1', name: 'Main', email: 'main@example.org' },
    { id: 'i2', name: 'Support', email: 'help@example.org' },
    { id: 'i3', name: 'Team', email: 'help@example.org' },
  ], defaultIdentityId: 'i1' };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useIdentityStore: hook };
});

vi.mock('@/stores/account-store', () => {
  const state = { accounts: [], getAccountById: () => undefined };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useAccountStore: hook };
});

vi.mock('@/stores/email-store', () => {
  const state = {
    draftSaveEnabled: false,
    sendRawEmail: async () => ({ sent: true }),
  };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useEmailStore: hook };
});

vi.mock('@/stores/settings-store', () => {
  const state = {
    timeFormat: '24h',
    plainTextMode: false,
    subAddressDelimiter: '+',
    autoSelectReplyIdentity: true,
    attachmentReminderEnabled: false,
    attachmentReminderKeywords: [],
    sendDelaySeconds: 0,
    signaturePosition: 'above_quote',
    signatureSeparatorEnabled: false,
    requestReadReceiptDefault: false,
    addTrustedSender: () => {},
    trustedSendersAddressBook: null,
    replyOnlyIdentities: [],
  };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useSettingsStore: hook };
});

vi.mock('@/stores/contact-store', () => {
  const state = {
    contacts: [],
    getAutocomplete: async () => [],
    addToTrustedSendersBook: async () => {},
  };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useContactStore: hook };
});

vi.mock('@/stores/template-store', () => {
  const state = { templates: [], addTemplate: async () => {} };
  const hook = (sel?: (s: typeof state) => unknown) =>
    typeof sel === 'function' ? sel(state) : state;
  hook.getState = () => state;
  hook.setState = (p: Partial<typeof state>) => Object.assign(state, p);
  return { useTemplateStore: hook };
});

// ─── Misc dependency mocks ────────────────────────────────────────────────────

vi.mock('@/stores/toast-store', () => ({
  toast: { info: () => {}, error: () => {}, success: () => {} },
}));

vi.mock('@/lib/plugin-hooks', () => ({
  identityHooks: {
    onSignatureRender: { size: 0, transform: async (value: unknown) => value },
    onIdentitySelect: { size: 0, emit: async () => {} },
    onSelectReplyIdentity: { size: 0 },
  },
  templateHooks: {
    onTemplateRender: { size: 0, transform: async (value: unknown) => value },
    onTemplateApply: { size: 0, emit: async () => {} },
  },
  emailHooks: {
    onComposerOpen: { call: async () => [] },
    onRecipientChange: { call: async () => [] },
    getRecipientSuggestions: { call: async () => [] },
    onSend: { call: async () => [] },
    beforeSend: { call: async () => [] },
    onRecipientChipsChange: { transform: async (chips: unknown) => chips },
  },
  contactHooks: {
    search: { call: async () => [] },
  },
}));

vi.mock('@/lib/email-sanitization', () => ({
  sanitizeSignatureHtml: (v: string) => v,
  sanitizeEmailHtml: (v: string) => v,
  parseHtmlSafely: (html: string) => new DOMParser().parseFromString(html, 'text/html'),
}));

vi.mock('@/lib/reply-identity', () => ({
  resolveReplyFrom: () => null,
  findComposeIdentityId: () => null,
  findReplyIdentityId: () => null,
  findDraftIdentityId: () => null,
}));
vi.mock('@/lib/email-threading', () => ({
  computeReplyThreadingHeaders: () => ({ inReplyTo: [], references: [] }),
}));
vi.mock('@/lib/signature-utils', () => ({
  appendPlainTextSignature: (body: string) => body,
  getPlainTextSignature: () => '',
}));
vi.mock('@/lib/sub-addressing', () => ({ generateSubAddress: () => '' }));
vi.mock('@/lib/debug', () => ({ debug: () => {} }));
vi.mock('@/components/email/quoted-html', () => ({
  buildQuotedHtmlBlock: () => '',
  serializeEditorContent: () => '',
}));
vi.mock('@/lib/template-utils', () => ({ substitutePlaceholders: (s: string) => s }));

const BASE_DATA = {
  to: '',
  cc: '',
  bcc: '',
  subject: '',
  body: '',
  showCc: false,
  showBcc: false,
  selectedIdentityId: 'i1',
  subAddressTag: '',
  mode: 'compose' as const,
  draftId: null,
};

const FILES = Array.from({ length: 5 }, (_, i) => ({ blobId: `blob-${i}`, name: `foto-${i}.jpg`, type: 'image/jpeg', size: 1024 * (i + 1) }));
const WITH_FILES = { ...BASE_DATA, subject: 'Fotos', attachments: FILES };
const list = () => screen.findByTestId('composer-attachments');

describe('kitomail: attachments on the phone with Mizu stand under the subject and scroll with the message (r7l)', () => {
  beforeEach(() => { phone.on = true; document.body.setAttribute('data-theme-skin', 'mizu'); });
  afterEach(() => { document.body.removeAttribute('data-theme-skin'); });

  it('inside the one scrolling area: subject, files, text - and nothing left over the bar', async () => {
    render(<EmailComposer initialData={WITH_FILES} />);
    const files = await list();
    const main = document.querySelector('[data-kito-compose-mizu]')!;
    expect(main.contains(files)).toBe(true);
    const order = Array.from(document.querySelectorAll('[data-composer-subject], [data-testid="composer-attachments"], [data-composer-writing]'))
      .map((el) => el.hasAttribute('data-composer-subject') ? 'subject' : el.hasAttribute('data-composer-writing') ? 'text' : 'files');
    expect(order).toEqual(['subject', 'files', 'text']);
    expect(document.querySelector('[data-kito-compose-attachments]')!.nextElementSibling?.hasAttribute('data-composer-writing')).toBe(true);
    expect(main.nextElementSibling?.hasAttribute('data-composer-footer')).toBe(true);
    expect(screen.getAllByTestId('composer-attachments')).toHaveLength(1);
  });

  it('shows every file and is no list of its own, so a swipe on a card moves the message', async () => {
    render(<EmailComposer initialData={WITH_FILES} />);
    const files = await list();
    expect(files.children).toHaveLength(5);
    expect(files.className).not.toContain('overflow');
    expect(files.className).not.toContain('overscroll');
    expect(files.className).not.toContain('max-h-');
  });

  it('removing takes that file, and the last one leaves no empty strip', async () => {
    render(<EmailComposer initialData={{ ...WITH_FILES, attachments: FILES.slice(0, 2) }} />);
    await list();
    await act(async () => { fireEvent.click(screen.getByLabelText('recipient_remove foto-0.jpg')); });
    expect(screen.queryByText('foto-0.jpg')).toBeNull();
    expect(screen.getByText('foto-1.jpg')).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByLabelText('recipient_remove foto-1.jpg')); });
    const box = document.querySelector('[data-kito-compose-attachments]')!;
    expect(box.childElementCount).toBe(0);
    expect(box.className).not.toContain('border');
  });

  it('without Mizu, or on a wider screen, they stay below the text with their own bounded list', async () => {
    for (const set of [() => document.body.removeAttribute('data-theme-skin'), () => { document.body.setAttribute('data-theme-skin', 'mizu'); phone.on = false; }]) {
      set();
      const { unmount } = render(<EmailComposer initialData={WITH_FILES} />);
      const files = await list();
      expect(document.querySelector('[data-kito-compose-attachments]')).toBeNull();
      expect(files.className).toContain('overflow-y-auto');
      expect(files.className).toContain('max-h-[');
      expect(files.parentElement!.className).toContain('border-t');
      expect(files.parentElement!.nextElementSibling?.hasAttribute('data-composer-footer')).toBe(true);
      expect(document.querySelector('[data-composer-writing]')!.compareDocumentPosition(files) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      unmount();
    }
  });
});
