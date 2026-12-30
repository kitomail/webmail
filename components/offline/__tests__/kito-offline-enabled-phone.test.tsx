import 'fake-indexeddb/auto';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Offline enabled, phone; decided 09.12.2026).

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'de',
  useFormatter: () => ({
    dateTime: (d: Date | string) => String(d),
    relativeTime: (d: Date | string) => String(d),
    number: (n: number) => String(n).replace('.', ','),
  }),
}));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
const offline = vi.hoisted(() => ({
  clearAccount: vi.fn(async () => {}),
  chooseScope: vi.fn(),
  unsentCount: vi.fn(async () => ({ messages: 0, changes: 0 })),
}));
vi.mock('@/lib/offline/offline-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/offline/offline-mode')>()),
  clearAccount: offline.clearAccount,
  chooseScope: offline.chooseScope,
  unsentCount: offline.unsentCount,
  readPersistence: vi.fn(async () => 'granted'),
  refreshUsage: vi.fn(async () => {}),
}));

const { OfflineSettings } = await import('../offline-settings');
const { useOfflineStore } = await import('@/lib/offline/state');
const { useAuthStore } = await import('@/stores/auth-store');
const { setStoreBackend } = await import('@/lib/store/client/api');

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  setStoreBackend({ supported: () => true, area: vi.fn(async () => null), setScope: vi.fn(async () => {}) } as never);
  useAuthStore.setState({ activeAccountId: 'acc', getAllConnectedClients: (() => new Map()) as never });
  useOfflineStore.setState({
    enabled: ['acc'], outbox: [], pendingChanges: 0, conflicts: [], areaConflicts: [], syncing: [], lastSyncedAt: {}, choices: { acc: { on: true } }, health: {},
    storageFull: {}, progress: {}, persist: 'granted', browserOffline: false, downServers: [], startedOffline: false,
    usage: { acc: { bytes: 737280, parts: [{ part: 'mail', bytes: 734208, items: 12 }, { part: 'attachments', bytes: 2970, items: 2 }] } },
  });
});

afterEach(() => { setStoreBackend(null); });

describe('Offline switched on, on the phone', () => {
  it('shows what is kept in a card, with the decimal mark of the language', () => {
    render(<OfflineSettings />);
    const usage = screen.getByTestId('offline-usage');
    expect(usage.textContent).toContain('usage_mail');
    expect(usage.textContent).toContain('2,9 KB');
    expect(usage.textContent).not.toContain('2.9 KB');
  });

  it('offers the three choices as menus and hands them on', () => {
    render(<OfflineSettings />);
    const window = screen.getByTestId('offline-window') as HTMLSelectElement;
    expect([...window.options].map((o) => o.value)).toEqual(['30', '90', '365', 'all']);
    fireEvent.change(window, { target: { value: '365' } });
    expect(offline.chooseScope).toHaveBeenCalledWith('acc', { days: 365 });
    expect(screen.getByTestId('offline-attachment-cap')).toBeTruthy();
    expect(screen.getByTestId('offline-total-cap')).toBeTruthy();
  });

  it('has no Export on the phone, and Clear… in the action colour', () => {
    render(<OfflineSettings />);
    expect(screen.queryByTestId('local-export-open')).toBeNull();
    const clear = screen.getByTestId('offline-clear');
    expect(clear.getAttribute('data-kito-tone')).toBe('action');
  });
});
