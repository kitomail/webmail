import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoTimeField } from '../kito-time-field';
import { useSettingsStore } from '@/stores/settings-store';

// kitomail (r8e): a time in the phone's forms opens the phone's own picker.

function screenWith(touch: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: touch && query.includes('coarse'), media: query, addEventListener: () => {}, removeEventListener: () => {},
  }));
}
function Form({ from = '11:00', told }: { from?: string; told?: (value: string) => void }) {
  const [value, setValue] = useState(from);
  return <KitoTimeField value={value} onChange={(v) => { told?.(v); setValue(v); }} label="Start" />;
}
const field = () => screen.getByLabelText<HTMLInputElement>('Start');

beforeEach(() => useSettingsStore.setState({ timeFormat: '24h' }));
afterEach(() => vi.unstubAllGlobals());

describe('the time in the phone\'s forms (kitomail r8e)', () => {
  it('is the phone\'s picker over the time in words', () => {
    screenWith(true);
    const told = vi.fn();
    const { container } = render(<Form told={told} />);
    expect(field().type).toBe('time');
    expect(container.textContent).toBe('11:00');
    fireEvent.change(field(), { target: { value: '14:35' } });
    expect(told).toHaveBeenCalledWith('14:35');
    expect(container.textContent).toBe('14:35');
  });

  it('shows the time as the app is set, not as the phone is', () => {
    screenWith(true);
    useSettingsStore.setState({ timeFormat: '12h' });
    const { container } = render(<Form from="14:30" />);
    expect(container.textContent).toMatch(/^2:30\s?PM$/i);
    expect(field().value).toBe('14:30');
  });

  it('keeps the last time when the picker is reset', () => {
    screenWith(true);
    const told = vi.fn();
    const { container } = render(<Form told={told} />);
    fireEvent.change(field(), { target: { value: '' } });
    expect(told).not.toHaveBeenCalled();
    expect(field().value).toBe('11:00');
    expect(container.textContent).toBe('11:00');
  });

  it('stays a field to type in where there is no touch screen', () => {
    screenWith(false);
    render(<Form />);
    expect(field().type).toBe('text');
  });
});
