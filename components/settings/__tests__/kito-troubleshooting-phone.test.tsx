import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import React from 'react';

// kitomail (Style Guide „Fehlerbehebung“, Patch r2u, 10.12.2026).

vi.mock('next-intl', () => {
  const t = (key: string) => key;
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ settingsSyncEnabled: false }) }));
const clear = vi.hoisted(() => ({ clearCachedData: vi.fn() }));
vi.mock('@/lib/clear-cached-data', () => clear);
vi.mock('../debug-settings', () => ({ DebugSettings: () => null }));

const { TroubleshootingSettings } = await import('../about-data-settings');
const { useSettingsStore } = await import('@/stores/settings-store');

describe('Troubleshooting on the phone', () => {
  it('two actions in cards, no heading, no Advanced badge', () => {
    render(<TroubleshootingSettings />);
    const page = screen.getByTestId('kito-troubleshooting');
    expect(within(page).getByTestId('kito-refresh-cache')).toBeTruthy();
    expect(within(page).getByTestId('kito-reset-settings')).toBeTruthy();
    expect(document.querySelector('[data-settings-section]')).toBeNull();
  });

  it('Refresh asks in an action sheet, then clears the cached data', async () => {
    render(<TroubleshootingSettings />);
    fireEvent.click(screen.getByTestId('kito-refresh-cache'));
    fireEvent.click(within(screen.getByTestId('kito-refresh-sheet')).getByText('refresh_cache.button'));
    await waitFor(() => expect(clear.clearCachedData).toHaveBeenCalled());
  });

  it('Reset asks in an action sheet with the sync sentence, then resets', async () => {
    const reset = vi.fn();
    useSettingsStore.setState({ resetToDefaults: reset });
    render(<TroubleshootingSettings />);
    fireEvent.click(screen.getByTestId('kito-reset-settings'));
    const sheet = screen.getByTestId('kito-reset-sheet');
    expect(sheet.textContent).toContain('reset.sync_off');
    fireEvent.click(within(sheet).getByText('reset_settings.button'));
    await waitFor(() => expect(reset).toHaveBeenCalled());
  });
});
