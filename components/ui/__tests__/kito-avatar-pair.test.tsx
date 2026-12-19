import { describe, it, expect } from 'vitest';
import { kitoAvatarPair } from '../avatar';
import { ACCOUNT_COLORS } from '@/lib/account-utils';

// kitomail (08.12.2026): own accounts lilac (variant E), everyone else grey (variant D).
describe('kitoAvatarPair', () => {
  it('draws everyone else in one grey with grey initials', () => {
    expect(kitoAvatarPair(undefined)).toEqual({ bg: '#E3E2E6', fg: '#5B5A60' });
  });

  it('gives the first account the Style Guide avatar and each account a lilac of its own', () => {
    expect(kitoAvatarPair(ACCOUNT_COLORS[0])).toEqual({ bg: '#E3DDF3', fg: '#534474' });
    const five = ACCOUNT_COLORS.slice(0, 5).map((c) => kitoAvatarPair(c).bg);
    expect(new Set(five).size).toBe(5);
    expect(kitoAvatarPair(ACCOUNT_COLORS[1].toUpperCase())).toEqual(kitoAvatarPair(ACCOUNT_COLORS[1]));
  });

  it('still picks a lilac for a colour outside the list', () => {
    expect(['#E3DDF3', '#D3C9EC', '#EADCF0', '#DCDCF3', '#C9BDE6']).toContain(kitoAvatarPair('#123456').bg);
  });
});
