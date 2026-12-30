import { describe, it, expect } from 'vitest';
import { kitoAvatarPair } from '../avatar';
import { ACCOUNT_COLORS } from '@/lib/account-utils';

// kitomail (08.12.2026, r6h 19.12.2026): own accounts in the Style Guide lilac, all alike
// (variant A), everyone else grey (variant D).
describe('kitoAvatarPair', () => {
  it('draws everyone else in one grey with grey initials', () => {
    expect(kitoAvatarPair(undefined)).toEqual({ bg: '#E3E2E6', fg: '#5B5A60' });
  });

  it('gives every own account the Style Guide avatar', () => {
    for (const color of ACCOUNT_COLORS.slice(0, 5)) expect(kitoAvatarPair(color)).toEqual({ bg: '#E3DDF3', fg: '#534474' });
  });

  it('also for a colour outside the list', () => {
    expect(kitoAvatarPair('#123456')).toEqual({ bg: '#E3DDF3', fg: '#534474' });
  });
});
