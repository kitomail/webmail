import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { usePolicyStore } from '@/stores/policy-store';

// kitomail (10.12.2026, variant A): „Einstellungen sichern“ without anything in it is left out.

vi.mock('next-intl', () => {
  const t = (key: string) => key;
  return { useTranslations: () => t, useLocale: () => 'en' };
});
const config = vi.hoisted(() => ({ settingsSyncEnabled: false }));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => config }));
vi.mock('@/components/mail-transfer/mail-backup-settings', () => ({ MailBackupSettings: () => <div data-testid="mail-backup" /> }));

const { AboutDataSettings } = await import('../about-data-settings');

const initial = usePolicyStore.getState();
afterEach(() => { usePolicyStore.setState(initial, true); config.settingsSyncEnabled = false; });

describe('Backup & import', () => {
  it('leaves the settings section out when sync and settings export are off; mail files stay', () => {
    usePolicyStore.setState({ isFeatureEnabled: (f: string) => f !== 'settingsExportEnabled' } as never);
    render(<AboutDataSettings />);
    expect(screen.queryByText('sections.backup')).toBeNull();
    expect(screen.getByTestId('mail-backup')).toBeTruthy();
  });

  it('shows it when the settings export is on', () => {
    usePolicyStore.setState({ isFeatureEnabled: () => true } as never);
    render(<AboutDataSettings />);
    expect(screen.getByText('sections.backup')).toBeTruthy();
  });
});
