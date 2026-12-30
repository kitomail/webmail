import { act, render, renderHook, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KITO_LAYERS, KITO_STEP_SETTLE_MS, kitoStepsSettled, resetKitoSteps } from '@/lib/kito-steps';
import { useKitoStep } from '../use-kito-step';

// kitomail (r8h): an open layer is one step for Back on the phone.

const layers = () => ((window.history.state as Record<string, unknown> | null)?.[KITO_LAYERS] as string[] | undefined) ?? [];
const page = () => (window.history.state as Record<string, unknown> | null)?.page;
const wait = (ms: number) => act(() => new Promise<void>((r) => { setTimeout(r, ms); }));
const back = () => act(async () => { window.history.back(); await new Promise((r) => setTimeout(r, 40)); });

beforeEach(() => {
  resetKitoSteps();
  window.history.pushState({ page: 'before' }, '');
  window.history.pushState({ page: 'here' }, '');
  resetKitoSteps();
});
afterEach(async () => { await kitoStepsSettled(); });

describe('useKitoStep (r8h)', () => {
  it('adds a step as it opens and takes it off as it closes', async () => {
    const onBack = vi.fn();
    const view = renderHook((p: { levels: number }) => useKitoStep({ levels: p.levels, onBack }), { initialProps: { levels: 0 } });
    expect(layers()).toHaveLength(0);
    view.rerender({ levels: 1 });
    expect(layers()).toHaveLength(1);
    view.rerender({ levels: 0 });
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toHaveLength(0);
    expect(page()).toBe('here');
    expect(onBack).not.toHaveBeenCalled();
    view.unmount();
  });

  it('a page inside the layer is one step more', async () => {
    const seen: string[] = [];
    function Menu() {
      const [state, setState] = useState<'closed' | 'menu' | 'page'>('page');
      useKitoStep({
        levels: state === 'closed' ? 0 : state === 'menu' ? 1 : 2,
        onBack: () => setState((s) => { const next = s === 'page' ? 'menu' : 'closed'; seen.push(next); return next; }),
      });
      return <p>{state}</p>;
    }
    const view = render(<Menu />);
    expect(layers()).toHaveLength(2);
    await back();
    expect(view.container.textContent).toBe('menu');
    expect(layers()).toHaveLength(1);
    await back();
    expect(view.container.textContent).toBe('closed');
    expect(page()).toBe('here');
    expect(layers()).toHaveLength(0);
  });

  it('a layer that stays open after Back (it asks first) gets its step again', async () => {
    function Form() {
      const [asking, setAsking] = useState(false);
      useKitoStep({ levels: 1, onBack: () => setAsking(true) });
      useKitoStep({ levels: asking ? 1 : 0, onBack: () => setAsking(false) });
      return <p>{asking ? 'asking' : 'form'}</p>;
    }
    const view = render(<Form />);
    await back();
    expect(view.container.textContent).toBe('asking');
    await back();
    expect(view.container.textContent).toBe('form');
    await waitFor(() => expect(layers()).toHaveLength(1));
    await back();
    expect(view.container.textContent).toBe('asking');
  });

  it('holds one step under Strict Mode too', async () => {
    const before = window.history.length;
    const view = render(<StrictMode><Probe /></StrictMode>);
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(layers()).toHaveLength(1);
    expect(window.history.length).toBe(before + 1);
    view.unmount();
    await wait(KITO_STEP_SETTLE_MS + 60);
    expect(page()).toBe('here');
    expect(layers()).toHaveLength(0);
  });

  it('does nothing with no level (desktop)', () => {
    const before = window.history.length;
    const view = renderHook(() => useKitoStep({ levels: 0, onBack: () => {} }));
    view.unmount();
    expect(window.history.length).toBe(before);
  });
});

function Probe() {
  useKitoStep({ levels: 1, onBack: () => {} });
  return null;
}
