import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dialog } from '../dialog';
import { ContextMenu, ContextMenuItem } from '../context-menu';
import { MobileHeader } from '@/components/layout/mobile-header';

// kitomail du15: windows are sheets on a phone, questions stay in the middle,
// a menu's sheet takes its label as title, and ticked rows turn the phone
// bar into the selection's header.
function phone(matches: boolean) {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: matches && query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
  return () => { window.matchMedia = original; };
}

describe('kitomail du15 sheets', () => {
  let restore: () => void = () => {};
  afterEach(() => { restore(); });

  it('shows a dialog as a sheet with a round X on a phone', () => {
    restore = phone(true);
    const onClose = vi.fn();
    render(<Dialog isOpen onClose={onClose} title="New folder"><input aria-label="Folder name" /></Dialog>);
    const dialog = screen.getByRole('dialog');
    expect(dialog.hasAttribute('data-kito-dialog-sheet')).toBe(true);
    const close = dialog.querySelector('[data-kito-sheet-close]') as HTMLElement;
    expect(close).toBeTruthy();
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps a question in the middle on a phone', () => {
    restore = phone(true);
    render(<Dialog isOpen onClose={() => {}} role="alertdialog" title="Delete?" />);
    expect(screen.getByRole('alertdialog').hasAttribute('data-kito-dialog-sheet')).toBe(false);
  });

  it('keeps a dialog in the middle above the phone width', () => {
    restore = phone(false);
    render(<Dialog isOpen onClose={() => {}} title="New folder" />);
    expect(screen.getByRole('dialog').hasAttribute('data-kito-dialog-sheet')).toBe(false);
  });

  it('titles a menu sheet with the menu label when no title is given', () => {
    restore = phone(true);
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={() => {}} label="Vertrag.pdf" sheet>
        <ContextMenuItem label="Rename" onClick={() => {}} />
      </ContextMenu>,
    );
    expect(screen.getByRole('menu').hasAttribute('data-kito-sheet')).toBe(true);
    expect(screen.getByText('Vertrag.pdf')).toBeTruthy();
  });

  it('titles an unnamed menu sheet with the button that opened it', () => {
    restore = phone(true);
    const button = document.createElement('button');
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-label', 'New');
    document.body.appendChild(button);
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10, trigger: button }} onClose={() => {}}>
        <ContextMenuItem label="Upload files" onClick={() => {}} />
      </ContextMenu>,
    );
    expect(document.querySelector('[data-kito-sheet-title]')?.textContent).toBe('New');
    button.remove();
  });

  it('turns the phone bar into the selection header while rows are ticked', () => {
    const onClear = vi.fn();
    const onSelectAll = vi.fn();
    render(
      <MobileHeader
        title="Inbox"
        selection={{ label: '2 emails selected', clearLabel: 'Clear selection', selectAllLabel: 'Select all', onClear, onSelectAll }}
      />,
    );
    expect(screen.getByText('2 emails selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select all' }));
    expect(onClear).toHaveBeenCalled();
    expect(onSelectAll).toHaveBeenCalled();
  });
});

describe('kitomail du15 B: menus as sheets with pages', () => {
  let restore: () => void = () => {};
  afterEach(() => { restore(); });

  it('makes every menu a sheet on a phone, and a submenu a page with a back button', async () => {
    restore = phone(true);
    const { ContextMenuSubMenu } = await import('../context-menu');
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={() => {}} label="More">
        <ContextMenuItem label="Print" onClick={() => {}} />
        <ContextMenuSubMenu label="Copy to">
          <ContextMenuItem label="Archive" onClick={() => {}} />
        </ContextMenuSubMenu>
      </ContextMenu>,
    );
    const sheet = document.querySelector('[data-kito-sheet]');
    expect(sheet).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy to' }));
    expect(screen.getByRole('menuitem', { name: 'Archive' })).toBeTruthy();
    expect(document.querySelector('[data-kito-sheet-title]')?.textContent).toBe('Copy to');
    const back = document.querySelector('[data-kito-sheet-back]') as HTMLElement;
    expect(back).toBeTruthy();
    fireEvent.click(back);
    expect(document.querySelector('[data-kito-sheet-title]')?.textContent).toBe('More');
    expect(document.querySelector('[data-kito-sheet-back]')).toBeNull();
  });

  it('keeps a menu a menu above the phone width', () => {
    restore = phone(false);
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={() => {}} label="More">
        <ContextMenuItem label="Print" onClick={() => {}} />
      </ContextMenu>,
    );
    expect(document.querySelector('[data-kito-sheet]')).toBeNull();
  });
});
