import { afterEach, describe, expect, it, vi } from 'vitest';

// kitomail (phone, decided 09.12.2026): plain notices 2 s, errors 3 s, neither lengthened.

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  isKitoPhone: () => phone.on,
}));

const { effectiveToastDuration } = await import('@/lib/toast-duration');
const { useSettingsStore } = await import('@/stores/settings-store');

afterEach(() => {
  phone.on = true;
  useSettingsStore.setState({ toastDuration: 5 } as never);
});

describe('toast durations on the phone', () => {
  it('a plain notice stays 2 s, whatever it asked for', () => {
    expect(effectiveToastDuration({ type: 'success' })).toBe(2000);
    expect(effectiveToastDuration({ type: 'info', duration: 8000 })).toBe(2000);
    expect(effectiveToastDuration({ type: 'warning' })).toBe(2000);
  });

  it('an error stays 3 s and the setting does not lengthen it', () => {
    useSettingsStore.setState({ toastDuration: 60 } as never);
    expect(effectiveToastDuration({ type: 'error' })).toBe(3000);
    useSettingsStore.setState({ toastDuration: 0 } as never);
    expect(effectiveToastDuration({ type: 'error' })).toBe(3000);
  });

  it('toasts that stay until closed, progress and actions keep their own rules', () => {
    expect(effectiveToastDuration({ type: 'warning', duration: 0 })).toBe(0);
    expect(effectiveToastDuration({ type: 'info', progress: 10 })).not.toBe(2000);
    useSettingsStore.setState({ toastDuration: 20 } as never);
    expect(effectiveToastDuration({ type: 'success', action: { label: 'Undo', onClick: () => {} } })).toBe(20000);
  });

  it('nothing changes off the phone', () => {
    phone.on = false;
    expect(effectiveToastDuration({ type: 'success' })).toBe(5000);
    expect(effectiveToastDuration({ type: 'error' })).toBe(10000);
  });
});
