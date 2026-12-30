import { describe, expect, it } from 'vitest';
import { KITOMAIL_BRAND_KEYS, withKitomailBrand } from '../kitomail-brand';
import { addPlainLanguage } from '../plain-language';
import de from '@/locales/de/common.json';
import en from '@/locales/en/common.json';
import fr from '@/locales/fr/common.json';

// kitomail (decided 09.12.2026): customers read "kitomail", not "Bulwark", in these texts.

const at = (m: Record<string, unknown>, key: string) =>
  key.split('.').reduce<unknown>((n, p) => (n && typeof n === 'object' ? (n as Record<string, unknown>)[p] : undefined), m);

describe('kitomail name in customer texts', () => {
  it('every listed key exists and names Bulwark in English and German before', () => {
    for (const key of KITOMAIL_BRAND_KEYS) {
      expect(String(at(en, key))).toContain('Bulwark');
      expect(String(at(de, key))).toContain('Bulwark');
    }
  });

  it('names kitomail after, in every language, and leaves the source untouched', async () => {
    for (const catalog of [en, de, fr] as Record<string, unknown>[]) {
      const branded = withKitomailBrand(catalog);
      for (const key of KITOMAIL_BRAND_KEYS) {
        const text = at(branded, key);
        if (typeof text !== 'string') continue;
        expect(text).not.toMatch(/\bBulwark\b/);
      }
    }
    expect(String(at(de, 'offlineStorage.safari_hint'))).toContain('Bulwark');
    expect(String(at(await addPlainLanguage('de', de), 'offlineStorage.safari_hint'))).toContain('kitomail');
  });

  it('keeps Bulwark where it is meant: About and the Bulwark Mail app', () => {
    const branded = withKitomailBrand(de);
    expect(String(at(branded, 'settings.advanced.about.title'))).toContain('Bulwark');
    expect(String(at(branded, 'login.mobile_handoff.title'))).toContain('Bulwark');
  });
});
