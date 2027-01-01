import { readStoredList, writeStoredJson } from '@/lib/stored-record';
import { create } from 'zustand';
import { onFullSignOut } from '@/lib/sign-out-cleanup';
import { generateUUID } from '@/lib/uuid';
import { parseHttpUrl } from '@/lib/http-url';
import { useAccountStore } from './account-store';

// The in-app notification list behind the bell: what plugins showed with
// api.notifications.show and the app's own error and warning toasts. Kept in
// this browser only (localStorage), the last MAX_ENTRIES of them, until
// everyone signs out.
//
// kitomail (r9g): a list for each login. Every entry names the login it came up under, `entries`
// is the list of the one on screen, and a login that signs out takes its own along. With one list
// for all of them, an entry of one account opened in the other one, where it is not found.

export const MAX_ENTRIES = 50;
const STORAGE_KEY = 'notification-center';

export interface CenterEntry {
  id: string;
  /** Unix ms. */
  time: number;
  level: 'error' | 'warning' | 'info';
  title: string;
  body: string;
  /** Set for plugin notifications: whose they are, and the tag the plugin passed. */
  pluginId?: string;
  pluginName?: string;
  tag?: string;
  /** A link the plugin added (checked by the host when it was shown). */
  action?: { label: string; url: string };
  path?: string;
  read: boolean;
  /** kitomail (r9g): the login (account id) it is of. Entries from before have none. */
  account?: string;
}

export type CenterEntryInput = Omit<CenterEntry, 'id' | 'time' | 'read'> & { time?: number };

interface NotificationCenterState {
  entries: CenterEntry[];
  add: (input: CenterEntryInput) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  dismiss: (id: string) => void;
  clear: () => void;
  /** Puts entries back that were taken out with {@link take} (lib/offline/beside-store.ts). */
  bring: (entries: CenterEntry[], account?: string) => void;
  /** kitomail (r9g): another login is on screen now (stores/auth-store). */
  showAccount: (account: string | null) => void;
  /** Takes a login's entries out of the list, and gives them. */
  take: (account: string) => CenterEntry[];
  /** Every login's entries go: a full sign-out, a device wipe. */
  clearAll: () => void;
}

function isEntry(value: unknown): value is CenterEntry {
  if (!value || typeof value !== 'object') return false;
  const e = value as Record<string, unknown>;
  return typeof e.id === 'string' && typeof e.time === 'number' && typeof e.title === 'string'
    && typeof e.body === 'string' && typeof e.read === 'boolean'
    && (e.level === 'error' || e.level === 'warning' || e.level === 'info')
    && (e.action === undefined || isLink(e.action))
    && (e.path === undefined || isInternalPath(e.path))
    && (e.account === undefined || typeof e.account === 'string');
}

function isInternalPath(value: unknown): value is string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return false;
  if (value.length > 2048 || value.includes('\\')) return false;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  try {
    const url = new URL(value, 'http://notification.local');
    return url.origin === 'http://notification.local' && url.pathname.startsWith('/');
  } catch {
    return false;
  }
}

// Storage is the user's own, but a link is only ever shown when it is http(s).
function isLink(value: unknown): value is { label: string; url: string } {
  if (!value || typeof value !== 'object') return false;
  const { label, url } = value as Record<string, unknown>;
  return typeof label === 'string' && typeof url === 'string' && parseHttpUrl(url) !== null;
}

const isShown = (account: string | null | undefined) => (account ?? null) === shownAccount;

/** The kept entries, each with its login. One from before names none: it is the only login's there is; with several, nobody can tell whose. */
function readKept(): CenterEntry[] {
  const { accounts } = useAccountStore.getState();
  return readStoredList(STORAGE_KEY, isEntry).map((e) => (e.account || accounts.length !== 1 ? e : { ...e, account: accounts[0].id }));
}

/** The login on screen. Storage is read again for each change: another tab may show another login, or have signed one out. */
let shownAccount: string | null = useAccountStore.getState().activeAccountId;

const load = () => readKept().filter((e) => isShown(e.account)).slice(0, MAX_ENTRIES);

/** Writes a login's entries, the one's on screen by default, and leaves the others'. Storage blocked or full: the list still works for this page load. */
function save(entries: CenterEntry[], account = shownAccount): void {
  const all = [...entries, ...readKept().filter((e) => e.account && e.account !== account)];
  writeStoredJson(STORAGE_KEY, all.length > 0 ? all : null);
}

/** The same error or warning once more (a click that fails each time) takes the place of the one before. */
const isAgain = (entry: CenterEntry) => (e: CenterEntry) => entry.level !== 'info' && e.level === entry.level
  && e.title === entry.title && e.body === entry.body && e.path === entry.path && e.pluginId === entry.pluginId;

export const useNotificationCenterStore = create<NotificationCenterState>((set, get) => ({
  entries: load(),

  add: (input) => {
    const entry: CenterEntry = {
      id: generateUUID(),
      time: input.time ?? Date.now(),
      level: input.level,
      title: input.title,
      body: input.body,
      ...(input.pluginId ? { pluginId: input.pluginId, pluginName: input.pluginName ?? input.pluginId } : {}),
      ...(input.tag ? { tag: input.tag } : {}),
      ...(input.action && isLink(input.action) ? { action: { label: input.action.label, url: input.action.url } } : {}),
      ...(isInternalPath(input.path) ? { path: input.path } : {}),
      read: false,
    };
    const account = input.account ?? shownAccount;
    if (account) entry.account = account;
    const again = isAgain(entry);
    const added = (list: CenterEntry[]) => [entry, ...list.filter((e) => !again(e))].slice(0, MAX_ENTRIES);
    if (!isShown(account)) {
      save(added(readKept().filter((e) => e.account === account)), account);
      return;
    }
    const entries = added(get().entries);
    set({ entries });
    save(entries);
  },

  markRead: (id) => {
    const entries = get().entries.map((e) => (e.id === id && !e.read ? { ...e, read: true } : e));
    set({ entries });
    save(entries);
  },

  markAllRead: () => {
    const entries = get().entries.map((e) => (e.read ? e : { ...e, read: true }));
    set({ entries });
    save(entries);
  },

  dismiss: (id) => {
    const entries = get().entries.filter((e) => e.id !== id);
    set({ entries });
    save(entries);
  },

  clear: () => {
    set({ entries: [] });
    save([]);
  },

  bring: (older, account) => {
    if (older.length === 0) return;
    const of = account ?? shownAccount;
    const back = older.filter(isEntry).map((e) => (of ? { ...e, account: of } : e));
    const before = isShown(of) ? get().entries : readKept().filter((e) => e.account === of);
    const entries = [...before, ...back].slice(0, MAX_ENTRIES);
    if (isShown(of)) set({ entries });
    save(entries, of);
  },

  showAccount: (account) => {
    shownAccount = account;
    set({ entries: load() });
  },

  take: (account) => {
    const kept = readKept().filter((e) => e.account === account);
    const taken = isShown(account) ? get().entries : kept;
    if (isShown(account)) set({ entries: [] });
    if (kept.length > 0) save([], account);
    return taken;
  },

  clearAll: () => {
    set({ entries: [] });
    writeStoredJson(STORAGE_KEY, null);
  },
}));

export const selectUnreadCount = (s: NotificationCenterState) => s.entries.reduce((n, e) => n + (e.read ? 0 : 1), 0);

/** Add an entry from outside React (toast store, plugin host API). */
export function recordNotification(input: CenterEntryInput): void {
  try {
    useNotificationCenterStore.getState().add(input);
  } catch {
    // Never let the list break the thing that is being reported.
  }
}

/** Reads the list back from storage as a fresh page load would: the app lock puts it back at unlock. */
export function reloadNotificationCenter(): void {
  useNotificationCenterStore.setState({ entries: load() });
}

// Once everyone has signed out, the next person in this tab finds an empty list.
onFullSignOut(() => useNotificationCenterStore.getState().clearAll());
