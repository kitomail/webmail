import { describe, it, expect } from 'vitest';
import { kitoDrawerName } from '../kito-drawer-name';

describe('kitoDrawerName (kitomail)', () => {
  it('shows the display name', () => {
    expect(kitoDrawerName({ displayName: 'Anna Beispiel', email: 'anna@example.org', username: 'anna@example.org' })).toBe('Anna Beispiel');
  });

  it('never shows an address: a display name that is an address falls back to the part before the @', () => {
    expect(kitoDrawerName({ displayName: 'anna@kitomail.com', email: 'anna@kitomail.com', username: 'anna@kitomail.com' })).toBe('anna');
  });

  it('uses the part before the @ when there is no display name', () => {
    expect(kitoDrawerName({ displayName: '  ', email: 'anna@kitomail.com', username: 'anna' })).toBe('anna');
    expect(kitoDrawerName({ displayName: '', email: '', username: 'linus@example.com' })).toBe('linus');
  });

  it('keeps a short login name as it is', () => {
    expect(kitoDrawerName({ displayName: '', email: '', username: 'anna' })).toBe('anna');
  });

  it('is empty without an account', () => {
    expect(kitoDrawerName(undefined)).toBe('');
    expect(kitoDrawerName(null)).toBe('');
  });
});
