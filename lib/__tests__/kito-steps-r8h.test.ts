import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeKitoLayer, closeKitoMail, KITO_LAYERS, KITO_STEP_SETTLE_MS, kitoPageState, kitoStepBack, kitoStepsSettled,
  openKitoLayer, pushKitoPage, resetKitoSteps,
} from '../kito-steps';

// kitomail (r8h): Back goes exactly one step back on the phone.

const layers = () => ((window.history.state as Record<string, unknown> | null)?.[KITO_LAYERS] as string[] | undefined) ?? [];
const page = () => (window.history.state as Record<string, unknown> | null)?.page;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const back = async () => { window.history.back(); await wait(40); };
const layer = () => ({ onPop: vi.fn() });

let heard: unknown[] = [];
const hear = (e: PopStateEvent) => { heard.push((e.state as Record<string, unknown> | null)?.page); };

beforeEach(() => {
  resetKitoSteps();
  // Two pages below, so a step too many would show.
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

describe('steps for Back (r8h)', () => {
  it('Back closes the layer on top and nothing else; the page does not hear of it', async () => {
    const composer = layer();
    const menu = layer();
    openKitoLayer(composer);
    openKitoLayer(menu);
    await back();
    expect(menu.onPop).toHaveBeenCalledWith(1);
    expect(composer.onPop).not.toHaveBeenCalled();
    expect(heard).toEqual([]);
    await back();
    expect(composer.onPop).toHaveBeenCalledTimes(1);
    expect(heard).toEqual([]);
    await back();
    expect(heard).toEqual(['before']);
  });

  it('a layer closed by its X leaves no step behind', async () => {
    const id = openKitoLayer(layer());
    closeKitoLayer(id);
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toEqual([]);
    expect(page()).toBe('list');
    await back();
    expect(heard).toEqual(['before']);
  });

  it('Back right after the X goes on to the step that counts', async () => {
    closeKitoLayer(openKitoLayer(layer()));
    await back();
    await wait(40);
    expect(page()).toBe('before');
  });

  it('a sheet opened from a menu takes the menu\'s step', async () => {
    const before = window.history.length;
    closeKitoLayer(openKitoLayer(layer()));
    const sheet = layer();
    openKitoLayer(sheet);
    expect(window.history.length).toBe(before + 1);
    await back();
    expect(sheet.onPop).toHaveBeenCalledTimes(1);
    expect(page()).toBe('list');
    expect(layers()).toEqual([]);
  });

  it('a sub-page goes back to its sheet, which takes its own step again', async () => {
    const form = openKitoLayer(layer());
    closeKitoLayer(form);
    const colour = layer();
    openKitoLayer(colour, true);
    expect(layers()).toHaveLength(2);
    await back();
    expect(colour.onPop).toHaveBeenCalledTimes(1);
    const again = layer();
    expect(openKitoLayer(again)).toBe(form);
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toEqual([form]);
    await back();
    expect(again.onPop).toHaveBeenCalledTimes(1);
    expect(page()).toBe('list');
  });

  it('a folder picked in the sidebar takes the sidebar\'s step', async () => {
    const before = window.history.length;
    const drawer = { onPop: vi.fn(), onLost: vi.fn() };
    const id = openKitoLayer(drawer);
    pushKitoPage({ ...kitoPageState(), page: 'sent' }, '/sent');
    expect(drawer.onLost).toHaveBeenCalledTimes(1);
    closeKitoLayer(id);
    expect(window.history.length).toBe(before + 1);
    await back();
    expect(heard).toEqual(['list']);
    expect(drawer.onPop).not.toHaveBeenCalled();
  });

  it('a message closed by the arrow does not come back', async () => {
    pushKitoPage({ ...kitoPageState(), page: 'mail' }, '/mail/1', { mail: true });
    closeKitoMail({ ...kitoPageState(), page: 'list' }, '/list');
    expect(window.location.pathname).toBe('/list');
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toEqual([]);
    expect(window.location.pathname).toBe('/list');
    await back();
    expect(page()).toBe('before');
  });

  it('a message left by Back is heard by the page', async () => {
    pushKitoPage({ ...kitoPageState(), page: 'mail' }, '/mail/1', { mail: true });
    const menu = layer();
    openKitoLayer(menu);
    await back();
    expect(menu.onPop).toHaveBeenCalledTimes(1);
    expect(heard).toEqual([]);
    await back();
    expect(heard).toEqual(['list']);
  });

  it('deleted from its menu: both steps go', async () => {
    pushKitoPage({ ...kitoPageState(), page: 'mail' }, '/mail/1', { mail: true });
    closeKitoLayer(openKitoLayer(layer()));
    closeKitoMail({ ...kitoPageState(), page: 'list' }, '/list');
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toEqual([]);
    expect(page()).toBe('list');
    await back();
    expect(page()).toBe('before');
  });

  it('coming back to a page over a menu that led away skips the menu', async () => {
    closeKitoLayer(openKitoLayer(layer()));
    // The router's own push knows nothing of the steps.
    window.history.pushState({ page: 'settings' }, '', '/settings');
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(page()).toBe('settings');
    await back();
    await wait(40);
    expect(layers()).toEqual([]);
    expect(heard).toEqual(['list']);
    await back();
    expect(heard).toEqual(['list', 'before']);
  });

  it('steps back over an open sub-page to leave the page below it', async () => {
    pushKitoPage({ page: 'settings-page' });
    const sub = layer();
    openKitoLayer(sub, true);
    kitoStepBack();
    await wait(40);
    expect(page()).toBe('list');
    expect(heard).toEqual(['list']);
  });

  it('what the page writes while a step is taken off lands on the entry that stays', async () => {
    closeKitoLayer(openKitoLayer(layer()));
    const settled = kitoStepsSettled();
    window.history.replaceState({ ...(window.history.state as object), page: 'list', written: true }, '', '/list?x');
    window.history.pushState({ page: 'next' }, '', '/next');
    await settled;
    expect(page()).toBe('next');
    await back();
    const state = window.history.state as Record<string, unknown>;
    expect(state.written).toBe(true);
    expect(state[KITO_LAYERS]).toBeUndefined();
    expect(window.location.search).toBe('?x');
  });
});
