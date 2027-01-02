import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// kitomail (r9k): events are drawn light on a desktop; the phone goes by the setting.

const width = vi.hoisted(() => ({ phone: false }));
vi.mock('@/hooks/use-kito-phone', () => ({ useKitoPhone: () => width.phone, isKitoPhone: () => width.phone }));

const { useLightEvents } = await import('@/hooks/use-light-events');
const { useSettingsStore } = await import('@/stores/settings-store');

afterEach(() => {
  width.phone = false;
  useSettingsStore.setState({ calendarTintedEvents: false });
});

describe('kitomail: light events', () => {
  it('are on at a desktop, whatever the setting says', () => {
    expect(renderHook(() => useLightEvents()).result.current).toBe(true);
  });

  it('are off on the phone', () => {
    width.phone = true;
    expect(renderHook(() => useLightEvents()).result.current).toBe(false);
  });

  it('are on on the phone when chosen', () => {
    width.phone = true;
    useSettingsStore.setState({ calendarTintedEvents: true });
    expect(renderHook(() => useLightEvents()).result.current).toBe(true);
  });
});
