import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

// kitomail (Style Guide "Formular-Blatt", 13.12.2026): every prompt on the phone is a form
// sheet - ✕ cancels, the check mark confirms, the field is a row without a frame, no pills.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { PromptDialog } = await import('../prompt-dialog');

afterEach(() => cleanup());

describe('prompt on the phone', () => {
  it('is a form sheet: check mark instead of the pills, the field as a row', () => {
    const onSubmit = vi.fn();
    const onClose = vi.fn();
    render(<PromptDialog isOpen onClose={onClose} onSubmit={onSubmit} title="Neuer Ordner" placeholder="Ordnername" confirmText="Erstellen" cancelText="Abbrechen" />);
    expect(screen.getByTestId('kito-prompt-sheet')).not.toBeNull();
    expect(screen.queryByText('Abbrechen')).toBeNull();
    const save = document.querySelector('[data-kito-sheet-save]') as HTMLButtonElement;
    expect(save.getAttribute('aria-label')).toBe('Erstellen');
    expect(save.disabled).toBe(true);
    const input = screen.getByPlaceholderText('Ordnername');
    expect(input.hasAttribute('data-kito-input')).toBe(true);
    fireEvent.change(input, { target: { value: 'Belege' } });
    expect(save.disabled).toBe(false);
    fireEvent.submit(input.closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith('Belege');
    expect(onClose).toHaveBeenCalled();
  });

  it('shows a problem in red under the card and keeps the check mark off', () => {
    render(<PromptDialog isOpen onClose={() => {}} onSubmit={() => {}} title="Neuer Ordner" validate={(v) => (v.includes('/') ? 'Nicht erlaubt: /' : null)} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'a/b' } });
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toBe('Nicht erlaubt: /');
    expect(alert.hasAttribute('data-kito-error')).toBe(true);
    expect((document.querySelector('[data-kito-sheet-save]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps a fixed extension on the right, outside the field', () => {
    const onSubmit = vi.fn();
    render(<PromptDialog isOpen onClose={() => {}} onSubmit={onSubmit} title="Anhang umbenennen" defaultValue="Rechnung" suffix=".pdf" />);
    expect(document.querySelector('[data-kito-row-value]')?.textContent).toBe('.pdf');
    fireEvent.submit(screen.getByRole('textbox').closest('form')!);
    expect(onSubmit).toHaveBeenCalledWith('Rechnung');
  });

  it('opens without the keyboard', async () => {
    vi.useFakeTimers();
    render(<PromptDialog isOpen onClose={() => {}} onSubmit={() => {}} title="Umbenennen" defaultValue="Belege" />);
    vi.advanceTimersByTime(100);
    expect(document.activeElement).not.toBe(screen.getByRole('textbox'));
    vi.useRealTimers();
  });

  it('shows Bulwark\'s line under the head', () => {
    render(<PromptDialog isOpen onClose={() => {}} onSubmit={() => {}} title="Neuer Ordner" message="Gib einen Namen für den neuen Ordner ein." />);
    expect(document.querySelector('[data-kito-sheet-hint]')?.textContent).toBe('Gib einen Namen für den neuen Ordner ein.');
  });
});
