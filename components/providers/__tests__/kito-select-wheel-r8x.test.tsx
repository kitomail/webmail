import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoSelectWheel, kitoSelectAsked } from '../kito-select-wheel';

// kitomail r8x (30.12.2026): on Android a select opens kitomail's wheel instead of the browser's menu.

let wheels = true;
vi.mock('@/hooks/use-kito-wheels', () => ({ useKitoWheels: () => wheels }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'de' }));

const heard = vi.fn();
function Field({ count = 4 }: { count?: number }) {
  const [value, setValue] = useState('1');
  return (
    <>
      <select data-testid="feld" aria-label="Erinnerung" value={value} onChange={(e) => { heard(e.target.value); setValue(e.target.value); }}>
        {Array.from({ length: count }, (_, i) => <option key={i} value={String(i)} data-short={i === 1 ? 'Kurz' : undefined}>{`Wahl ${i}`}</option>)}
      </select>
      <KitoSelectWheel />
    </>
  );
}
const select = () => screen.getByTestId('feld') as HTMLSelectElement;
const down = () => { let kept = true; act(() => { kept = fireEvent.mouseDown(select()); }); return kept; };
const rows = () => [...document.querySelectorAll('[data-kito-wheel-rows] > div')].map((r) => r.textContent);
const turn = (i: number) => fireEvent.change(document.querySelector('[data-kito-wheel] select')!, { target: { value: String(i) } });

beforeEach(() => { wheels = true; heard.mockClear(); });
afterEach(cleanup);

describe('a select on Android', () => {
  it('opens the wheel under its name, on the chosen row, and holds back the browser\'s menu', () => {
    render(<Field />);
    expect(down()).toBe(false);
    expect(screen.getByTestId('kito-choice-sheet')).toBeTruthy();
    expect(screen.getByText('Erinnerung')).toBeTruthy();
    expect(rows()).toEqual(['Wahl 0', 'Kurz', 'Wahl 2', 'Wahl 3']);
    expect(document.querySelector('[data-on]')!.textContent).toBe('Kurz');
    expect(document.activeElement === select() || document.querySelector('[data-testid="kito-choice-sheet"]')!.contains(document.activeElement)).toBe(true);
  });

  it('the check mark takes the choice, once; X leaves it', () => {
    render(<Field />);
    down();
    turn(3);
    expect(heard).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
    expect(heard).toHaveBeenCalledExactlyOnceWith('3');
    expect(select().value).toBe('3');
    down();
    turn(0);
    fireEvent.click(screen.getByLabelText('cancel', { exact: false }));
    expect(heard).toHaveBeenCalledTimes(1);
    expect(select().value).toBe('3');
  });

  it('the check mark without a turn changes nothing', () => {
    render(<Field />);
    down();
    fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
    expect(heard).not.toHaveBeenCalled();
  });

  it('leaves long lists, the wheel\'s own list and locked fields to the browser', () => {
    render(<Field count={61} />);
    expect(down()).toBe(true);
    expect(screen.queryByTestId('kito-choice-sheet')).toBeNull();
    const own = document.createElement('div');
    own.innerHTML = '<div data-kito-wheel=""><select><option>a</option></select></div><select id="zu" disabled><option>a</option></select>';
    expect(kitoSelectAsked(own.querySelector('select'))).toBeNull();
    expect(kitoSelectAsked(own.querySelector('#zu'))).toBeNull();
    expect(kitoSelectAsked(own)).toBeNull();
  });

  it('is not there on the iPhone and the desktop', () => {
    wheels = false;
    render(<Field />);
    expect(down()).toBe(true);
    expect(screen.queryByTestId('kito-choice-sheet')).toBeNull();
  });
});
