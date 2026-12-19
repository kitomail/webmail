import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog } from '@/components/ui/dialog';

// kitomail Rubrik 0: on a phone a question is an action sheet at the bottom and a
// dialog is a sheet with the Style Guide's header.

const realMatchMedia = window.matchMedia;

function phone(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('max-width: 767px'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => phone(true));
afterEach(() => {
  window.matchMedia = realMatchMedia;
});

const ask = { title: 'Discard changes?', message: "Your changes haven't been saved.", confirmText: 'Discard', cancelText: 'Keep editing' };

describe('ConfirmDialog on a phone', () => {
  it('is an action sheet: question and action on top, Cancel on its own, no warning icon', () => {
    render(<ConfirmDialog isOpen onClose={vi.fn()} onConfirm={vi.fn()} {...ask} variant="destructive" />);
    const sheet = screen.getByRole('alertdialog');
    expect(sheet).toHaveAttribute('data-kito-action-sheet');
    expect(sheet).toHaveAccessibleName('Discard changes?');
    expect(sheet).toHaveAccessibleDescription("Your changes haven't been saved.");
    const confirm = screen.getByRole('button', { name: 'Discard' });
    expect(confirm).toHaveAttribute('data-kito-destructive');
    expect(screen.getByRole('button', { name: 'Keep editing' })).toHaveAttribute('data-kito-action-cancel');
    expect(sheet.querySelectorAll('[data-kito-action-card]')).toHaveLength(2);
    expect(sheet.querySelector('svg')).toBeNull();
  });

  it('starts on Cancel when the action cannot be undone, on the action otherwise', () => {
    const view = render(<ConfirmDialog isOpen onClose={vi.fn()} onConfirm={vi.fn()} {...ask} variant="destructive" />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep editing' }));
    view.unmount();
    render(<ConfirmDialog isOpen onClose={vi.fn()} onConfirm={vi.fn()} {...ask} />);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Discard' }));
  });

  it('slides down first, then confirms and closes; Cancel, Escape and a tap beside it only close', () => {
    vi.useFakeTimers();
    try {
      const onConfirm = vi.fn();
      const onClose = vi.fn();
      render(<ConfirmDialog isOpen onClose={onClose} onConfirm={onConfirm} {...ask} />);
      fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
      // The sheet slides down (kitomail.css, data-closing) before the answer counts.
      expect(document.querySelector('[data-kito-action-sheet]')).toHaveAttribute('data-closing');
      expect(onConfirm).not.toHaveBeenCalled();
      vi.advanceTimersByTime(250);
      expect(onConfirm).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);

      fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
      vi.advanceTimersByTime(250);
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
      vi.advanceTimersByTime(250);
      const backdrop = document.querySelector('[data-kito-action-backdrop]')!;
      fireEvent.mouseDown(backdrop);
      fireEvent.click(backdrop);
      vi.advanceTimersByTime(250);
      expect(onClose).toHaveBeenCalledTimes(4);
      expect(onConfirm).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stays the dialog in the middle on a wider screen', () => {
    phone(false);
    render(<ConfirmDialog isOpen onClose={vi.fn()} onConfirm={vi.fn()} {...ask} />);
    expect(screen.getByRole('alertdialog')).not.toHaveAttribute('data-kito-action-sheet');
  });
});

describe('Dialog as a sheet on a phone', () => {
  it('a menu-like sheet: title on the left, X on the right, footer kept', () => {
    const onClose = vi.fn();
    render(
      <Dialog isOpen onClose={onClose} title="Move to" footer={<button type="button">Done</button>}>
        <input aria-label="Folder" />
      </Dialog>,
    );
    const sheet = screen.getByRole('dialog');
    expect(sheet).toHaveAttribute('data-kito-dialog-sheet');
    const head = sheet.querySelector('[data-kito-sheet-head]')!;
    const [first, last] = [head.firstElementChild!, head.lastElementChild!];
    expect(first).toHaveAttribute('data-kito-sheet-title');
    expect(last).toHaveAccessibleName('close');
    fireEvent.click(last);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
    // Opens without the keyboard: the field is not focused.
    expect(document.activeElement).not.toBe(screen.getByLabelText('Folder'));
  });

  it('a form sheet: X (Cancel) left, check mark (Save) right submits the form, no footer', () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <Dialog isOpen onClose={onClose} title="Create event" onSubmit={onSubmit} sheetSave={{}} footer={<button type="button">Cancel pill</button>}>
        <input aria-label="Title" />
      </Dialog>,
    );
    const head = screen.getByRole('dialog').querySelector('[data-kito-sheet-head]')!;
    expect(head.firstElementChild).toHaveAccessibleName('cancel');
    expect(head.lastElementChild).toHaveAccessibleName('save');
    expect(screen.queryByRole('button', { name: 'Cancel pill' })).toBeNull();
    fireEvent.click(head.lastElementChild!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    fireEvent.click(head.firstElementChild!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
