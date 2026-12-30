import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, General, phone; decided 08.12.2026): one card with language,
// date format, time format, time zone and first day of week, each the phone's own menu;
// no date order, no default apps, no tour.

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
const phone = vi.hoisted(() => ({ on: true }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.on,
}));
const config = vi.hoisted(() => ({ settingsSyncEnabled: false }));
vi.mock('@/hooks/use-config', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-config')>()),
  useConfig: () => ({ appName: 'Webmail', ...config }),
}));
vi.mock('@/components/tour/tour-provider', () => ({ useTour: () => ({ startTour: vi.fn(), resetTourCompletion: vi.fn() }) }));

const { GeneralSettings } = await import('@/components/settings/general-settings');
const { useSettingsStore } = await import('@/stores/settings-store');

beforeEach(() => {
  phone.on = true;
  config.settingsSyncEnabled = false;
  useSettingsStore.setState({ firstDayOfWeek: 1, timeFormat: '24h', settingsSyncDisabled: false });
});

describe('General on the phone', () => {
  it('shows five rows and nothing else', () => {
    render(<GeneralSettings supportsCalendar />);
    for (const id of ['language', 'date-format', 'time-format', 'time-zone', 'first-day']) {
      expect(screen.getByTestId(`kito-general-${id}`)).toBeTruthy();
    }
    expect(screen.queryByText('date_locale.label')).toBeNull();
    expect(screen.queryByText('restart_title')).toBeNull();
    expect(screen.queryByTestId('settings-section-nav')).toBeNull();
  });

  it('a choice in the menu sets the value and the row shows it', () => {
    render(<GeneralSettings supportsCalendar />);
    fireEvent.change(screen.getByTestId('kito-general-first-day'), { target: { value: '0' } });
    expect(useSettingsStore.getState().firstDayOfWeek).toBe(0);
    const row = screen.getByTestId('kito-general-first-day').closest('[data-kito-select-row]') as HTMLElement;
    expect(row.querySelector('[data-kito-row-value]')?.textContent).toBe('sunday');
  });

  it('Time zone: a sub-page with a search that finds a city', async () => {
    render(<GeneralSettings supportsCalendar />);
    fireEvent.click(screen.getByTestId('kito-general-time-zone'));
    const search = await screen.findByTestId('kito-general-time-zone-page-search');
    fireEvent.change(search, { target: { value: 'berl' } });
    const page = screen.getByTestId('kito-general-time-zone-page');
    expect(page.textContent).toContain('Berlin');
    expect(page.textContent).not.toContain('New York');
    fireEvent.click(screen.getByText('Berlin'));
    expect(useSettingsStore.getState().timeZone).toBe('Europe/Berlin');
  });

  // kitomail (decided 28.12.2026): Backup & import isn't on the phone, where its switch was
  // the only way out of settings sync.
  it('settings sync: a switch with its explanation, while the operator has it on', () => {
    const view = render(<GeneralSettings supportsCalendar />);
    expect(screen.queryByTestId('kito-general-sync')).toBeNull();
    view.unmount();
    config.settingsSyncEnabled = true;
    render(<GeneralSettings supportsCalendar />);
    const sync = screen.getByTestId('kito-general-sync');
    expect(sync.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('description').hasAttribute('data-kito-hint')).toBe(true);
    // The settings search lands on the row by this name.
    expect(sync.closest('[data-kito-row]')?.getAttribute('data-search-label')).toBe('label');
    fireEvent.click(sync);
    expect(useSettingsStore.getState().settingsSyncDisabled).toBe(true);
    expect(sync.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(sync);
    expect(useSettingsStore.getState().settingsSyncDisabled).toBe(false);
  });

  it('on the computer the switch stays on Backup & import alone', () => {
    phone.on = false;
    config.settingsSyncEnabled = true;
    render(<GeneralSettings supportsCalendar />);
    expect(screen.queryByTestId('kito-general-sync')).toBeNull();
    expect(screen.queryByText('label')).toBeNull();
  });
});
