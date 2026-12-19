import { render, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ScheduleSendDialog } from '../schedule-send-dialog';

// kitomail r1p: on a phone Schedule send is a sheet - ✕ on the left, the check mark
// on the right schedules for the field's time (Style Guide).
const realMatchMedia = window.matchMedia;
function phone(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('max-width: 767px'),
    media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe('ScheduleSendDialog as a phone sheet', () => {
  beforeEach(() => phone(true));
  afterEach(() => { window.matchMedia = realMatchMedia; });

  it('has ✕ and a check mark named like the action, and no footer buttons', () => {
    const onSchedule = vi.fn();
    const { baseElement } = render(<ScheduleSendDialog isOpen onClose={vi.fn()} onSchedule={onSchedule} supported />);
    expect(baseElement.querySelector('[data-kito-sheet-cancel]')).not.toBeNull();
    const save = baseElement.querySelector('[data-kito-sheet-save]') as HTMLButtonElement;
    expect(save).toHaveAttribute('aria-label', 'schedule_send');
    expect(baseElement.querySelector('[data-kito-sheet-foot]')).toBeNull();
    expect(baseElement.querySelectorAll('[data-kito-schedule-preset]').length).toBeGreaterThan(0);
    fireEvent.click(save);
    expect(onSchedule).toHaveBeenCalledTimes(1);
  });
});
