import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KITO_PAGE_MARKS, KitoPageMarks, kitoMarkAttribute, syncKitoPageMarks } from '../kito-page-marks';

// kitomail (r7r, 24.12.2026): kitomail.css asks marks on <html> instead of `body:has(...)`, which
// made Chrome restyle the whole page for every row a scrolling list added.

const root = document.documentElement;
const has = (name: Parameters<typeof kitoMarkAttribute>[0]) => root.getAttribute(kitoMarkAttribute(name));
const flush = () => act(async () => { await Promise.resolve(); });
const add = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  const el = box.firstElementChild as HTMLElement;
  document.body.appendChild(el);
  return el;
};

const EXAMPLES: Record<keyof typeof KITO_PAGE_MARKS, string> = {
  nav: '<nav data-mobile-navigation=""></nav>',
  'nav-pinned': '<nav data-mobile-navigation="" data-kito-mz-pinned=""></nav>',
  calendar: '<div data-tour="calendar-view"></div>',
  files: '<div data-testid="files-sidebar-drawer"></div>',
  settings: '<nav data-tour="settings-tabs"></nav>',
  'select-bar': '<div data-kito-select-bar=""></div>',
  'empty-fab': '<button data-kito-empty-fab=""></button>',
  'head-away': '<header data-mobile-mail-header="" data-kito-head-away=""></header>',
  drawer: '<div data-drawer-scrim=""></div>',
  sheet: '<div role="menu" data-kito-sheet=""></div>',
  dialog: '<div data-kito-dialog-sheet=""></div>',
  composer: '<section data-pane="viewer"><div data-composer-panels=""></div></section>',
  'conversation-after': '<div data-mv-conversation-after=""></div>',
  'compose-window': '<div data-mv-compose-window=""></div>',
  'compose-inline': '<div data-mv-compose-inline=""></div>',
  rail: '<div data-kito-rail=""></div>',
};

afterEach(() => { cleanup(); document.body.innerHTML = ''; });

describe('kitomail: marks on <html> for what is on the page (r7r)', () => {
  it.each(Object.entries(EXAMPLES) as [keyof typeof KITO_PAGE_MARKS, string][])('%s comes and goes with its element', async (name, html) => {
    render(<KitoPageMarks />);
    expect(has(name)).toBeNull();
    const el = add(html);
    await flush();
    expect(has(name)).toBe('');
    el.remove();
    await flush();
    expect(has(name)).toBeNull();
  });

  it('is there from the first moment for what is on the page already', () => {
    add(EXAMPLES.nav);
    render(<KitoPageMarks />);
    expect(has('nav')).toBe('');
  });

  it('follows an attribute that changes on an element that stays', async () => {
    render(<KitoPageMarks />);
    const head = add('<header data-mobile-mail-header=""></header>');
    await flush();
    expect(has('head-away')).toBeNull();
    head.setAttribute('data-kito-head-away', '');
    await flush();
    expect(has('head-away')).toBe('');
    head.removeAttribute('data-kito-head-away');
    await flush();
    expect(has('head-away')).toBeNull();
  });

  it('says whether the mail head is shown or in a hidden pane', async () => {
    render(<KitoPageMarks />);
    expect(has('mail-head')).toBeNull();
    const pane = add('<div class="flex"><div><header data-mobile-mail-header=""></header></div></div>');
    await flush();
    expect(has('mail-head')).toBe('shown');
    pane.className = 'flex hidden';
    await flush();
    expect(has('mail-head')).toBe('hidden');
    pane.className = 'flex';
    await flush();
    expect(has('mail-head')).toBe('shown');
  });

  it('marks typing in a field, not a tick box, and moves from field to field without a gap', async () => {
    render(<KitoPageMarks />);
    const form = add('<div><input id="a"><textarea id="b"></textarea><input id="c" type="checkbox"><input id="d" data-kito-focus-proxy=""></div>');
    const field = (id: string) => form.querySelector<HTMLElement>(`#${id}`)!;
    const seen: (string | null)[] = [];
    act(() => field('a').focus());
    expect(has('typing')).toBe('');
    field('a').addEventListener('focusout', () => queueMicrotask(() => seen.push(has('typing'))));
    act(() => field('b').focus());
    await flush();
    expect(seen).toEqual(['']);
    act(() => field('c').focus());
    expect(has('typing')).toBeNull();
    act(() => field('d').focus());
    expect(has('focus-proxy')).toBe('');
    act(() => field('d').blur());
    expect(has('typing')).toBeNull();
    expect(has('focus-proxy')).toBeNull();
  });

  it('forgets a field that is taken off the page while it has the focus', async () => {
    render(<KitoPageMarks />);
    const field = add('<input>');
    act(() => field.focus());
    expect(has('typing')).toBe('');
    field.remove();
    await flush();
    expect(has('typing')).toBeNull();
  });

  it('marks what each card holds', async () => {
    render(<KitoPageMarks />);
    const contacts = add('<div data-mv-card=""><div data-pane="sidebar"></div><main><div data-tour="contacts-list"></div></main></div>');
    const mail = add('<div data-mv-card=""><main></main></div>');
    await flush();
    expect(contacts.getAttribute('data-kito-holds')).toBe('contacts sidebar');
    expect(mail.hasAttribute('data-kito-holds')).toBe(false);
    contacts.querySelector('main')!.remove();
    await flush();
    expect(contacts.getAttribute('data-kito-holds')).toBe('sidebar');
  });

  it('marks separators and entries without an icon in a menu that opens as a sheet, only there', async () => {
    render(<KitoPageMarks />);
    const page = '<div data-kito-sheet-page=""><button role="menuitem"><svg></svg>Reply</button><div role="separator"></div><button role="menuitem">All</button><div><button role="menuitem"><svg></svg></button><div role="separator"></div></div></div>';
    const other = add(`<div role="menu">${page}</div>`);
    const sheet = add(`<div role="menu" data-kito-sheet="">${page}</div>`);
    await flush();
    expect(other.querySelectorAll('[data-kito-sep], [data-kito-plain]').length).toBe(0);
    expect(sheet.querySelectorAll('[data-kito-sep]').length).toBe(2);
    const entries = [...sheet.querySelector('[data-kito-sheet-page]')!.children];
    expect(entries.map((entry) => entry.hasAttribute('data-kito-plain'))).toEqual([false, false, true, false]);
    expect(sheet.querySelectorAll('[data-kito-wrap]').length).toBe(1);
    expect(entries[3].hasAttribute('data-kito-wrap')).toBe(true);
    entries[3].querySelector('button')!.remove();
    entries[2].prepend(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    await flush();
    expect(entries[2].hasAttribute('data-kito-plain')).toBe(false);
    expect(entries[3].hasAttribute('data-kito-wrap')).toBe(false);
  });

  it('marks an entry right behind another one in such a menu (r7x)', async () => {
    render(<KitoPageMarks />);
    const page = '<div data-kito-sheet-page=""><p>Title</p><button role="menuitem">A</button><button role="menuitemradio">B</button><div role="separator"></div><button role="menuitem">C</button><div><button role="option">D</button><button role="option">E</button></div></div>';
    const other = add(`<div role="menu">${page}</div>`);
    const sheet = add(`<div role="menu" data-kito-sheet="">${page}</div>`);
    await flush();
    const after = () => [...sheet.querySelectorAll('[data-kito-after-entry]')].map((entry) => entry.textContent);
    expect(other.querySelectorAll('[data-kito-after-entry]').length).toBe(0);
    expect(after()).toEqual(['B', 'E']);
    sheet.querySelector('[role="separator"]')!.remove();
    sheet.querySelector('[role="option"]')!.remove();
    await flush();
    expect(after()).toEqual(['B', 'C']);
  });

  it("marks what stands right above the composer's bar, and only as long as it does (r7x)", async () => {
    render(<KitoPageMarks />);
    const box = add('<div><div class="text"></div><div class="files"></div><div data-composer-footer=""></div></div>');
    await flush();
    const above = () => [...document.querySelectorAll('[data-kito-above-footer]')].map((el) => el.className);
    expect(above()).toEqual(['files']);
    box.querySelector('.files')!.remove();
    await flush();
    expect(above()).toEqual(['text']);
    box.querySelector('[data-composer-footer]')!.remove();
    await flush();
    expect(above()).toEqual([]);
  });

  it('writes nothing when nothing that counts has changed', async () => {
    render(<KitoPageMarks />);
    add(EXAMPLES.nav);
    await flush();
    let writes = 0;
    const observer = new MutationObserver((records) => { writes += records.length; });
    observer.observe(root, { attributes: true });
    for (let i = 0; i < 20; i++) add('<div role="row" class="row"><button>x</button></div>');
    await flush();
    syncKitoPageMarks(document);
    await flush();
    expect(writes).toBe(0);
    observer.disconnect();
  });

  it('takes its marks away with it', async () => {
    add(EXAMPLES.nav);
    const { unmount } = render(<KitoPageMarks />);
    expect(has('nav')).toBe('');
    unmount();
    expect(has('nav')).toBeNull();
  });
});
