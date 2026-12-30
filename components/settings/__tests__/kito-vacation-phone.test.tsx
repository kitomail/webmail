import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { mockStalwartAccount } from '@/lib/filters/__tests__/sieve-mock';
import { useAuthStore } from '@/stores/auth-store';
import { useVacationStore } from '@/stores/vacation-store';

// kitomail (Style Guide „Abwesenheit“, Patch r2o, 10.12.2026).

const toast = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), info: vi.fn() }));
vi.mock('@/stores/toast-store', () => ({ toast }));
vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key} ${Object.values(values).join(' ')}` : key);
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
const wheels = vi.hoisted(() => ({ on: false }));
vi.mock('@/hooks/use-kito-wheels', () => ({ useKitoWheels: () => wheels.on }));
const editorProps = vi.hoisted(() => ({ last: {} as Record<string, unknown> }));
vi.mock('@/components/email/rich-text-editor', () => ({
  RichTextEditor: (props: { content: string; onChange: (html: string) => void; orderedList?: boolean; toolbar?: string }) => {
    editorProps.last = props;
    return <textarea data-testid="message-editor" value={props.content} onChange={(e) => props.onChange(e.target.value)} />;
  },
}));

const { VacationSettings } = await import('../vacation-settings');

const initial = { auth: useAuthStore.getState(), vacation: useVacationStore.getState() };
afterEach(() => {
  wheels.on = false;
  useAuthStore.setState(initial.auth, true);
  useVacationStore.setState(initial.vacation, true);
});

async function open() {
  const server = mockStalwartAccount('a', [], ['vacation']);
  useAuthStore.setState({ client: server.client as never });
  useVacationStore.setState({ isSupported: true });
  render(<VacationSettings />);
  await waitFor(() => expect(useVacationStore.getState().isLoading).toBe(false));
  return screen.findByTestId('kito-vacation');
}

describe('Out of office on the phone', () => {
  it('shows the switch, the dates as rows and the message card; nothing else', async () => {
    const page = await open();
    expect(within(page).getByTestId('kito-vacation-enabled')).toBeTruthy();
    expect(within(page).getByTestId('kito-vacation-from').textContent).toContain('from_placeholder');
    expect(within(page).getByTestId('kito-vacation-to').textContent).toContain('until_placeholder');
    expect(within(page).getByTestId('kito-vacation-subject')).toBeTruthy();
    expect(within(page).getByTestId('message-editor')).toBeTruthy();
    for (const gone of ['audience.label', 'preview.show', 'forward.title', 'label', 'saved']) {
      expect(within(page).queryByText(gone)).toBeNull();
    }
    expect(document.querySelector('[data-settings-section]')).toBeNull();
    expect(editorProps.last.orderedList).toBe(false);
    expect(editorProps.last.toolbar).toBe('short');
  });

  it('a date picked shows as the value; an end before the start is an error under the card', async () => {
    const page = await open();
    fireEvent.change(within(page).getByTestId('kito-vacation-from-input'), { target: { value: '2027-01-04T18:00' } });
    fireEvent.change(within(page).getByTestId('kito-vacation-to-input'), { target: { value: '2026-12-22T08:00' } });
    expect(within(page).getByTestId('kito-vacation-from').textContent).not.toContain('from_placeholder');
    expect(within(page).getByRole('alert').textContent).toContain('warnings.end_before_start');
  });

  it('on Android day and time come from one sheet, are saved, and can be taken out (r8p)', async () => {
    wheels.on = true;
    const page = await open();
    const row = within(page).getByTestId('kito-vacation-from');
    expect(row.querySelector('input')).toBeNull();
    fireEvent.click(within(page).getByTestId('kito-vacation-from-input'));
    fireEvent.click(document.querySelector('.kito-wheel-sheet [data-kito-sheet-save]')!);
    expect(row.textContent).not.toContain('from_placeholder');
    await waitFor(() => expect(useVacationStore.getState().fromDate).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:00:00/));
    fireEvent.click(within(page).getByTestId('kito-vacation-from-input'));
    fireEvent.click(await screen.findByTestId('kito-wheels-clear'));
    expect(row.textContent).toContain('from_placeholder');
    await waitFor(() => expect(useVacationStore.getState().fromDate ?? null).toBeNull());
  });
});
