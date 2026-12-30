import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { armCloseOnBackAhead, historySettled, useCloseOnBack } from '../use-close-on-back';

// kitomail (r4m): a layer's entry can be made on the tap; the layer takes it as its own.

const entry = () => (window.history.state as Record<string, unknown> | null)?.__closeOnBack;

describe('entry made ahead (r4m)', () => {
  it('the opening layer takes the entry made on the tap - one step, Back closes it', async () => {
    await historySettled();
    const before = window.history.length;
    armCloseOnBackAhead();
    const ahead = entry();
    expect(ahead).toBeTruthy();
    const onBack = vi.fn();
    const view = renderHook(() => useCloseOnBack({ onBack, active: true }));
    await new Promise((r) => setTimeout(r, 20));
    expect(entry()).toBe(ahead);
    expect(window.history.length).toBe(before + 1);
    window.history.back();
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    view.unmount();
  });

  it('an entry no layer took is taken back off', async () => {
    await historySettled();
    armCloseOnBackAhead();
    expect(entry()).toBeTruthy();
    await waitFor(() => expect(entry()).toBeUndefined(), { timeout: 2500 });
  });
});
