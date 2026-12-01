import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextMenu, ContextMenuItem } from '../context-menu';

// kitomail: Move and Tag are a sheet from the bottom on a phone.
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

describe('ContextMenu as a sheet', () => {
  let restore: () => void = () => {};
  afterEach(() => { restore(); vi.useRealTimers(); });

  it('is a sheet with its title and an X on a phone', () => {
    restore = phone(true);
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={() => {}} sheet={{ title: 'Verschieben nach', closeLabel: 'Schließen' }}>
        <ContextMenuItem label="Archiv" onClick={() => {}} />
      </ContextMenu>,
    );
    const menu = screen.getByRole('menu');
    expect(menu.hasAttribute('data-kito-sheet')).toBe(true);
    expect(screen.getByText('Verschieben nach')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Schließen' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Archiv' })).toBeTruthy();
  });

  it('slides down, then closes, from the X and from the backdrop', () => {
    restore = phone(true);
    vi.useFakeTimers();
    const onClose = vi.fn();
    const { container } = render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={onClose} sheet={{ title: 'Tag', closeLabel: 'Schließen' }}>
        <ContextMenuItem label="Wichtig" onClick={() => {}} />
      </ContextMenu>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.getByRole('menu').hasAttribute('data-closing')).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(250); });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(container).toBeTruthy();
  });

  it('closes from the backdrop', () => {
    restore = phone(true);
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={onClose} sheet={{ title: 'Tag', closeLabel: 'Schließen' }}>
        <ContextMenuItem label="Wichtig" onClick={() => {}} />
      </ContextMenu>,
    );
    fireEvent.click(document.querySelector('[data-kito-sheet-backdrop]')!);
    act(() => { vi.advanceTimersByTime(250); });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays a menu off the phone', () => {
    restore = phone(false);
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={() => {}} sheet={{ title: 'Tag', closeLabel: 'Schließen' }}>
        <ContextMenuItem label="Wichtig" onClick={() => {}} />
      </ContextMenu>,
    );
    expect(screen.getByRole('menu').hasAttribute('data-kito-sheet')).toBe(false);
    expect(screen.queryByText('Tag')).toBeNull();
  });
});
