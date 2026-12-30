import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (r8o): on Android a date and a time are picked with kitomail's own wheels.

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'de' }));

const { KitoDateField, KitoDateInput } = await import('../kito-date-input');
const { KitoTimeField } = await import('../kito-time-field');
const { KITO_WHEEL_ROW } = await import('../kito-wheels');
const { useSettingsStore } = await import('@/stores/settings-store');

function device({ touch = true, narrow = true, ios = false } = {}) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('coarse') ? touch : query.includes('max-width: 767px') ? narrow : query.includes('reduced-motion'),
    media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
  vi.stubGlobal('CSS', { supports: (name: string) => ios && name === '-webkit-touch-callout' });
}

const wheel = (field: string) => document.querySelector<HTMLElement>(`[data-kito-wheel="${field}"]`)!;
const rows = (field: string) => wheel(field).querySelector<HTMLElement>('[data-kito-wheel-rows]')!;
const chosen = (field: string) => rows(field).querySelector('[data-on]')?.textContent;
/** A flick by `by` rows, until the wheel rests. */
function turn(field: string, by: number) {
  const list = rows(field);
  fireEvent.touchStart(list);
  list.scrollTop += by * KITO_WHEEL_ROW;
  fireEvent.scroll(list);
  act(() => { vi.advanceTimersByTime(40); });
  fireEvent.touchEnd(list);
  act(() => { vi.advanceTimersByTime(400); });
}
const take = () => fireEvent.click(document.querySelector('.kito-wheel-sheet [data-kito-sheet-save]')!);
const leave = () => fireEvent.click(document.querySelector('.kito-wheel-sheet [data-kito-sheet-cancel]')!);

function Time({ from = '11:00', told = () => {} }: { from?: string; told?: (value: string) => void }) {
  const [value, setValue] = useState(from);
  return <KitoTimeField value={value} label="Start" onChange={(v) => { told(v); setValue(v); }} />;
}
function Day({ from, told = () => {}, always = false }: { from: string; told?: (value: string) => void; always?: boolean }) {
  const [value, setValue] = useState(from);
  const onChange = (v: string) => { told(v); setValue(v); };
  return always ? <KitoDateField value={value} label="Day" onChange={onChange} /> : <KitoDateInput value={value} aria-label="Day" onChange={onChange} />;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date'] });
  vi.setSystemTime(new Date(2026, 11, 28, 16, 30));
  useSettingsStore.setState({ timeFormat: '24h' });
  Element.prototype.scrollTo = function scrollTo(this: Element, to?: unknown) { this.scrollTop = (to as ScrollToOptions).top ?? 0; fireEvent.scroll(this); } as typeof Element.prototype.scrollTo;
  device();
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a time (kitomail r8o)', () => {
  it('stands on the time, turns, and is taken with the check mark', () => {
    const told = vi.fn();
    render(<Time told={told} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start, 11:00' }));
    expect(screen.getByRole('dialog', { name: 'Start' })).toBeTruthy();
    expect([chosen('hour'), chosen('minute')]).toEqual(['11', '00']);
    turn('hour', 3);
    turn('minute', -2);
    expect([chosen('hour'), chosen('minute')]).toEqual(['14', '58']);
    expect(told).not.toHaveBeenCalled();
    take();
    expect(told).toHaveBeenCalledExactlyOnceWith('14:58');
    expect(screen.getByRole('button', { name: 'Start, 14:58' }).textContent).toBe('14:58');
  });

  it('X leaves it as it was, and the wheels start from it again', () => {
    const told = vi.fn();
    render(<Time told={told} />);
    fireEvent.click(screen.getByRole('button'));
    turn('hour', 5);
    leave();
    act(() => { vi.advanceTimersByTime(400); });
    expect(told).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Start, 11:00' }));
    expect(chosen('hour')).toBe('11');
  });

  it('goes round without an end: back in the middle once it rests', () => {
    render(<Time from="23:59" />);
    fireEvent.click(screen.getByRole('button'));
    const start = rows('hour').scrollTop;
    turn('hour', 1);
    expect(chosen('hour')).toBe('00');
    expect(rows('hour').scrollTop).toBe(start - 23 * KITO_WHEEL_ROW);
    for (let i = 0; i < 12; i++) turn('minute', 90);
    expect(chosen('minute')).toBe('59');
  });

  it('comes to rest on a row when it stopped between two', () => {
    render(<Time />);
    fireEvent.click(screen.getByRole('button'));
    turn('minute', 2.3);
    expect(chosen('minute')).toBe('02');
    expect(rows('minute').scrollTop % KITO_WHEEL_ROW).toBe(0);
  });

  it('a tap on a row above or below takes that one', () => {
    render(<Time />);
    fireEvent.click(screen.getByRole('button'));
    fireEvent.click(rows('hour').querySelector('[data-on]')!.nextElementSibling!);
    act(() => { vi.advanceTimersByTime(400); });
    expect(chosen('hour')).toBe('12');
  });

  it('has morning and afternoon with the 12-hour setting', () => {
    useSettingsStore.setState({ timeFormat: '12h' });
    const told = vi.fn();
    render(<Time from="12:05" told={told} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start, 12:05 PM' }));
    expect([chosen('hour'), chosen('minute'), chosen('half')]).toEqual(['12', '05', 'PM']);
    turn('half', -1);
    take();
    expect(told).toHaveBeenLastCalledWith('00:05');
  });

  it('gives a screen reader the browser\'s own list for each wheel', () => {
    const told = vi.fn();
    render(<Time told={told} />);
    fireEvent.click(screen.getByRole('button'));
    expect(rows('hour').getAttribute('aria-hidden')).toBe('true');
    fireEvent.change(within(wheel('hour')).getByRole('combobox', { name: 'Stunde' }), { target: { value: '20' } });
    expect(chosen('hour')).toBe('20');
    take();
    expect(told).toHaveBeenCalledWith('20:00');
  });
});

describe('a date (kitomail r8o)', () => {
  it('shows weekday, month and year, and follows the month', () => {
    const told = vi.fn();
    render(<Day from="2027-01-31" told={told} always />);
    fireEvent.click(screen.getByRole('button', { name: 'Day, 31.01.2027' }));
    expect([chosen('day'), chosen('month'), chosen('year')]).toEqual(['So31', 'Januar', '2027']);
    turn('month', 1);
    expect(chosen('day')).toBe('So28');
    // The day that was turned to is back where the month has it.
    turn('month', 1);
    expect(chosen('day')).toBe('Mi31');
    turn('month', 1);
    take();
    expect(told).toHaveBeenCalledExactlyOnceWith('2027-04-30');
  });

  it('starts on today without a date, and offers to take one out only when there is one', () => {
    const told = vi.fn();
    render(<Day from="" told={told} />);
    expect(screen.getByRole('button', { name: 'Day' }).textContent).toBe('anniversary_date');
    fireEvent.click(screen.getByRole('button', { name: 'Day' }));
    expect([chosen('day'), chosen('month'), chosen('year')]).toEqual(['Mo28', 'Dezember', '2026']);
    expect(screen.queryByTestId('kito-wheels-clear')).toBeNull();
    take();
    expect(told).toHaveBeenLastCalledWith('2026-12-28');
    act(() => { vi.advanceTimersByTime(400); });
    fireEvent.click(screen.getByRole('button', { name: 'Day, 28.12.2026' }));
    fireEvent.click(screen.getByTestId('kito-wheels-clear'));
    expect(told).toHaveBeenLastCalledWith('');
  });

  it('a date that is always set cannot be taken out', () => {
    render(<Day from="2027-01-12" always />);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.queryByTestId('kito-wheels-clear')).toBeNull();
  });
});

describe('who gets the wheels', () => {
  it('the iPhone keeps its own picker, for a time and a date', () => {
    device({ ios: true });
    const { container } = render(<><Time /><Day from="2027-01-12" /><Day from="2027-01-12" always /></>);
    expect([...container.querySelectorAll('input')].map((input) => input.type)).toEqual(['time', 'date', 'date']);
    expect(container.querySelector('[data-kito-wheel-open]')).toBeNull();
  });

  it('a wide window and one without a touch screen stay as they were', () => {
    device({ narrow: false });
    const wide = render(<Time />);
    expect(wide.container.querySelector('input')?.type).toBe('time');
    wide.unmount();
    device({ touch: false });
    const mouse = render(<><Time /><Day from="2027-01-12" always /></>);
    expect([...mouse.container.querySelectorAll('input')].map((input) => input.type)).toEqual(['text', 'date']);
  });
});
