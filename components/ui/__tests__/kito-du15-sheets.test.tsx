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
