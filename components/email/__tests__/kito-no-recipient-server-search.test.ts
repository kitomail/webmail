import { describe, expect, it } from 'vitest';
import { KITOMAIL_FEATURES } from '@/lib/kitomail-features';

// kitomail (09.12.2026, variant C): no "Search the server" row under the recipient suggestions.
describe('recipient server search', () => {
  it('is switched off for kitomail', () => {
    expect(KITOMAIL_FEATURES.recipientServerSearch).toBe(false);
  });
});
