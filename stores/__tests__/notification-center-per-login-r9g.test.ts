import { beforeEach, describe, expect, it } from 'vitest';
import { forgetLoginLeftovers } from '@/lib/login-leftovers';
import { useAccountStore, type AccountEntry } from '../account-store';
import { useAuthStore } from '../auth-store';
import { MAX_ENTRIES, recordNotification, reloadNotificationCenter, selectUnreadCount, useNotificationCenterStore } from '../notification-center-store';

// kitomail (r9g): one list for every login mixed what belongs to different accounts, and an entry
// of one account opened in the other, where its event is not found. Each click then added one more
// error to the list.

const store = () => useNotificationCenterStore.getState();
const titles = () => store().entries.map((e) => e.title);
const kept = () => JSON.parse(localStorage.getItem('notification-center') ?? '[]') as { title: string; account?: string }[];
const accounts = (...ids: string[]) => useAccountStore.setState({
  accounts: ids.map((id) => ({ id, username: id, serverUrl: 'https://mail.example.org' }) as AccountEntry), activeAccountId: ids[0] ?? null,
});
const show = (id: string | null) => useAuthStore.setState({ activeAccountId: id });

beforeEach(() => {
  localStorage.clear();
  accounts('a', 'b');
  show(null);
  store().clearAll();
  show('a');
});

describe('the bell with several logins', () => {
  it('lists what came up under the login on screen, and counts only that', () => {
    recordNotification({ level: 'info', title: 'for a', body: '' });
    show('b');
    expect(titles()).toEqual([]);
    expect(selectUnreadCount(store())).toBe(0);
    recordNotification({ level: 'info', title: 'for b', body: '' });
    expect(titles()).toEqual(['for b']);
    show('a');
    expect(titles()).toEqual(['for a']);
    expect(selectUnreadCount(store())).toBe(1);
  });

  it('puts one that names its login into that login\'s list', () => {
    recordNotification({ level: 'info', title: 'invitation', body: '', path: '/calendar/month?login=b', account: 'b' });
    expect(titles()).toEqual([]);
    show('b');
    expect(titles()).toEqual(['invitation']);
  });

  it('marks, dismisses and clears only the list on screen', () => {
    recordNotification({ level: 'info', title: 'for b', body: '', account: 'b' });
    recordNotification({ level: 'info', title: 'for a', body: '' });
    store().markAllRead();
    store().clear();
    expect(titles()).toEqual([]);
    reloadNotificationCenter();
    expect(titles()).toEqual([]);
    show('b');
    expect(titles()).toEqual(['for b']);
    expect(selectUnreadCount(store())).toBe(1);
    store().dismiss(store().entries[0].id);
    expect(kept()).toEqual([]);
  });

  it('keeps the last of each login, so a busy one pushes nothing out of the other\'s', () => {
    recordNotification({ level: 'info', title: 'for b', body: '', account: 'b' });
    for (let i = 0; i < MAX_ENTRIES + 3; i++) recordNotification({ level: 'info', title: `a${i}`, body: '' });
    expect(titles()).toHaveLength(MAX_ENTRIES);
    show('b');
    expect(titles()).toEqual(['for b']);
  });

  it('takes a login\'s entries along when it signs out, and leaves the others\'', () => {
    recordNotification({ level: 'info', title: 'for a', body: '' });
    recordNotification({ level: 'info', title: 'for b', body: '', account: 'b' });
    forgetLoginLeftovers('a');
    expect(titles()).toEqual([]);
    expect(kept().map((e) => e.title)).toEqual(['for b']);
  });

  it('doesn\'t bring back what another tab took out with a sign-out', () => {
    recordNotification({ level: 'info', title: 'for b', body: '', account: 'b' });
    localStorage.setItem('notification-center', JSON.stringify(kept().filter((e) => e.account !== 'b')));
    recordNotification({ level: 'info', title: 'for a', body: '' });
    expect(kept().map((e) => e.title)).toEqual(['for a']);
  });
});

describe('entries from before r9g, which name no login', () => {
  const old = [{ id: 'x', time: 1, level: 'info', title: 'old', body: '', read: false }];

  it('are the only login\'s there is', () => {
    accounts('a');
    localStorage.setItem('notification-center', JSON.stringify(old));
    reloadNotificationCenter();
    expect(titles()).toEqual(['old']);
    store().markAllRead();
    expect(kept()).toMatchObject([{ title: 'old', account: 'a', read: true }]);
  });

  it('are nobody\'s with several logins, and go with the next change', () => {
    localStorage.setItem('notification-center', JSON.stringify(old));
    reloadNotificationCenter();
    expect(titles()).toEqual([]);
    recordNotification({ level: 'info', title: 'new', body: '' });
    expect(kept().map((e) => e.title)).toEqual(['new']);
  });
});

describe('the same error again', () => {
  const error = { level: 'error', title: 'This event was not found', body: '' } as const;

  it('takes the place of the one before, unread and on top', () => {
    recordNotification(error);
    store().markAllRead();
    recordNotification({ level: 'info', title: 'other', body: '' });
    recordNotification(error);
    expect(titles()).toEqual(['This event was not found', 'other']);
    expect(store().entries[0].read).toBe(false);
  });

  it('stays apart from another one and from a notice that only reads the same', () => {
    recordNotification(error);
    recordNotification({ ...error, body: 'else' });
    recordNotification({ level: 'info', title: 'twice', body: '' });
    recordNotification({ level: 'info', title: 'twice', body: '' });
    expect(titles()).toHaveLength(4);
  });
});
