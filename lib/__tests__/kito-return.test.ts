import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { setKitoReturn, peekKitoReturn, clearKitoReturn } from '@/lib/kito-return';

describe('kitomail: way back from settings to the sheet', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.useRealTimers());

  it('keeps the way back until it is cleared', () => {
    setKitoReturn({ path: '/inbox/e1', emailId: 'e1', sub: 'rules' });
    expect(peekKitoReturn()).toMatchObject({ path: '/inbox/e1', emailId: 'e1', sub: 'rules' });
    clearKitoReturn();
    expect(peekKitoReturn()).toBeNull();
  });

  it('forgets an old way back', () => {
    vi.useFakeTimers();
    setKitoReturn({ path: '/inbox/e1', emailId: 'e1', sub: 'rules' });
    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(peekKitoReturn()).toBeNull();
  });
});
