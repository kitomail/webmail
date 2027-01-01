// @vitest-environment node
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

// kitomail: the 2FA texts must not name US authenticator apps (Google
// Authenticator, Authy). Checked in common.json and in the plain-language
// overrides, which win over common.json when plain language is on.
const dir = path.resolve(__dirname, '../../locales');

describe('kitomail 2FA texts', () => {
  for (const locale of ['en', 'de']) {
    for (const file of ['common.json', 'plain.json']) {
      it(`${locale}/${file} names no US authenticator app`, () => {
        const text = fs.readFileSync(path.join(dir, locale, file), 'utf-8');
        expect(text).not.toMatch(/Google Authenticator|Authy/);
      });
    }
  }

  it('plain setup_instructions match the approved texts', () => {
    const en = JSON.parse(fs.readFileSync(path.join(dir, 'en', 'plain.json'), 'utf-8'));
    const de = JSON.parse(fs.readFileSync(path.join(dir, 'de', 'plain.json'), 'utf-8'));
    expect(en.settings.security.totp.setup_instructions).toBe('Copy this link into your authenticator app.');
    expect(de.settings.security.totp.setup_instructions).toBe('Kopiere diesen Link in deine Authenticator-App.');
  });
});
