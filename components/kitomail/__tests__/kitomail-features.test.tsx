import { describe, expect, it } from 'vitest';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { tabSearchEntries } from '@/lib/settings-search';
import { DEFAULT_SETTINGS } from '@/stores/settings-state';
import { migrateSettings } from '@/stores/settings-migrations';

describe('kitomail features', () => {
  it('keeps sub-addressing and the server detail rows switched off', () => {
    expect(KITOMAIL_FEATURES).toEqual({
      subAddressing: false, serverDetails: false, adminProbe: false, autoBcc: false, apiKeys: false, encryptionAtRest: false,
      linkMobileApp: false, recipientServerSearch: false, fewSettings: true, signatureSources: false,
      sieveEditor: false, commandPalette: false, vacationForward: false, sharing: false, spamSiege: false,
      settingsInMailbox: false,
      remindersPerCalendar: false,
      eventColor: false,
      scheduling: false,
      // Bulwark's new defaults of 1.23 and 1.24, as they were here before.
      bulkDeleteAsks: true,
      unifiedAcrossAccounts: false,
      topBarAccount: false,
      readerLinkStatus: false,
      ownPicture: false,
      // 02.01.2027 (r9k): the desktop.
      topBarShortcuts: false,
      settingsInAppMenu: false,
      shortReaderMenu: true,
      lightEvents: true,
    });
  });

  it('keeps the defaults of before 1.23, also for who has them stored, and maps without Google', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ confirmBulkDelete: true, unifiedCrossAccount: false, mapsProvider: 'openstreetmap' });
    const stored = migrateSettings({ confirmBulkDelete: true, unifiedCrossAccount: false }, 17) as unknown as Record<string, unknown>;
    expect(stored).toMatchObject({ confirmBulkDelete: true, unifiedCrossAccount: false });
  });

  it('leaves the hidden rows out of the settings search', () => {
    const labels = tabSearchEntries.account.map((e) => e.label);
    expect(labels).not.toContain('settings.account.auth_method_label');
    expect(labels).not.toContain('settings.account.server.label');
    expect(labels).not.toContain('settings.identities.sub_addressing.label');
    expect(labels).not.toContain('settings.email_behavior.sub_address_delimiter.label');
    const security = tabSearchEntries.security.map((e) => e.label);
    expect(security).not.toContain('settings.security.api_keys.title');
    expect(security).not.toContain('settings.security.sections.encryption');
    expect(security).not.toContain('settings.security.encryption.section_title');
  });
});
