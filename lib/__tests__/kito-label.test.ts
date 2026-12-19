import { describe, expect, it } from 'vitest';
import { withoutTrailingNote } from '@/lib/kito-label';
import { isKitoTitleRepeat } from '@/components/kitomail/kito-page-title';

describe('withoutTrailingNote', () => {
  it('drops a trailing note in brackets', () => {
    expect(withoutTrailingNote('Aktion beim Wischen nach rechts (mobil)')).toBe('Aktion beim Wischen nach rechts');
    expect(withoutTrailingNote('Swipe left action (mobile)')).toBe('Swipe left action');
  });
  it('leaves other labels alone', () => {
    expect(withoutTrailingNote('Löschaktion')).toBe('Löschaktion');
    expect(withoutTrailingNote('(mobil)')).toBe('(mobil)');
  });
});

describe('isKitoTitleRepeat', () => {
  it('matches the page title regardless of case and spaces', () => {
    expect(isKitoTitleRepeat('Konto', 'Konto')).toBe(true);
    expect(isKitoTitleRepeat('Nachrichtenliste', ' nachrichtenliste ')).toBe(true);
  });
  it('does not match other labels or outside a settings page', () => {
    expect(isKitoTitleRepeat('Allgemein', 'Sprache, Region & Zeit')).toBe(false);
    expect(isKitoTitleRepeat(null, 'Konto')).toBe(false);
    expect(isKitoTitleRepeat('Konto', undefined)).toBe(false);
  });
});
