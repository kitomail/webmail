import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { FileNode } from '@/lib/jmap/types';
import {
  FAVORITES_BY_LOGIN_KEY, RECENT_BY_LOGIN_KEY, forgetFileLists, keepFavorites, keepRecentFiles, readFileLists,
} from '@/lib/files-login-lists';
import { useAccountStore } from '../account-store';
import { useAuthStore } from '../auth-store';
import { useFileStore } from '../file-store';
import { useSearchHistoryStore } from '../search-history-store';

// kitomail (r8v): two accounts in one browser. What one of them starred, opened, cut or
// searched for in Files and Mail is never the other's.

vi.mock('@/lib/debug', () => ({ debug: { log: () => {}, warn: () => {}, error: () => {} } }));

const ONE = 'one@mail.example.org';
const TWO = 'two@mail.example.org';
const signedIn = (...ids: string[]) => useAccountStore.setState({
  accounts: ids.map((id, cookieSlot) => ({ id, username: id.split('@')[0], serverUrl: 'https://mail.example.org', cookieSlot })) as never,
});

const node = (id: string, name: string, parentId: string | null = null, folder = false): FileNode => ({
  id, name, parentId, type: folder ? '' : 'text/plain', blobId: folder ? null : `b-${id}`, size: 1,
  created: '2026-01-01T00:00:00Z', modified: '2026-01-01T00:00:00Z',
} as FileNode);

/** A drive whose answers can be held back, as a slow line does. */
function drive(nodes: FileNode[]) {
  let hold: Promise<void> | null = null;
  const moved: string[] = [];
  const answer = async <T,>(value: () => T): Promise<T> => { await hold; return value(); };
  const client = {
    getCapabilities: () => ({}),
    getFilesAccountId: () => 'c',
    probeFileNodeSupport: () => answer(() => true),
    listAllFileNodes: () => answer(() => nodes.map((n) => ({ ...n }))),
    listAllFileNodesAcrossAccounts: () => answer(() => nodes.map((n) => ({ ...n }))),
    updateFileNode: (id: string, patch: Partial<FileNode>) => answer(() => {
      moved.push(id);
      Object.assign(nodes.find((n) => n.id === id) ?? {}, patch);
    }),
    destroyFileNodes: (ids: string[]) => answer(() => {
      nodes = nodes.filter((n) => !ids.includes(n.id));
      return { destroyed: ids, notDestroyed: {} };
    }),
  };
  return {
    client: client as unknown as IJMAPClient,
    moved,
    slow: () => { let go = () => {}; hold = new Promise((resolve) => { go = () => { hold = null; resolve(); }; }); return () => go(); },
  };
}

const files = () => useFileStore.getState();
const open = async (d: ReturnType<typeof drive>, login: string) => { files().clearClient(); files().initClient(d.client, login); await files().navigate(null); };
// The same ids on both sides, as two accounts of one server have them.
const driveOne = () => drive([node('a', 'Steuer', null, true), node('b', 'Vertrag.txt'), node('s', 'Kopie', null, true)]);
const driveTwo = () => drive([node('a', 'Urlaub', null, true), node('b', 'Packliste.txt')]);

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
  signedIn(ONE, TWO);
  useAccountStore.setState({ activeAccountId: ONE });
  useSearchHistoryStore.getState().clearRecentSearches();
  files().clearClient();
  useFileStore.setState({ clipboard: null, lastAction: null });
});

describe('starred folders and recent files', () => {
  it('belong to the account they were made in, and are back when it is', async () => {
    const [one, two] = [driveOne(), driveTwo()];
    await open(one, ONE);
    files().toggleFavorite('/Steuer');
    files().addRecentFile('Vertrag.txt', 'b');

    await open(two, TWO);
    expect(files().favorites).toEqual([]);
    expect(files().recentFiles).toEqual([]);
    files().toggleFavorite('/Urlaub');

    await open(one, ONE);
    expect(files().favorites).toEqual(['/Steuer']);
    expect(files().recentFiles.map((r) => r.name)).toEqual(['Vertrag.txt']);
    expect(readFileLists(TWO).favorites).toEqual(['/Urlaub']);
  });

  it('are changed where the action began, also when the account is switched before the server answers', async () => {
    const [one, two] = [driveOne(), driveTwo()];
    keepFavorites(TWO, ['/Steuer']);
    await open(one, ONE);
    files().toggleFavorite('/Steuer');
    const answer = one.slow();
    const deleted = files().deleteNode('a');
    await open(two, TWO);
    answer();
    expect(await deleted).toBe(true);
    expect(readFileLists(ONE).favorites).toEqual([]);
    expect(readFileLists(TWO).favorites).toEqual(['/Steuer']);
    expect(files().favorites).toEqual(['/Steuer']);
    expect(files().resources.map((r) => r.name)).toEqual(['Urlaub', 'Packliste.txt']);
  });

  it('of the old shared list go to the account that has them', async () => {
    localStorage.setItem('files-favorites', JSON.stringify(['/Urlaub', '/Steuer', '/Weg']));
    localStorage.setItem('files-recent-files', JSON.stringify([{ id: 'b', name: 'Packliste.txt', timestamp: 2 }, { id: 'b', name: 'Vertrag.txt', timestamp: 1 }]));
    await open(driveOne(), ONE);
    expect(files().favorites).toEqual(['/Steuer']);
    expect(files().recentFiles.map((r) => r.name)).toEqual(['Vertrag.txt']);
    await open(driveTwo(), TWO);
    expect(files().favorites).toEqual(['/Urlaub']);
    expect(files().recentFiles.map((r) => r.name)).toEqual(['Packliste.txt']);
  });

  it('of the old shared list stay with the only account', async () => {
    signedIn(ONE);
    localStorage.setItem('files-favorites', JSON.stringify(['/Steuer', '/Weg']));
    await open(driveOne(), ONE);
    expect(files().favorites).toEqual(['/Steuer', '/Weg']);
    expect(localStorage.getItem('files-favorites')).toBeNull();
  });

  it('survive a damaged entry', async () => {
    localStorage.setItem(FAVORITES_BY_LOGIN_KEY, '{oops');
    localStorage.setItem(RECENT_BY_LOGIN_KEY, JSON.stringify({ [ONE]: [null, 7, { id: 'b', name: 'Vertrag.txt', timestamp: 1 }] }));
    await open(driveOne(), ONE);
    expect(files().favorites).toEqual([]);
    expect(files().recentFiles.map((r) => r.id)).toEqual(['b']);
  });
});

describe('what goes by ids of a drive', () => {
  it('cut files and the last step do nothing in another account, and stay in the same one', async () => {
    const [one, two] = [driveOne(), driveTwo()];
    await open(one, ONE);
    await files().renameResource('Vertrag.txt', 'Vertrag 2.txt');
    files().cutResources(['Vertrag 2.txt']);
    expect(files().lastAction).not.toBeNull();
    await open(one, ONE);
    expect(files().clipboard?.ids).toEqual(['b']);
    expect(files().lastAction).not.toBeNull();

    await open(two, TWO);
    // They name the account they are from (Bulwark 1.25); no other one takes them.
    expect(files().clipboard?.login ?? ONE).toBe(ONE);
    await files().pasteResources();
    await files().undoLastAction();
    expect(two.moved).toEqual([]);
  });

  it('a late list, count or check of the account before is not shown', async () => {
    const [one, two] = [driveOne(), driveTwo()];
    await open(one, ONE);
    const answer = one.slow();
    const late = [files().navigate(null), files().loadSharedRoots(), files().checkSupport()];
    await open(two, TWO);
    useFileStore.setState({ supportsFiles: null });
    answer();
    await Promise.all(late);
    expect(files().resources.map((r) => r.name)).toEqual(['Urlaub', 'Packliste.txt']);
    expect(files().supportsFiles).toBeNull();
  });

  it('a late error of the account before is not shown', async () => {
    const [one, two] = [driveOne(), driveTwo()];
    await open(one, ONE);
    const answer = one.slow();
    (one.client as unknown as { listAllFileNodes: () => Promise<never> }).listAllFileNodes = async () => {
      await one.client.probeFileNodeSupport();
      throw new Error('gone');
    };
    const late = files().navigate(null);
    await open(two, TWO);
    answer();
    await late;
    expect(files().error).toBeNull();
    expect(files().hasListed).toBe(true);
  });

  it('a new connection of the same account keeps what is open', async () => {
    const one = driveOne();
    await open(one, ONE);
    files().toggleFavorite('/Steuer');
    files().initClient(driveOne().client, ONE);
    expect(files().favorites).toEqual(['/Steuer']);
    expect(files().resources).toHaveLength(3);
  });
});

describe('recent searches', () => {
  const searches = () => useSearchHistoryStore.getState().recentSearches;
  const show = (activeAccountId: string) => useAuthStore.setState({ activeAccountId });
  beforeEach(() => show(ONE));
  const add = (query: string) => useSearchHistoryStore.getState().addRecentSearch(query);

  it('follow the account on screen', () => {
    add('steuer');
    show(TWO);
    expect(searches()).toEqual([]);
    add('urlaub');
    show(ONE);
    expect(searches()).toEqual(['steuer']);
    useSearchHistoryStore.getState().removeRecentSearch('steuer');
    show(TWO);
    expect(searches()).toEqual(['urlaub']);
  });

  const reload = async (kept: unknown) => {
    localStorage.setItem('search-history-storage', JSON.stringify({ state: kept, version: 0 }));
    await useSearchHistoryStore.persist.rehydrate();
  };

  it('of the old shared list stay with the only account', async () => {
    signedIn(ONE);
    await reload({ recentSearches: ['steuer'] });
    expect(searches()).toEqual(['steuer']);
    show(TWO);
    expect(searches()).toEqual([]);
  });

  it('of the old shared list go with several: nobody can tell whose they were', async () => {
    await reload({ recentSearches: ['steuer'] });
    expect(searches()).toEqual([]);
    show(TWO);
    expect(searches()).toEqual([]);
  });

  it('come back after a reload, each to its account', async () => {
    await reload({ byAccount: { [ONE]: ['steuer'], [TWO]: ['urlaub'], broken: 7 } });
    expect(searches()).toEqual(['steuer']);
    expect(Object.keys(useSearchHistoryStore.getState().byAccount)).toEqual([ONE, TWO]);
  });
});

describe('signing out of one of two accounts', () => {
  beforeEach(() => {
    for (const id of [ONE, TWO]) {
      keepFavorites(id, ['/Docs']);
      keepRecentFiles(id, [{ id: 'b', name: 'x.txt', timestamp: 1 }]);
    }
    useSearchHistoryStore.setState({ byAccount: { [ONE]: ['steuer'], [TWO]: ['urlaub'] } });
    useAuthStore.setState({ activeAccountId: ONE, isAuthenticated: true });
    useSearchHistoryStore.getState().showAccount(ONE);
  });

  it('takes its lists and leaves the other account\'s', () => {
    useAuthStore.getState().removeAccount(TWO);
    expect(readFileLists(TWO)).toEqual({ favorites: [], recentFiles: [] });
    expect(readFileLists(ONE).favorites).toEqual(['/Docs']);
    expect(readFileLists(ONE).recentFiles).toHaveLength(1);
    expect(useSearchHistoryStore.getState().byAccount).toEqual({ [ONE]: ['steuer'] });
    expect(useSearchHistoryStore.getState().recentSearches).toEqual(['steuer']);
  });

  it('leaves nothing under the keys once the last list went', () => {
    forgetFileLists(ONE);
    forgetFileLists(TWO);
    expect(localStorage.getItem(FAVORITES_BY_LOGIN_KEY)).toBeNull();
    expect(localStorage.getItem(RECENT_BY_LOGIN_KEY)).toBeNull();
  });
});
