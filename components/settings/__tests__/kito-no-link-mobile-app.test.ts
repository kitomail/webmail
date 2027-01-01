import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';

// kitomail (decided 09.12.2026): no "Link mobile app" (Bulwark Mail app) anywhere.

describe('Link mobile app', () => {
  it('is switched off', () => {
    expect(KITOMAIL_FEATURES.linkMobileApp).toBe(false);
  });

  it('every place that shows it asks the switch, and search does not offer it', () => {
    const security = readFileSync('components/settings/account-security-settings.tsx', 'utf8');
    const shown = security.split('\n').filter((line) => line.includes('<LinkDeviceSection />'));
    expect(shown.length).toBeGreaterThan(0);
    const guards = security.match(/KITOMAIL_FEATURES\.linkMobileApp && \(/g) ?? [];
    expect(guards.length).toBe(shown.length);
    expect(readFileSync('lib/settings-search.ts', 'utf8')).not.toContain("'settings.security.link_device.title'");
  });
});
