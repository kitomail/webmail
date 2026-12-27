import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeKitoLayer, KITO_LAYERS, KITO_STEP_SETTLE_MS, kitoPageName, kitoPageState, kitoStepBack, kitoStepsSettled,
  openKitoLayer, pushKitoPage, resetKitoSteps, sleepKitoLayer,
} from '../kito-steps';

// kitomail (r8i): a search stays below a message or a page opened from its results.
const state = () => (window.history.state as Record<string, unknown> | null) ?? {};
const layers = () => (state()[KITO_LAYERS] as string[] | undefined) ?? [];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const back = async () => { window.history.back(); await wait(40); };
let heard: unknown[] = [];
const hear = (e: PopStateEvent) => { heard.push((e.state as Record<string, unknown> | null)?.page); };

beforeEach(() => {
  resetKitoSteps();
  window.history.pushState({ page: 'before' }, '', '/before');
  window.history.pushState({ page: 'list' }, '', '/list');
  resetKitoSteps();
  heard = [];
  window.addEventListener('popstate', hear);
});
afterEach(async () => {
  window.removeEventListener('popstate', hear);
  await kitoStepsSettled();
});

describe('a search below what was opened from it (r8i)', () => {
  it('Back from the message leads to the results, then out of the search, then to the page before', async () => {
    const search = { onPop: vi.fn(), stays: true };
    openKitoLayer(search);
    pushKitoPage({ ...kitoPageState(), page: 'message' }, null, { mail: true });
    await back();
    expect(search.onPop).not.toHaveBeenCalled();
    expect(state().page).toBe('list');
    expect(heard).toEqual(['list']);
    await back();
    expect(search.onPop).toHaveBeenCalledTimes(1);
    expect(heard).toEqual(['list']);
    await back();
    expect(heard).toEqual(['list', 'before']);
  });

  it('a menu over the results that led to the page is no step', async () => {
    const search = { onPop: vi.fn(), stays: true };
    const menu = { onPop: vi.fn() };
    openKitoLayer(search);
    openKitoLayer(menu);
    const length = window.history.length;
    pushKitoPage({ ...kitoPageState(), page: 'folder' });
    expect(window.history.length).toBe(length);
    expect(layers()).toHaveLength(1);
    await back();
    expect(state().page).toBe('list');
    expect(search.onPop).not.toHaveBeenCalled();
  });

  it('a layer over the page, its own arrow and the search closed meanwhile', async () => {
    const search = { onPop: vi.fn(), stays: true };
    const id = openKitoLayer(search);
    pushKitoPage({ ...kitoPageState(), page: 'folder' });
    const sheet = { onPop: vi.fn() };
    openKitoLayer(sheet);
    // The arrow goes one page back, over the sheet, and not past the search.
    kitoStepBack();
    await wait(40);
    expect(state().page).toBe('list');
    expect(layers()).toEqual([id]);
    // Closed from the page above: nothing moves there, and Back passes it by.
    pushKitoPage({ ...kitoPageState(), page: 'folder 2' });
    closeKitoLayer(id);
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(state().page).toBe('folder 2');
    await back();
    await wait(60);
    expect(state().page).toBe('list');
    expect(layers()).toEqual([]);
  });

  it('names the page\'s entry once', () => {
    const name = kitoPageName();
    expect(kitoPageName()).toBe(name);
    openKitoLayer({ onPop: vi.fn() });
    expect(kitoPageName()).toBe(name);
  });

  it('what its page finds again by its address keeps its step over a visit elsewhere', async () => {
    const contact = { onPop: vi.fn() };
    const id = openKitoLayer(contact);
    // The router leads to another area: the page and its layer go.
    window.history.pushState({ page: 'calendar' }, '', '/calendar');
    sleepKitoLayer(id);
    await back();
    expect(heard).toEqual(['list']);
    expect(layers()).toEqual([id]);
    // The page is back and opens the contact again: the same step, no new one.
    const length = window.history.length;
    const again = { onPop: vi.fn() };
    expect(openKitoLayer(again, false, true)).toBe(id);
    expect(window.history.length).toBe(length);
    await back();
    expect(again.onPop).toHaveBeenCalledTimes(1);
    expect(contact.onPop).not.toHaveBeenCalled();
    expect(layers()).toEqual([]);
  });
});
