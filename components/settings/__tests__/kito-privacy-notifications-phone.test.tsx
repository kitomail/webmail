import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Privacy & security and Notifications, phone; decided 08.12.2026):
// groups with cards and switches, no jump row; choices as sub-pages with a check mark;
// no delivery notifications, no sender pictures, no relay link, no relay choice, no Refresh.

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key, useLocale: () => 'en', useFormatter: () => ({ dateTime: String, relativeTime: String, number: String }) }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
const sound = vi.hoisted(() => ({ play: vi.fn() }));
vi.mock('@/lib/notification-sound', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/notification-sound')>()),
  playNotificationSound: sound.play,
}));
vi.mock('@/lib/web-push', () => ({
  WebPushUnsupportedError: class WebPushUnsupportedError extends Error {},
  isWebPushSupported: () => true,
  isWebPushEnabled: vi.fn(async () => false),
  enableWebPush: vi.fn(async () => ({ subscriptionId: 'sub-1' })),
  disableWebPush: vi.fn(async () => undefined),
  listPushDevices: vi.fn(async () => [{ id: 'd1', isThisDevice: true, relayStatus: 'active', deviceClientId: 'abcdefgh1234', expires: null }]),
  mailAccountsWithoutPush: vi.fn(() => []),
  revokePushDevice: vi.fn(async () => undefined),
  serverSupportsEmailPush: vi.fn(() => true),
}));

const { PrivacySettings } = await import('@/components/settings/privacy-settings');
const { NotificationSettings } = await import('@/components/settings/notification-settings');
const { useSettingsStore } = await import('@/stores/settings-store');
const { useAuthStore } = await import('@/stores/auth-store');
const { usePolicyStore } = await import('@/stores/policy-store');

beforeEach(() => {
  sound.play.mockClear();
  useSettingsStore.setState({ externalContentPolicy: 'ask', readReceiptResponse: 'ask', notificationSoundChoice: 'involved', emailNotificationsEnabled: true });
  useAuthStore.setState({ client: { getAccountId: () => 'acct-1' }, username: 'me@example.com' } as never);
  usePolicyStore.setState({
    ...usePolicyStore.getState(),
    policy: {},
    isSettingLocked: () => false,
    isSettingHidden: () => false,
    isFeatureEnabled: () => true,
  } as never);
});

describe('Privacy & security on the phone', () => {
  it('shows cards without jump row, delivery notifications, sender pictures or relay link', () => {
    render(<PrivacySettings />);
    expect(screen.getByTestId('kito-privacy')).toBeTruthy();
    expect(screen.queryByTestId('settings-section-nav')).toBeNull();
    expect(screen.getByTestId('app-lock-switch')).toBeTruthy();
    expect(screen.getByTestId('kito-privacy-images')).toBeTruthy();
    expect(screen.getByTestId('kito-privacy-trusted')).toBeTruthy();
    expect(screen.queryByText('request_dsn.label')).toBeNull();
    expect(screen.queryByText('sections.senders')).toBeNull();
    expect(screen.queryByText('label')).toBeNull();
  });

  it('App lock: the PIN sheet has an eye on each field that shows the PIN', () => {
    render(<PrivacySettings />);
    fireEvent.click(screen.getByTestId('app-lock-switch'));
    const pin = screen.getByTestId('app-lock-new-pin') as HTMLInputElement;
    expect(pin.type).toBe('password');
    fireEvent.click(screen.getByTestId('app-lock-new-pin-eye'));
    expect(pin.type).toBe('text');
    expect((screen.getByTestId('app-lock-repeat-pin') as HTMLInputElement).type).toBe('password');
  });

  it('opens Pictures from the internet as a sub-page and checks the chosen option', () => {
    render(<PrivacySettings />);
    fireEvent.click(screen.getByTestId('kito-privacy-images'));
    const page = screen.getByTestId('kito-privacy-images-page');
    fireEvent.click(within(page).getByText('external_content.block'));
    expect(useSettingsStore.getState().externalContentPolicy).toBe('block');
    expect(within(page).getByText('external_content.block').closest('button')?.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Notifications on the phone', () => {
  it('shows switches in cards, no relay choice and no Refresh', async () => {
    render(<NotificationSettings />);
    expect(screen.getByTestId('kito-notifications')).toBeTruthy();
    expect(screen.getByTestId('kito-notify-pause')).toBeTruthy();
    expect(screen.queryByText('push.relay_label')).toBeNull();
    expect(screen.queryByText('push.devices_refresh')).toBeNull();
    expect(await screen.findByTestId('kito-notify-devices')).toBeTruthy();
  });

  it('Tone: a sub-page; the speaker plays without choosing, a tap chooses', () => {
    render(<NotificationSettings />);
    fireEvent.click(screen.getByTestId('kito-notify-tone'));
    const page = screen.getByTestId('kito-notify-tone-page');
    const relax = within(page).getByText('sounds.relax').closest('[data-kito-choice]') as HTMLElement;
    fireEvent.click(relax.querySelector('[data-kito-choice-preview]') as HTMLElement);
    expect(sound.play).toHaveBeenCalledWith('relax');
    expect(useSettingsStore.getState().notificationSoundChoice).toBe('involved');
    fireEvent.click(within(page).getByText('sounds.relax'));
    expect(useSettingsStore.getState().notificationSoundChoice).toBe('relax');
  });

  it('Devices: a sub-page listing this device', async () => {
    render(<NotificationSettings />);
    fireEvent.click(await screen.findByTestId('kito-notify-devices'));
    expect(await screen.findByTestId('kito-push-device-d1')).toBeTruthy();
    expect(screen.getByText('push.device_this')).toBeTruthy();
  });
});
