import { render, screen, act, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { EmailComposer } from '../email-composer';
import { kitoCcBccNext, kitoFromLabel, kitoSharedFromAddresses } from '../kito-composer-head';

// kitomail (19.12.2026, phone): a simpler composer head - From shows the address alone
// (variant B), the To row has one chevron instead of Contacts, Cc and Bcc (variant A).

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

const rows = () => document.querySelectorAll('[data-composer-to-row]').length;

describe('kitomail: composer head on the phone', () => {
  beforeEach(() => { phone.on = true; });

  it('the To row has one chevron instead of Contacts, Cc and Bcc; it opens and closes Cc and Bcc together', async () => {
    render(<EmailComposer initialData={BASE_DATA} />);
    const toggle = await screen.findByTestId('composer-cc-bcc-toggle');
    const toRow = screen.getByTestId('composer-to');
    expect(toRow.querySelector('[data-testid="composer-directory-picker"]')).toBeNull();
    expect(Array.from(toRow.querySelectorAll('button')).some((b) => b.textContent === 'Cc' || b.textContent === 'Bcc')).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(rows()).toBe(1);
    await act(async () => { fireEvent.click(toggle); });
    expect(rows()).toBe(3);
    expect(screen.getByTestId('composer-cc-bcc-toggle').getAttribute('aria-expanded')).toBe('true');
    await act(async () => { fireEvent.click(screen.getByTestId('composer-cc-bcc-toggle')); });
    expect(rows()).toBe(1);
  });

  it('From lists the address alone, the name only where two senders share the address', async () => {
    render(<EmailComposer initialData={BASE_DATA} />);
    const from = await screen.findByTestId('composer-from');
    const texts = Array.from(from.querySelectorAll('option')).map((o) => o.textContent);
    expect(texts).toContain('main@example.org');
    expect(texts).toContain('Support <help@example.org>');
    expect(texts).toContain('Team <help@example.org>');
    expect(texts).not.toContain('Main <main@example.org>');
  });

  it('on a wider screen everything stays as in Bulwark', async () => {
    phone.on = false;
    render(<EmailComposer initialData={BASE_DATA} />);
    const from = await screen.findByTestId('composer-from');
    expect(Array.from(from.querySelectorAll('option')).map((o) => o.textContent)).toContain('Main <main@example.org>');
    expect(screen.queryByTestId('composer-cc-bcc-toggle')).toBeNull();
    const toRow = screen.getByTestId('composer-to');
    expect(Array.from(toRow.querySelectorAll('button')).some((b) => b.textContent === 'Cc')).toBe(true);
    expect(Array.from(toRow.querySelectorAll('button')).some((b) => b.textContent === 'Bcc')).toBe(true);
  });
});

describe('kitomail: composer head helpers', () => {
  it('finds the addresses two senders share, ignoring case', () => {
    expect([...kitoSharedFromAddresses([{ email: 'A@x.org' }, { email: 'a@x.org' }, { email: 'b@x.org' }, { email: null }])]).toEqual(['a@x.org']);
  });

  it('a sender without a name is its address everywhere', () => {
    expect(kitoFromLabel({ name: '', email: 'a@x.org' }, 'a@x.org', false, new Set())).toBe('a@x.org');
    expect(kitoFromLabel({ name: 'A', email: 'a@x.org' }, 'a@x.org', true, new Set(['a@x.org']))).toBe('A <a@x.org>');
  });

  it('closing keeps a row that holds an address', () => {
    expect(kitoCcBccNext({ showCc: false, showBcc: false, ccCount: 0, bccCount: 0 })).toEqual({ showCc: true, showBcc: true });
    expect(kitoCcBccNext({ showCc: true, showBcc: true, ccCount: 1, bccCount: 0 })).toEqual({ showCc: true, showBcc: false });
    expect(kitoCcBccNext({ showCc: true, showBcc: false, ccCount: 0, bccCount: 0 })).toEqual({ showCc: false, showBcc: false });
  });
});
