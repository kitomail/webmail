import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '@/stores/settings-store';
import type { FilterRule } from '@/lib/jmap/sieve-types';
import type { Mailbox } from '@/lib/jmap/types';

// kitomail (Style Guide „Filter“, Patch r2n, 10.12.2026).

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key),
  useLocale: () => 'en',
}));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { KitoFilterList } = await import('@/components/settings/kito-filter-settings');
const { RuleEditor } = await import('@/components/filters/rule-editor');
const { KITO_FILTER_KINDS, kitoRuleFolderAllowed } = await import('@/lib/kito-filter-options');

const box = (id: string, name: string, role: string | null) =>
  ({ id, name, role, parentId: null, sortOrder: 0, isSubscribed: true, totalEmails: 0, unreadEmails: 0 }) as unknown as Mailbox;
const mailboxes = [box('in', 'Inbox', 'inbox'), box('dr', 'Drafts', 'drafts'), box('se', 'Sent', 'sent'), box('tr', 'Trash', 'trash'), box('ju', 'Junk', 'junk'), box('nl', 'Newsletter', null)];

const rule = (over: Partial<FilterRule> = {}): FilterRule => ({
  id: 'r1', name: 'Newsletter', enabled: true, matchType: 'any',
  conditions: [{ field: 'from', comparator: 'domain_is', value: 'news.de' }],
  actions: [{ type: 'move', mailboxId: 'nl', value: 'Newsletter' }],
  stopProcessing: true, ...over,
});

const listProps = {
  mailboxes, vacationEnabled: false, forwardsIgnored: false,
  onNew: vi.fn(), onOpen: vi.fn(), onMove: vi.fn(), onVacation: vi.fn(),
  onAskReset: vi.fn(async () => ({ message: 'reset_warning', reset: vi.fn() })), scripts: [], onSwitchOn: vi.fn(),
};

beforeEach(() => {
  useSettingsStore.setState({ emailKeywords: [{ id: 'work', label: 'Work', color: 'red' }] });
});

describe('Email filters on the phone', () => {
  it('shows the empty state without rules and the lilac add card', () => {
    render(<KitoFilterList {...listProps} rules={[]} state="ready" />);
    expect(screen.getByTestId('kito-filters-empty').textContent).toContain('no_rules');
    expect(screen.getByTestId('kito-filters-new').textContent).toContain('add_rule');
    expect(screen.queryByText('raw_editor')).toBeNull();
    expect(screen.queryByText('show_rule_details')).toBeNull();
  });

  it('lists rules in two lines with a grip, „off“ for a rule that is off, no hint', () => {
    render(<KitoFilterList {...listProps} rules={[rule(), rule({ id: 'r2', name: 'Shop', enabled: false })]} state="ready" />);
    const row = screen.getByTestId('kito-rule-r1');
    expect(row.textContent).toContain('Newsletter');
    expect(row.textContent).toContain('condition_fields.from comparators.domain_is news.de → Newsletter');
    expect(row.querySelector('[data-kito-grip]')).toBeTruthy();
    expect(screen.getByTestId('kito-rule-r2').textContent).toContain('off');
    expect(screen.queryByTestId('kito-filters-empty')).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: /Newsletter/ }));
    expect(listProps.onOpen).toHaveBeenCalled();
  });

  it('rules changed in another app: the hint and Reset, asked without a title', async () => {
    render(<KitoFilterList {...listProps} rules={[]} state="opaque" />);
    expect(screen.getByTestId('kito-filters-opaque').textContent).toContain('opaque_warning');
    fireEvent.click(screen.getByTestId('kito-filters-reset'));
    const sheet = await screen.findByTestId('kito-filters-reset-sheet');
    expect(sheet.textContent).toContain('reset_warning');
    expect(sheet.textContent).not.toContain('reset_title');
    expect(sheet.textContent).not.toContain('open_sieve_editor');
  });

  it('says so when starting over also ends the automatic reply, and resets only then', async () => {
    const reset = vi.fn();
    const onAskReset = vi.fn(async () => ({ message: 'reset_warning reset_reply_off', reset }));
    render(<KitoFilterList {...listProps} onAskReset={onAskReset} rules={[]} state="opaque" />);
    fireEvent.click(screen.getByTestId('kito-filters-reset'));
    const sheet = await screen.findByTestId('kito-filters-reset-sheet');
    expect(sheet.textContent).toContain('reset_reply_off');
    expect(reset).not.toHaveBeenCalled();
    fireEvent.click(within(sheet).getByRole('button', { name: 'confirm_reset' }));
    await waitFor(() => expect(reset).toHaveBeenCalledOnce());
  });

  it('several scripts and none switched on: a row each, no rule to change by accident', async () => {
    const answers: boolean[] = [];
    const onSwitchOn = vi.fn(async (_id: string, ask: (message: string) => Promise<boolean>) => { answers.push(await ask('reply_off')); });
    render(<KitoFilterList {...listProps} onSwitchOn={onSwitchOn} scripts={[{ id: 's1', name: 'One' }, { id: 's2', name: 'Two' }]} rules={[rule()]} state="off" />);
    expect(screen.getByTestId('kito-filters-off').textContent).toContain('scripts_off');
    expect(screen.queryByTestId('kito-filters-new')).toBeNull();
    expect(screen.queryByTestId('kito-rule-r1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Two/ }));
    expect(onSwitchOn).toHaveBeenCalledWith('s2', expect.any(Function));
    const sheet = await screen.findByTestId('kito-filters-switch-sheet');
    expect(sheet.textContent).toContain('reply_off');
    fireEvent.click(within(sheet).getByRole('button', { name: 'switch_on' }));
    await waitFor(() => expect(answers).toEqual([true]));
  });
});

describe('Rule form on the phone', () => {
  const editor = (over: Partial<Parameters<typeof RuleEditor>[0]> = {}) => {
    const onSave = vi.fn();
    render(<RuleEditor mailboxes={mailboxes} onSave={onSave} onClose={() => {}} {...over} />);
    return { onSave, form: screen.getByTestId('kito-rule-form') };
  };

  it('offers four conditions and four actions, no period, no forward or reject', () => {
    const { form } = editor();
    const kinds = Array.from((within(form).getByTestId('kito-rule-kind-0') as HTMLSelectElement).options).map((o) => o.value);
    expect(kinds).toEqual([...KITO_FILTER_KINDS]);
    const comparators = Array.from((within(form).getByTestId('kito-rule-comparator-0') as HTMLSelectElement).options).map((o) => o.value);
    expect(comparators).toEqual(['address_is', 'domain_is', 'contains']);
    for (const id of ['kito-rule-move', 'kito-rule-read', 'kito-rule-star', 'kito-rule-tag']) expect(within(form).getByTestId(id)).toBeTruthy();
    expect(within(form).queryByTestId('kito-rule-forward')).toBeNull();
    expect(within(form).queryByTestId('kito-rule-reject')).toBeNull();
    expect(within(form).queryByText('period_toggle')).toBeNull();
    expect(within(form).queryByText('editor.continue_rules')).toBeNull();
    expect(within(form).queryByTestId('kito-rule-enabled')).toBeNull();
    expect(within(form).queryByTestId('kito-rule-remove-0')).toBeNull();
  });

  it('two conditions: „one/every“ and a red remove row on each', () => {
    const { form } = editor();
    fireEvent.click(within(form).getByTestId('kito-rule-add-condition'));
    expect(within(form).getByTestId('kito-rule-match')).toBeTruthy();
    expect(within(form).getByTestId('kito-rule-remove-0')).toBeTruthy();
    expect(within(form).getByTestId('kito-rule-remove-1')).toBeTruthy();
  });

  it('saves only with name, value and an action, and always as the last rule run', () => {
    const { onSave, form } = editor();
    const save = screen.getByRole('button', { name: 'save' });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(form).getByTestId('kito-rule-name'), { target: { value: 'Shop' } });
    fireEvent.change(within(form).getByTestId('kito-rule-value-0'), { target: { value: 'shop@example.de' } });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(form).getByTestId('kito-rule-read'));
    expect((save as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(save);
    const saved = onSave.mock.calls[0][0] as FilterRule;
    expect(saved.stopProcessing).toBe(true);
    expect(saved.conditions).toEqual([{ field: 'from', comparator: 'address_is', value: 'shop@example.de' }]);
    expect(saved.actions).toEqual([{ type: 'mark_read' }]);
  });

  it('folder choice: Inbox, Archive, Spam and own folders, no Drafts, Sent or Trash', () => {
    expect(mailboxes.filter(kitoRuleFolderAllowed).map((m) => m.id)).toEqual(['in', 'ju', 'nl']);
    const { form } = editor({ rule: rule() });
    fireEvent.click(within(form).getByTestId('kito-rule-folder'));
    const page = screen.getByTestId('kito-rule-folder-page');
    expect(within(page).queryByTestId('kito-rule-folder-dr')).toBeNull();
    expect(within(page).queryByTestId('kito-rule-folder-tr')).toBeNull();
    expect(within(page).getByTestId('kito-rule-folder-nl').getAttribute('aria-pressed')).toBe('true');
  });

  it('an existing rule: „enable“ on top, delete asked in an action sheet', async () => {
    const onDelete = vi.fn();
    const { form } = editor({ rule: rule(), onDelete });
    expect(within(form).getByTestId('kito-rule-enabled')).toBeTruthy();
    fireEvent.click(within(form).getByTestId('kito-rule-delete'));
    expect(onDelete).not.toHaveBeenCalled();
    const sheet = screen.getByTestId('kito-rule-delete-sheet');
    fireEvent.click(within(sheet).getByRole('button', { name: 'confirm_delete' }));
    await waitFor(() => expect(onDelete).toHaveBeenCalled());
  });

  it('keeps an action a rule still uses, so it can be switched off', () => {
    const { form } = editor({ rule: rule({ actions: [{ type: 'forward', value: 'a@b.de' }] }) });
    expect(within(form).getByTestId('kito-rule-forward')).toBeTruthy();
  });
});
