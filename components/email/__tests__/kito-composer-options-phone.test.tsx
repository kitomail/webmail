import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KitoOptionChoiceRow, KitoOptionSwitchRow } from '@/components/email/composer-toolbar-menu';

// kitomail (Style Guide, Verfassen › Optionen, phone; variant B, 09.12.2026).

describe('Composer options on the phone', () => {
  it('an option is a switch row with its hint, the whole row toggles', () => {
    const onToggle = vi.fn();
    render(<KitoOptionSwitchRow checked={false} onToggle={onToggle} description="Ohne Formatierung senden" testId="opt">Nur Text</KitoOptionSwitchRow>);
    const row = screen.getByTestId('opt');
    expect(row.getAttribute('role')).toBe('switch');
    expect(row.getAttribute('aria-checked')).toBe('false');
    expect(row.hasAttribute('data-kito-row-two')).toBe(true);
    expect(row.querySelector('[data-kito-row-sub]')?.textContent).toBe('Ohne Formatierung senden');
    expect(row.querySelector('[data-kito-switch="off"]')).toBeTruthy();
    expect(row.querySelector('[role="menuitemcheckbox"]')).toBeNull();
    fireEvent.click(row);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('shows the switch on when the option is on', () => {
    render(<KitoOptionSwitchRow checked onToggle={() => {}} testId="opt">Nur Text</KitoOptionSwitchRow>);
    expect(screen.getByTestId('opt').querySelector('[data-kito-switch="on"]')).toBeTruthy();
  });

  it('a priority is a radio row with a tick only when chosen', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<KitoOptionChoiceRow checked={false} onSelect={onSelect} testId="p">Hoch</KitoOptionChoiceRow>);
    const row = screen.getByTestId('p');
    expect(row.getAttribute('role')).toBe('radio');
    expect(row.querySelector('[data-kito-row-icon] svg')).toBeNull();
    fireEvent.click(row);
    expect(onSelect).toHaveBeenCalled();
    rerender(<KitoOptionChoiceRow checked onSelect={onSelect} testId="p">Hoch</KitoOptionChoiceRow>);
    expect(screen.getByTestId('p').querySelector('[data-kito-row-icon] svg')).toBeTruthy();
  });
});
