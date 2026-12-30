import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Calendar, CalendarEvent } from '@/lib/jmap/types';

// kitomail r8t (29.12.2026): an event's place opens no maps service while third-party traffic
// is off; the accessibility panel on a phone has the rows of the settings; the filters page
// names no hidden setting, for there is none.

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('next-intl', () => ({
  useTranslations: (ns?: string) => (key: string, values?: Record<string, unknown>) => `${ns ? `${ns}.` : ''}${key}${values ? `:${JSON.stringify(values)}` : ''}`,
  useLocale: () => 'en',
  useFormatter: () => ({ dateTime: (d: Date | string) => String(d), relativeTime: (d: Date | string) => String(d), number: (n: number) => String(n) }),
}));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.on,
}));
vi.mock('@/i18n/navigation', () => ({ usePathname: () => '/login', useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/stores/toast-store', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

const { EventModal } = await import('@/components/calendar/event-modal');
const { QuickPanel } = await import('@/components/accessibility/accessibility-quick-panel-body');
const { FilterSettings } = await import('@/components/settings/filter-settings');
const { AdvancedSettingsProvider } = await import('@/components/settings/settings-section');
const { setNoThirdPartyTraffic } = await import('@/lib/third-party-mode');
const { forgetSignedOutChoices, signedOutChoices } = await import('@/lib/signed-out-choices');
const { useSettingsStore } = await import('@/stores/settings-store');
const { useFilterStore } = await import('@/stores/filter-store');
const { useAuthStore } = await import('@/stores/auth-store');
const { useEmailStore } = await import('@/stores/email-store');

beforeEach(() => { phone.on = true; });
afterEach(() => { act(() => { setNoThirdPartyTraffic(false); }); });

describe('the place of an event', () => {
  const calendars = [{ id: 'cal-1', name: 'Work', isDefault: true, myRights: { mayWriteAll: true, mayWriteOwn: true } }] as unknown as Calendar[];
  const show = (place: string) => {
    const event = {
      id: 'evt-1', '@type': 'Event', uid: 'uid-1', calendarIds: { 'cal-1': true }, title: 'Visit', description: '', start: '2026-11-20T10:00:00', duration: 'PT1H',
      timeZone: 'Europe/Berlin', showWithoutTime: false, participants: null, recurrenceRules: null, virtualLocations: null, alerts: null, locations: { l1: { '@type': 'Location', name: place } },
    } as unknown as CalendarEvent;
    render(<EventModal event={event} calendars={calendars} onSave={vi.fn()} onClose={vi.fn()} />);
  };
  const links = () => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');

  it('is text with a copy button while third-party traffic is off', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    setNoThirdPartyTraffic(true);
    show('Hauptstrasse 1, Berlin');
    expect(screen.getByText('Hauptstrasse 1, Berlin').closest('a')).toBeNull();
    expect(links().some((href) => /maps/.test(href))).toBe(false);
    const copy = screen.getByRole('button', { name: 'calendar.detail.copy_location' });
    fireEvent.click(copy);
    expect(writeText).toHaveBeenCalledWith('Hauptstrasse 1, Berlin');
    vi.unstubAllGlobals();
  });

  it('is text while the config is still unknown', () => {
    setNoThirdPartyTraffic('unknown');
    show('Hauptstrasse 1, Berlin');
    expect(links().some((href) => /maps/.test(href))).toBe(false);
  });

  it('stays a link when the place is a web address', () => {
    setNoThirdPartyTraffic(true);
    show('https://raum.example.org/3');
    expect(links()).toContain('https://raum.example.org/3');
  });

  it('opens OpenStreetMap, not Google, with third-party traffic allowed', () => {
    setNoThirdPartyTraffic(false);
    show('Hauptstrasse 1, Berlin');
    expect(links().some((href) => href.startsWith('https://www.openstreetmap.org/'))).toBe(true);
    expect(links().some((href) => /google/.test(href))).toBe(false);
  });
});

describe('the accessibility panel on a phone', () => {
  beforeEach(() => { forgetSignedOutChoices(); useSettingsStore.getState().resetToDefaults(); });

  it('has the rows of the settings page, without the keyboard hint', () => {
    render(<QuickPanel isOpen onClose={vi.fn()} signedIn={false} />);
    const panel = screen.getByTestId('kito-accessibility-panel');
    for (const id of ['font-size', 'font', 'contrast', 'underline', 'motion']) expect(within(panel).getByTestId(`kito-panel-${id}`)).toBeTruthy();
    expect(screen.queryByText('accessibility_panel.description')).toBeNull();
    expect(screen.queryByText('settings.accessibility.focus_ring.label')).toBeNull();
  });

  it('changes a setting and keeps it for after signing in', () => {
    render(<QuickPanel isOpen onClose={vi.fn()} signedIn={false} />);
    const select = screen.getByTestId('kito-panel-font-size').closest('[data-kito-select-row]')!.querySelector('select')!;
    fireEvent.change(select, { target: { value: 'x-large' } });
    expect(useSettingsStore.getState().fontSize).toBe('x-large');
    expect(signedOutChoices()).toContain('fontSize');
  });

  it('keeps the wide panel on a desktop', () => {
    phone.on = false;
    render(<QuickPanel isOpen onClose={vi.fn()} signedIn={false} />);
    expect(screen.queryByTestId('kito-accessibility-panel')).toBeNull();
    expect(screen.getByText('settings.accessibility.focus_ring.label')).toBeTruthy();
  });
});

describe('the filters page', () => {
  it.each([true, false])('names no hidden setting (phone: %s)', async (on) => {
    phone.on = on;
    useSettingsStore.getState().updateSetting('showAdvancedSettings', false);
    useAuthStore.setState({ client: { updateSieveScript: vi.fn(async () => {}), getSieveAccountId: () => 'primary' } as never });
    useEmailStore.setState({ fetchMailboxes: vi.fn(async () => {}) as never });
    useFilterStore.setState({ rules: [], serverRules: '', isSupported: true, isLoading: false, isOpaque: false, activeScriptId: 'script-1', selectedAccountId: 'primary', selectAccount: vi.fn(async () => {}) });
    render(<AdvancedSettingsProvider><FilterSettings /></AdvancedSettingsProvider>);
    await waitFor(() => expect(document.body.textContent).toContain('add_rule'));
    expect(screen.queryByTestId('settings-hidden-advanced')).toBeNull();
  });
});
