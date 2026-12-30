import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KitoMyCalendarsSheet } from '../kito-my-calendars-sheet';
import type { Calendar } from '@/lib/jmap/types';

// kitomail (11.12.2026): „My calendars“ from the calendar's ⋮.
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/stores/auth-store', () => ({ useAuthStore: (sel: (s: { client: object }) => unknown) => sel({ client: {} }) }));

const cals = [
  { id: 'c1', name: 'Kalender', color: '#9B59EE' },
  { id: 'c2', name: 'Arbeit', color: '#3b82f6' },
] as unknown as Calendar[];

describe('KitoMyCalendarsSheet', () => {
  it('lists the calendars with a check mark on the shown ones and toggles on a tap', () => {
    const onToggle = vi.fn();
    render(<KitoMyCalendarsSheet isOpen onClose={() => {}} calendars={cals} selectedCalendarIds={['c1']} onToggleVisibility={onToggle} />);
    const shown = screen.getByTestId('kito-my-calendar-c1');
    const hidden = screen.getByTestId('kito-my-calendar-c2');
    expect(shown.querySelector('[data-kito-row-check]')).not.toBeNull();
    expect(hidden.querySelector('[data-kito-row-check]')).toBeNull();
    expect(shown.querySelector('[data-kito-cal-swatch]')).not.toBeNull();
    fireEvent.click(hidden);
    expect(onToggle).toHaveBeenCalledWith('c2');
  });

  it('opens New calendar one level down, with the arrow back to the list', async () => {
    render(<KitoMyCalendarsSheet isOpen onClose={() => {}} calendars={cals} selectedCalendarIds={[]} onToggleVisibility={() => {}} />);
    fireEvent.click(screen.getByTestId('kito-my-calendars-new'));
    expect(await screen.findByTestId('kito-new-calendar')).toBeTruthy();
    expect(screen.getByTestId('kito-new-calendar-color')).toBeTruthy();
    fireEvent.click(document.querySelector('[data-kito-sheet-back]')!);
    expect(await screen.findByTestId('kito-my-calendars')).toBeTruthy();
  });
});
