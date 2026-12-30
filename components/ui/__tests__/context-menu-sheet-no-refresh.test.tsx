import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ContextMenu, ContextMenuItem } from '../context-menu';

// kitomail (r6i, 19.12.2026, phone): a menu sheet and its dimming are marked so the page's
// pull-to-refresh leaves a downward pull on them alone - pulling the "..." menu of the search
// pill down closed it and refreshed the list at the same time.
describe('menu sheet on the phone and pull-to-refresh', () => {
  const original = window.matchMedia;
  afterEach(() => { window.matchMedia = original; });

  it('marks the sheet and its dimming data-no-pull-refresh', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }) as unknown as typeof window.matchMedia;
    render(
      <ContextMenu isOpen position={{ x: 10, y: 10 }} onClose={() => {}} sheet={{ title: 'More options' }}>
        <ContextMenuItem label="Refresh" onClick={() => {}} />
      </ContextMenu>,
    );
    const sheet = document.querySelector('[role="menu"][data-kito-sheet]');
    const backdrop = document.querySelector('[data-kito-sheet-backdrop]');
    expect(sheet).not.toBeNull();
    expect(sheet).toHaveAttribute('data-no-pull-refresh');
    expect(backdrop).toHaveAttribute('data-no-pull-refresh');
  });
});
