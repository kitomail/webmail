import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeKitoLayer, KITO_LAYERS, KITO_STEP_SETTLE_MS, kitoStepsSettled, openKitoLayer, resetKitoSteps } from '@/lib/kito-steps';
import { useBrowserNavigation, type NavSnapshot } from '../use-browser-navigation';

// kitomail (r8h): in Mail on the phone Back goes exactly one step back.

const LIST: NavSnapshot = { mailboxId: 'inbox', emailId: null, threadId: null, composerOpen: false, sidebarOpen: false, login: 'a', emailKey: null };
const mail = (id: string, box = 'inbox'): NavSnapshot => ({ ...LIST, mailboxId: box, emailId: id, emailKey: id });
const url = (s: NavSnapshot) => (s.emailId ? `/mail/message/${s.emailId}` : `/mail/folder/${s.mailboxId}`);
type P = NavSnapshot & { reading?: string | null; phone?: boolean };

const layers = () => ((window.history.state as Record<string, unknown> | null)?.[KITO_LAYERS] as string[] | undefined) ?? [];
const path = () => window.location.pathname;
const wait = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms); }));
const back = () => act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 40)); });

function setup(first: P = LIST) {
  const restored: NavSnapshot[] = [];
  const view = renderHook((p: P) => {
    const { reading = null, phone = true, ...snapshot } = p;
    return useBrowserNavigation({
      ...snapshot, reading, phone, buildUrl: url,
      onRestore: (s) => { restored.push(s); },
    });
  }, { initialProps: first });
  return { ...view, restored };
}

beforeEach(() => {
  resetKitoSteps();
  window.history.pushState({ other: true }, '', '/calendar');
  window.history.pushState(null, '', '/');
  resetKitoSteps();
});
afterEach(async () => { await kitoStepsSettled(); vi.restoreAllMocks(); });

describe('Mail steps on the phone (r8h)', () => {
  it('a message closed by the arrow or deleted does not come back', async () => {
    const { rerender, restored } = setup();
    rerender(mail('m1'));
    expect(path()).toBe('/mail/message/m1');
    rerender(LIST);
    expect(path()).toBe('/mail/folder/inbox');
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toHaveLength(0);
    await back();
    expect(path()).toBe('/calendar');
    expect(restored).toHaveLength(0);
  });

  it('Back from a message restores the list', async () => {
    const { rerender, restored } = setup();
    rerender(mail('m1'));
    await back();
    expect(path()).toBe('/mail/folder/inbox');
    expect(restored.at(-1)).toMatchObject({ mailboxId: 'inbox', emailId: null });
  });

  it('the sidebar is no step of the page, and the folder picked in it takes its step', async () => {
    const { rerender, restored } = setup();
    const before = window.history.length;
    const drawer = openKitoLayer({ onPop: () => {} });
    rerender({ ...LIST, sidebarOpen: true });
    expect(window.history.length).toBe(before + 1);
    rerender({ ...LIST, mailboxId: 'sent' });
    closeKitoLayer(drawer);
    expect(window.history.length).toBe(before + 1);
    expect(path()).toBe('/mail/folder/sent');
    await back();
    expect(path()).toBe('/mail/folder/inbox');
    expect(restored.at(-1)).toMatchObject({ mailboxId: 'inbox', sidebarOpen: false });
  });

  it('answering another message of the conversation is no step', async () => {
    const { rerender } = setup();
    rerender({ ...mail('m1'), reading: 't1' });
    const before = window.history.length;
    rerender({ ...mail('m2'), reading: 't1' });
    expect(window.history.length).toBe(before);
    expect(path()).toBe('/mail/message/m2');
    rerender(LIST);
    await wait(KITO_STEP_SETTLE_MS + 60);
    await back();
    expect(path()).toBe('/calendar');
  });

  it('another message opened from a message is a step; the arrow leaves both', async () => {
    const { rerender, restored } = setup();
    rerender({ ...mail('m1'), reading: 't1' });
    rerender({ ...mail('m9'), reading: 't9' });
    await back();
    expect(restored.at(-1)).toMatchObject({ emailId: 'm1' });
    rerender({ ...mail('m1'), reading: 't1' });
    rerender({ ...mail('m9'), reading: 't9' });
    rerender(LIST);
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(path()).toBe('/mail/folder/inbox');
    await back();
    expect(path()).toBe('/calendar');
  });

  it('the composer is no step of the page', () => {
    const { rerender } = setup();
    const before = window.history.length;
    rerender({ ...LIST, composerOpen: true });
    rerender(LIST);
    expect(window.history.length).toBe(before);
  });

  it('loaded again on an open message: still one step back to the list', async () => {
    const first = setup();
    first.rerender(mail('m1'));
    first.unmount();
    const before = window.history.length;
    // The message is fetched first: the page starts on the list.
    const again = setup(LIST);
    expect(path()).toBe('/mail/message/m1');
    again.rerender(mail('m1'));
    expect(window.history.length).toBe(before);
    expect(layers()).toHaveLength(1);
    again.rerender(LIST);
    await wait(KITO_STEP_SETTLE_MS + 60);
    await back();
    expect(path()).toBe('/calendar');
  });

  it('closes the message on an entry only the router knows', async () => {
    const { rerender, restored } = setup();
    window.history.pushState({ router: true }, '', '/');
    rerender(mail('m1'));
    await back();
    expect(restored.at(-1)).toMatchObject({ mailboxId: 'inbox', emailId: null });
  });

  it('on the desktop everything stays as it was: closing adds an entry', () => {
    const { rerender } = setup({ ...LIST, phone: false });
    const before = window.history.length;
    rerender({ ...mail('m1'), phone: false });
    rerender({ ...LIST, phone: false });
    expect(window.history.length).toBe(before + 2);
    rerender({ ...LIST, sidebarOpen: true, phone: false });
    expect(window.history.length).toBe(before + 3);
  });
});
