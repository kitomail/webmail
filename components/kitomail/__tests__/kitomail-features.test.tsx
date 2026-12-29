import { describe, expect, it } from 'vitest';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';
import { tabSearchEntries } from '@/lib/settings-search';

describe('kitomail features', () => {
  it('keeps sub-addressing and the server detail rows switched off', () => {
    expect(KITOMAIL_FEATURES).toEqual({
      subAddressing: false, serverDetails: false, adminProbe: false, autoBcc: false, apiKeys: false, encryptionAtRest: false,
      linkMobileApp: false, recipientServerSearch: false, fewSettings: true, signatureSources: false,
      sieveEditor: false, commandPalette: false, vacationForward: false, sharing: false, spamSiege: false,
      settingsInMailbox: false,
      remindersPerCalendar: false,
    });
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
