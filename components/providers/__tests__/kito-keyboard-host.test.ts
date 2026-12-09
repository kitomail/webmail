import { describe, it, expect } from 'vitest';
import { computeKeyboard } from '@/components/providers/kito-keyboard-host';

describe('kitomail: keyboard over the page', () => {
  it('counts a keyboard that covers the page', () => {
    expect(computeKeyboard(793, { height: 428, offsetTop: 284 })).toEqual({ open: true, bottom: 712 });
  });
  it('ignores a small change such as the browser bar', () => {
    expect(computeKeyboard(793, { height: 740, offsetTop: 0 }).open).toBe(false);
  });
  it('is closed without a visual viewport', () => {
    expect(computeKeyboard(793, null)).toEqual({ open: false, bottom: 793 });
  });
});
