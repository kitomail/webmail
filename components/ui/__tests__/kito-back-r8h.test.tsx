import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '../dialog';
import { ContextMenu, ContextMenuItem } from '../context-menu';
import { KitoActionSheet } from '@/components/kitomail/action-sheet';
import { EdgeDrawer } from '@/components/layout/edge-drawer';
import { KITO_LAYERS, KITO_STEP_SETTLE_MS, kitoStepsSettled, resetKitoSteps } from '@/lib/kito-steps';

// kitomail (r8h): on the phone Back closes the sheet, menu, question or sidebar on top, nothing else.

let phone = true;
const realMatchMedia = window.matchMedia;
beforeAll(() => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduce') ? true : phone && query.includes('max-width'),
    media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});
afterAll(() => { window.matchMedia = realMatchMedia; });

const layers = () => ((window.history.state as Record<string, unknown> | null)?.[KITO_LAYERS] as string[] | undefined) ?? [];
const page = () => (window.history.state as Record<string, unknown> | null)?.page;
const wait = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms); }));
const back = () => act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 40)); });
const show = (ui: React.ReactElement) => render(ui);

beforeEach(() => {
  phone = true;
  resetKitoSteps();
  window.history.pushState({ page: 'before' }, '');
  window.history.pushState({ page: 'here' }, '');
  resetKitoSteps();
});
afterEach(async () => { await kitoStepsSettled(); });

describe('Back on the phone (r8h)', () => {
  it('a form sheet: the page with the choices, then the form, then the page below', async () => {
    function Form() {
      const [open, setOpen] = useState(true);
      const [choice, setChoice] = useState(false);
      return (
        <>
          <Dialog isOpen={open && !choice} onClose={() => setOpen(false)} title="Form">
            <button type="button" onClick={() => setChoice(true)}>Type</button>
          </Dialog>
          <Dialog isOpen={open && choice} onClose={() => setChoice(false)} title="Choices" sheetBack={{ onBack: () => setChoice(false), label: 'Back' }}>
            <p>choices</p>
          </Dialog>
        </>
      );
    }
    show(<Form />);
    fireEvent.click(await screen.findByRole('button', { name: 'Type' }));
    await screen.findByRole('dialog', { name: 'Choices' });
    await back();
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Form' })).toBeTruthy());
    expect(screen.queryByRole('dialog', { name: 'Choices' })).toBeNull();
    await back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(page()).toBe('here');
    expect(layers()).toHaveLength(0);
  });

  it('a menu whose item opens a sheet: one step for both', async () => {
    function Page() {
      const [menu, setMenu] = useState(true);
      const [sheet, setSheet] = useState(false);
      return (
        <>
          <ContextMenu isOpen={menu} position={{ x: 0, y: 0 }} onClose={() => setMenu(false)} label="More">
            <ContextMenuItem label="Move" onClick={() => { setMenu(false); setSheet(true); }} />
          </ContextMenu>
          <Dialog isOpen={sheet} onClose={() => setSheet(false)} title="Move to"><p>folders</p></Dialog>
        </>
      );
    }
    const before = window.history.length;
    show(<Page />);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Move' }));
    await screen.findByRole('dialog', { name: 'Move to' });
    expect(window.history.length).toBe(before + 1);
    await back();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('menu')).toBeNull();
    expect(page()).toBe('here');
  });

  it('a question over a sheet answers Cancel, the sheet stays', async () => {
    const cancel = vi.fn();
    function Page() {
      const [ask, setAsk] = useState(true);
      return (
        <>
          <Dialog isOpen onClose={() => {}} title="Form"><p>form</p></Dialog>
          <KitoActionSheet isOpen={ask} onClose={() => { cancel(); setAsk(false); }} title="Discard?" cancelText="Keep" actions={[{ label: 'Discard', onSelect: () => {} }]} />
        </>
      );
    }
    show(<Page />);
    await screen.findByRole('alertdialog');
    await back();
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Form' })).toBeTruthy();
    expect(layers()).toHaveLength(1);
  });

  it('the sidebar closes', async () => {
    const close = vi.fn();
    show(<EdgeDrawer open onClose={close}><button type="button">Inbox</button></EdgeDrawer>);
    await back();
    expect(close).toHaveBeenCalledTimes(1);
    expect(page()).toBe('here');
  });

  it('a host with a step of its own keeps it (backStep false)', async () => {
    const before = window.history.length;
    show(<Dialog isOpen onClose={() => {}} title="Page" backStep={false}><p>page</p></Dialog>);
    await screen.findByRole('dialog');
    expect(window.history.length).toBe(before);
  });

  it('on the desktop sheets, menus and drawers add nothing to the history', async () => {
    phone = false;
    const before = window.history.length;
    show(
      <>
        <Dialog isOpen onClose={() => {}} title="Page"><p>page</p></Dialog>
        <ContextMenu isOpen position={{ x: 0, y: 0 }} onClose={() => {}} label="More"><ContextMenuItem label="Move" onClick={() => {}} /></ContextMenu>
        <EdgeDrawer open onClose={() => {}}><button type="button">Inbox</button></EdgeDrawer>
      </>,
    );
    await screen.findByRole('dialog');
    expect(window.history.length).toBe(before);
  });
});
