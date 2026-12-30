import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useListConfirmDialog } from '@/hooks/use-list-confirm-dialog';
import { KITO_SHEET_CLOSE_MS } from '@/hooks/use-kito-phone';
import { KITO_STEP_SETTLE_MS, kitoStepsSettled, kitoTopStep, resetKitoSteps } from '@/lib/kito-steps';
import { useAuthStore } from '@/stores/auth-store';
import { useEmailStore } from '@/stores/email-store';

// kitomail r8z (Bulwark 1.22.8): "Delete forever?" is about a message of the list it was asked
// in. On a phone the question is a sheet that slides down first and answers after that, so the
// list can change between the tap and the answer.

const realMatchMedia = window.matchMedia;
beforeEach(() => {
  vi.useFakeTimers();
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width: 767px'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  resetKitoSteps();
  window.history.pushState({ page: 'here' }, '');
  resetKitoSteps();
  useAuthStore.setState({ activeAccountId: 'login-a' });
  useEmailStore.setState({ selectedMailbox: 'trash', viewingAccountId: null, selectedKeyword: null, searchQuery: '', emails: [] });
});
afterEach(async () => {
  vi.useRealTimers();
  await kitoStepsSettled();
  window.matchMedia = realMatchMedia;
  resetKitoSteps();
  useAuthStore.setState({ activeAccountId: null });
});

function Page({ answered }: { answered: (yes: boolean) => void }) {
  const { dialogProps, confirm } = useListConfirmDialog();
  return (
    <>
      <button type="button" onClick={() => { void confirm({ title: 'Delete forever?', message: '', confirmText: 'Delete', variant: 'destructive' }).then(answered); }}>ask</button>
      <ConfirmDialog {...dialogProps} />
    </>
  );
}

const sheet = () => document.querySelector('[data-kito-action-sheet]');
const slideDown = () => act(async () => { await vi.advanceTimersByTimeAsync(KITO_SHEET_CLOSE_MS + 50); });
const otherAccount = () => act(async () => { useEmailStore.setState({ selectedMailbox: 'team:trash' }); });
const otherLogin = () => act(async () => { useAuthStore.setState({ activeAccountId: 'login-b' }); });

async function ask() {
  const answered = vi.fn();
  render(<Page answered={answered} />);
  await act(async () => { fireEvent.click(screen.getByText('ask')); });
  expect(sheet()).not.toBeNull();
  return answered;
}

describe('a question about the mail list on a phone', () => {
  it('answers yes after it slid down, while its list is open', async () => {
    const answered = await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(answered).not.toHaveBeenCalled();
    await slideDown();
    expect(answered.mock.calls).toEqual([[true]]);
    expect(sheet()).toBeNull();
  });

  it.each([['folder', otherAccount], ['login', otherLogin]])('is gone with another %s, and leaves no step for Back', async (_what, change) => {
    vi.useRealTimers();
    const answered = await ask();
    expect(kitoTopStep()).not.toBeNull();
    await change();
    expect(sheet()).toBeNull();
    expect(answered.mock.calls).toEqual([[false]]);
    await act(() => new Promise<void>((r) => { setTimeout(r, KITO_STEP_SETTLE_MS + 60); }));
    expect(kitoTopStep()).toBeNull();
    expect((window.history.state as { page?: string }).page).toBe('here');
  });

  it.each([['folder', otherAccount], ['login', otherLogin]])('takes no yes when another %s opens while it slides down', async (_what, change) => {
    const answered = await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await change();
    await slideDown();
    expect(answered.mock.calls).toEqual([[false]]);
    expect(sheet()).toBeNull();
  });

  it('asks again as usual after that', async () => {
    const answered = await ask();
    await otherAccount();
    await slideDown();
    await act(async () => { fireEvent.click(screen.getByText('ask')); });
    expect(sheet()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await slideDown();
    expect(answered.mock.calls).toEqual([[false], [true]]);
  });
});
