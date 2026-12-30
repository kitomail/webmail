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

describe('kitomail: composer title on the phone with Mizu', () => {
  beforeEach(() => { phone.on = true; document.body.setAttribute('data-theme-skin', 'mizu'); });
  afterEach(() => { document.body.removeAttribute('data-theme-skin'); });

  it('shows "New message" while there is no subject, then the subject as it is typed', async () => {
    render(<EmailComposer initialData={BASE_DATA} />);
    const title = await waitFor(() => {
      const el = document.querySelector('[data-kito-compose-title]');
      if (!el) throw new Error('no title');
      return el;
    });
    expect(title.textContent).toBe('new_message');
    expect(document.querySelector('[data-composer-header] [data-kito-subject-ghost]')?.textContent).toBe('new_message');
    await act(async () => { fireEvent.change(screen.getByTestId('composer-subject'), { target: { value: 'Treffen am Freitag' } }); });
    expect(document.querySelector('[data-kito-compose-title]')?.textContent).toBe('Treffen am Freitag');
    expect(document.querySelector('[data-composer-header] [data-kito-subject-ghost]')?.textContent).toBe('Treffen am Freitag');
  });

  it('title, fields and text scroll as one: the fields are never pinned', async () => {
    render(<EmailComposer initialData={BASE_DATA} />);
    const main = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('[data-kito-compose-mizu]');
      if (!el) throw new Error('no main');
      return el;
    });
    expect(main.className).toContain('overflow-y-auto');
    expect(main.firstElementChild?.hasAttribute('data-kito-compose-title-row')).toBe(true);
    const writing = document.querySelector<HTMLElement>('[data-composer-writing]');
    expect(writing?.className).not.toContain('overflow-auto');
  });

  it('From stands under To and above Subject in the page, so the keys and VoiceOver go in that order (r6v)', async () => {
    render(<EmailComposer initialData={BASE_DATA} />);
    await screen.findByTestId('composer-subject');
    const order = Array.from(document.querySelectorAll('[data-composer-to-row], [data-composer-from], [data-composer-subject]'))
      .map((el) => el.hasAttribute('data-composer-from') ? 'from' : el.hasAttribute('data-composer-subject') ? 'subject' : 'to');
    expect(order[0]).toBe('to');
    expect(order.slice(-2)).toEqual(['from', 'subject']);
  });

  it('without Mizu, or on a wider screen, the composer stays as it was', async () => {
    document.body.removeAttribute('data-theme-skin');
    const { unmount } = render(<EmailComposer initialData={BASE_DATA} />);
    await screen.findByTestId('composer-subject');
    expect(document.querySelector('[data-kito-compose-title]')).toBeNull();
    expect(document.querySelector('[data-kito-compose-mizu]')).toBeNull();
    expect(document.querySelector('[data-composer-from] ~ [data-composer-to-row]')).not.toBeNull();
    expect(document.querySelector('[data-kito-subject-ghost]')).toBeNull();
    unmount();
    document.body.setAttribute('data-theme-skin', 'mizu');
    phone.on = false;
    render(<EmailComposer initialData={BASE_DATA} />);
    await screen.findByTestId('composer-subject');
    expect(document.querySelector('[data-kito-compose-title]')).toBeNull();
  });
});
