import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { KitoMizu2Welcome } from '../mizu2-welcome';
import { MIZU_KLAR_WELCOME_EVENT } from '@/hooks/use-mizu-klar';

// kitomail r5v (Mizu 2.0, 17.12.2026): the welcome window - opens when the taps turn
// Mizu 2.0 on, no ✕, a tap anywhere or Escape closes it, "Close" only for screen readers.

afterEach(() => cleanup());

const welcome = () => act(() => { window.dispatchEvent(new Event(MIZU_KLAR_WELCOME_EVENT)); });
const dialog = () => document.querySelector('[data-kito-mz2-welcome]');

describe('the Mizu 2.0 welcome', () => {
  it('stays away until Mizu 2.0 is turned on', () => {
    render(<KitoMizu2Welcome />);
    expect(dialog()).toBeNull();
    welcome();
    expect(dialog()).not.toBeNull();
    expect(document.querySelector('[data-kito-mz2-title]')!.textContent).toBe('Welcome to mizu2.0');
    expect(document.querySelector('[data-kito-mz2-title]')!.getAttribute('lang')).toBe('en');
  });

  it('closes with a tap anywhere', () => {
    render(<KitoMizu2Welcome />);
    welcome();
    fireEvent.click(document.querySelector('[data-kito-mz2-art]')!);
    expect(dialog()).toBeNull();
  });

  it('closes with Escape and has Bulwark\'s Close for screen readers', () => {
    render(<KitoMizu2Welcome />);
    welcome();
    expect(screen.getByRole('button', { name: 'close' })).toBeTruthy();
    fireEvent(dialog()!, new Event('cancel', { cancelable: true }));
    expect(dialog()).toBeNull();
  });
});
