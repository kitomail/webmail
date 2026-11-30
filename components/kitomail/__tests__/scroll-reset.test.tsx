import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KitomailScrollReset, resetTurnShift } from '../scroll-reset';

// kitomail: after the phone turns, a page iOS left shifted goes back to the top.

describe('KitomailScrollReset', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });

  it('scrolls back to the top after a turn when the page is shifted', () => {
    vi.useFakeTimers();
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { value: 47, configurable: true });
    render(<KitomailScrollReset />);
    window.dispatchEvent(new Event('orientationchange'));
    vi.advanceTimersByTime(1000);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('leaves the page alone when it is not shifted', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    resetTurnShift();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves the page alone while a text field has focus', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    Object.defineProperty(window, 'scrollY', { value: 47, configurable: true });
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    resetTurnShift();
    expect(scrollTo).not.toHaveBeenCalled();
    input.remove();
  });
});
