import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (r8p): Send later and out of office ask for a day and a time in one sheet on Android.

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'de' }));

const { KitoWheelWhenButton } = await import('../kito-wheel-button');
const { KITO_WHEEL_ROW } = await import('../kito-wheels');
const { ScheduleSendDialog } = await import('@/components/email/schedule-send-dialog');
const { useSettingsStore } = await import('@/stores/settings-store');

function device({ ios = false, narrow = true } = {}) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('coarse') || (query.includes('max-width: 767px') ? narrow : query.includes('reduced-motion')),
    media: query, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  }));
  vi.stubGlobal('CSS', { supports: (name: string) => ios && name === '-webkit-touch-callout' });
}

const rows = (field: string) => document.querySelector<HTMLElement>(`[data-kito-wheel="${field}"] [data-kito-wheel-rows]`)!;
const chosen = (...fields: string[]) => fields.map((field) => rows(field).querySelector('[data-on]')?.textContent);
function turn(field: string, by: number) {
  const list = rows(field);
  fireEvent.touchStart(list);
  list.scrollTop += by * KITO_WHEEL_ROW;
  fireEvent.scroll(list);
  act(() => { vi.advanceTimersByTime(40); });
  fireEvent.touchEnd(list);
  act(() => { vi.advanceTimersByTime(400); });
}
const press = (what: 'save' | 'cancel') => {
  fireEvent.click(document.querySelector(`.kito-wheel-sheet [data-kito-sheet-${what}]`)!);
  act(() => { vi.advanceTimersByTime(400); });
};

function When({ from = '', start, told = () => {} }: { from?: string; start?: string; told?: (value: string) => void }) {
  const [value, setValue] = useState(from);
  return <KitoWheelWhenButton value={value} start={start} label="Bis" onChange={(v) => { told(v); setValue(v); }} />;
}
const open = () => fireEvent.click(screen.getByRole('button', { name: 'Bis' }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date'] });
  vi.setSystemTime(new Date(2026, 11, 30, 16, 30));
  useSettingsStore.setState({ timeFormat: '24h' });
  Element.prototype.scrollTo = function scrollTo(this: Element, to?: unknown) { this.scrollTop = (to as ScrollToOptions).top ?? 0; fireEvent.scroll(this); } as typeof Element.prototype.scrollTo;
  device();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a day and a time in one sheet (kitomail r8p)', () => {
  it('turns over the end of the year and is taken with one check mark', () => {
    const told = vi.fn();
    render(<When from="2026-12-30T18:00" told={told} />);
    open();
    expect(chosen('date', 'hour', 'minute')).toEqual(['Mi30. Dez.', '18', '00']);
    turn('date', 5);
    turn('hour', -10);
    turn('minute', 30);
    expect(chosen('date', 'hour', 'minute')).toEqual(['Mo4. Jan.', '08', '30']);
    expect(told).not.toHaveBeenCalled();
    press('save');
    expect(told).toHaveBeenCalledExactlyOnceWith('2027-01-04T08:30');
  });

  it('X leaves it as it was', () => {
    const told = vi.fn();
    render(<When from="2026-12-30T18:00" told={told} />);
    open();
    turn('date', 5);
    press('cancel');
    open();
    expect(chosen('date')).toEqual(['Mi30. Dez.']);
    expect(told).not.toHaveBeenCalled();
  });

  it('without one it starts on the next full hour, or where the start of the period is', () => {
    const first = render(<When />);
    open();
    expect(chosen('date', 'hour', 'minute')).toEqual(['Mi30. Dez.', '17', '00']);
    expect(screen.queryByTestId('kito-wheels-clear')).toBeNull();
    first.unmount();
    const second = render(<When start="2027-01-18T08:00" />);
    open();
    expect(chosen('date', 'hour', 'minute')).toEqual(['Mo18. Jan.', '08', '00']);
    second.unmount();
    // A start further away than the days on offer: the wheel has it all the same.
    const far = render(<When start="2028-06-05T08:00" />);
    open();
    expect(chosen('date')).toEqual(['Mo5. Juni']);
    far.unmount();
    // A start that has passed is no help.
    render(<When start="2026-07-01T08:00" />);
    open();
    expect(chosen('date')).toEqual(['Mi30. Dez.']);
  });

  it('can be taken out where one is set', () => {
    const told = vi.fn();
    render(<When from="2027-01-18T08:00" told={told} />);
    open();
    fireEvent.click(screen.getByTestId('kito-wheels-clear'));
    expect(told).toHaveBeenCalledExactlyOnceWith('');
  });

  it('shows a day from long ago, and has morning and afternoon with the 12-hour setting', () => {
    useSettingsStore.setState({ timeFormat: '12h' });
    const told = vi.fn();
    render(<When from="2026-07-01T00:15" told={told} />);
    open();
    expect(chosen('date', 'hour', 'minute', 'half')).toEqual(['Mi1. Juli', '12', '15', 'AM']);
    turn('half', 1);
    press('save');
    expect(told).toHaveBeenCalledWith('2026-07-01T12:15');
  });
});

describe('Send later (kitomail r8p)', () => {
  const dialog = (onSchedule = vi.fn(), maxDelayedSend = 30 * 86_400) => {
    render(<ScheduleSendDialog isOpen onClose={vi.fn()} onSchedule={onSchedule} supported maxDelayedSend={maxDelayedSend} />);
    return onSchedule;
  };
  const schedule = () => fireEvent.click(document.querySelector('[data-kito-dialog-sheet]:not(.kito-wheel-sheet) [data-kito-sheet-save]')!);

  it('has the time as a row, written like the times above it; the check mark schedules for it', () => {
    const onSchedule = dialog();
    const row = within(screen.getByTestId('kito-schedule-when')).getByRole('button');
    expect(document.querySelector('input[type="datetime-local"]')).toBeNull();
    const before = row.textContent;
    fireEvent.click(row);
    expect(chosen('date', 'hour', 'minute')).toEqual(['Do31. Dez.', '08', '00']);
    turn('date', 1);
    turn('hour', 2);
    press('save');
    expect(onSchedule).not.toHaveBeenCalled();
    expect(row.textContent).not.toBe(before);
    schedule();
    expect(onSchedule).toHaveBeenCalledExactlyOnceWith(new Date(2027, 0, 1, 10, 0).toISOString());
  });

  it('offers the days the server holds a message for, from today on', () => {
    dialog();
    fireEvent.click(within(screen.getByTestId('kito-schedule-when')).getByRole('button'));
    expect(rows('date').children).toHaveLength(31);
    expect(rows('date').firstElementChild?.textContent).toBe('Mi30. Dez.');
  });

  it('a time that has passed is said under the row, until another is picked', () => {
    const onSchedule = dialog();
    const row = within(screen.getByTestId('kito-schedule-when')).getByRole('button');
    fireEvent.click(row);
    turn('date', -1);
    press('save');
    schedule();
    expect(screen.getByRole('alert').textContent).toBe('schedule_send_future');
    expect(onSchedule).not.toHaveBeenCalled();
    fireEvent.click(row);
    turn('date', 1);
    press('save');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the iPhone and the computer keep the browser\'s field', () => {
    for (const kind of [{ ios: true }, { narrow: false }]) {
      device(kind);
      const view = render(<ScheduleSendDialog isOpen onClose={vi.fn()} onSchedule={vi.fn()} supported />);
      if (kind.ios) expect(document.querySelector('input[data-kito-schedule-field]')).not.toBeNull();
      expect(screen.queryByTestId('kito-schedule-when')).toBeNull();
      view.unmount();
    }
  });
});
