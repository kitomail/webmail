import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { kitoParentPath, useKitoFolderSteps, KITO_FOLDER_KEY } from '../use-kito-folder-steps';

// kitomail (r4m): in Files on the phone, Back goes one folder up.

const step = () => (window.history.state as Record<string, { path: string; parent: string }> | null)?.[KITO_FOLDER_KEY];

function setup(start = '/') {
  const openPath = vi.fn();
  const view = renderHook((p: { currentPath: string }) => useKitoFolderSteps({
    enabled: true, currentPath: p.currentPath, openPath, stillHere: () => true,
  }), { initialProps: { currentPath: start } });
  return { ...view, openPath };
}

beforeEach(() => window.history.replaceState(null, '', '/files'));

describe('folder steps (r4m)', () => {
  it('knows a folder\'s parent', () => {
    expect(kitoParentPath('/A/B')).toBe('/A');
    expect(kitoParentPath('/A')).toBe('/');
  });

  it('opening a subfolder is a step; Back opens the folder it came from', async () => {
    const { result, rerender, openPath } = setup('/');
    const before = window.history.length;
    expect(result.current('/A')).toBe(false);
    expect(window.history.length).toBe(before + 1);
    rerender({ currentPath: '/A' });
    expect(result.current('/A/B')).toBe(false);
    rerender({ currentPath: '/A/B' });
    expect(step()).toEqual({ path: '/A/B', parent: '/A' });
    window.history.back();
    await waitFor(() => expect(openPath).toHaveBeenLastCalledWith('/A'));
    rerender({ currentPath: '/A' });
    window.history.back();
    await waitFor(() => expect(openPath).toHaveBeenLastCalledWith('/'));
  });

  it('the arrow up goes back through the step instead of adding one', async () => {
    const { result, rerender, openPath } = setup('/');
    result.current('/A');
    rerender({ currentPath: '/A' });
    const len = window.history.length;
    expect(result.current('/')).toBe(true);
    await waitFor(() => expect(openPath).toHaveBeenLastCalledWith('/'));
    expect(window.history.length).toBe(len);
  });

  it('a jump elsewhere is a step of its own: Back leads to the folder one was in (r8h)', async () => {
    const { result, rerender, openPath } = setup('/');
    result.current('/A');
    rerender({ currentPath: '/A' });
    const len = window.history.length;
    expect(result.current('/X/Y')).toBe(false);
    expect(window.history.length).toBe(len + 1);
    expect(step()).toEqual({ path: '/X/Y', parent: '/A' });
    rerender({ currentPath: '/X/Y' });
    window.history.back();
    await waitFor(() => expect(openPath).toHaveBeenLastCalledWith('/A'));
  });

  it('a layer closing (preview) is no folder step', async () => {
    const { rerender, result, openPath } = setup('/');
    result.current('/A');
    rerender({ currentPath: '/A' });
    window.history.pushState({ ...window.history.state, __closeOnBack: 'x' }, '');
    window.history.back();
    await new Promise((r) => setTimeout(r, 30));
    expect(openPath).not.toHaveBeenCalled();
  });

  it('does nothing when off (desktop)', () => {
    const openPath = vi.fn();
    const { result } = renderHook(() => useKitoFolderSteps({ enabled: false, currentPath: '/', openPath, stillHere: () => true }));
    const len = window.history.length;
    expect(result.current('/A')).toBe(false);
    expect(window.history.length).toBe(len);
  });
});
