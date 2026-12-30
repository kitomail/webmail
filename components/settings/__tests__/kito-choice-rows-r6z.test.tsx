import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccountStore } from '@/stores/account-store';
import { useEmailStore } from '@/stores/email-store';
import { usePolicyStore } from '@/stores/policy-store';
import { useSettingsStore } from '@/stores/settings-store';
import { MultipleAccountsSection } from '../layout-settings';
import { KitoSelectValue } from '@/components/kitomail/kito-choice';

// kitomail r6z (21.12.2026): on a phone, "Tell accounts apart" is a choice row
// (the chosen option grey with a chevron, the phone's own menu) instead of
// three buttons; on a wider screen Bulwark's buttons stay.

vi.mock('../settings-section', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../settings-section')>()),
  SettingsSection: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const initial = {
  account: useAccountStore.getState(),
  email: useEmailStore.getState(),
  policy: usePolicyStore.getState(),
  settings: useSettingsStore.getState(),
};
const realMatchMedia = window.matchMedia;

const asPhone = (phone: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: phone && query.includes('767px'), media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia;
};

beforeEach(() => {
  useAccountStore.setState({
    accounts: [
      { id: 'a', email: 'a@example.org', displayName: 'A', isConnected: true },
      { id: 'b', email: 'b@example.org', displayName: 'B', isConnected: true },
    ],
    activeAccountId: 'a',
  } as never);
  useEmailStore.setState({ mailboxes: [] } as never);
  usePolicyStore.setState({ isSettingLocked: () => false, isSettingHidden: () => false, isFeatureEnabled: () => true } as never);
  useSettingsStore.setState({ showAccountDot: true, tintListRowsByAccount: false });
});

afterEach(() => {
  cleanup();
  window.matchMedia = realMatchMedia;
  useAccountStore.setState(initial.account, true);
  useEmailStore.setState(initial.email, true);
  usePolicyStore.setState(initial.policy, true);
  useSettingsStore.setState(initial.settings, true);
});

describe('Tell accounts apart on a phone (r6z)', () => {
  it('shows the chosen option with a select instead of three buttons', () => {
    asPhone(true);
    render(<MultipleAccountsSection />);
    const select = screen.getByTestId('kito-account-marker') as HTMLSelectElement;
    expect(select.value).toBe('dot');
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['dot', 'tint', 'none']);
    expect(select.closest('[data-kito-select-value]')?.querySelector('[data-kito-select-value-text]')?.textContent).toBe('account_marker.dot');
    expect(screen.queryByRole('button', { name: 'account_marker.tint' })).toBeNull();
  });

  it('choosing in the menu sets the same two settings as the buttons', () => {
    asPhone(true);
    render(<MultipleAccountsSection />);
    fireEvent.change(screen.getByTestId('kito-account-marker'), { target: { value: 'tint' } });
    expect(useSettingsStore.getState().tintListRowsByAccount).toBe(true);
    expect(useSettingsStore.getState().showAccountDot).toBe(false);
    fireEvent.change(screen.getByTestId('kito-account-marker'), { target: { value: 'none' } });
    expect(useSettingsStore.getState().tintListRowsByAccount).toBe(false);
    expect(useSettingsStore.getState().showAccountDot).toBe(false);
  });

  it('keeps Bulwark\'s buttons on a wider screen', () => {
    asPhone(false);
    render(<MultipleAccountsSection />);
    expect(screen.queryByTestId('kito-account-marker')).toBeNull();
    expect(screen.getByRole('button', { name: 'account_marker.tint' })).toBeTruthy();
  });
});

describe('KitoSelectValue', () => {
  it('names the select and shows the label of the chosen option', () => {
    const { container } = render(<KitoSelectValue value="b" options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }]} onChange={() => {}} ariaLabel="Pick" testId="pick" />);
    expect(screen.getByRole('combobox', { name: 'Pick' })).toBeTruthy();
    expect(container.querySelector('[data-kito-select-value-text]')?.textContent).toBe('Bravo');
  });
});
