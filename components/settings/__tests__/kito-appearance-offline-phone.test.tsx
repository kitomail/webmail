import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Appearance and Offline, phone; decided 08.12.2026).

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { AppearanceSettings } = await import('@/components/settings/appearance-settings');

describe('Appearance on the phone', () => {
  it('shows light or dark and the way to accessibility, nothing else', () => {
    render(<AppearanceSettings />);
    expect(screen.getByTestId('kito-appearance-theme')).toBeTruthy();
    expect(screen.getByTestId('kito-appearance-accessibility')).toBeTruthy();
    for (const hidden of ['list_density.label', 'toolbar_position.label', 'colorful_sidebar_icons.label', 'print_styles.title']) {
      expect(screen.queryByText(hidden)).toBeNull();
    }
    expect(screen.queryByTestId('settings-section-nav')).toBeNull();
  });
});

describe('Appearance on the phone in Mizu (r4p)', () => {
  afterEach(() => {
    cleanup();
    localStorage.removeItem('kito-mz-nav-pinned');
    document.body.removeAttribute('data-theme-skin');
  });

  it('offers "Always show navigation" only in Mizu', () => {
    document.body.setAttribute('data-theme-skin', 'kitomail');
    const { unmount } = render(<AppearanceSettings />);
    expect(screen.queryByText('kito_mz_nav_pinned.label')).toBeNull();
    unmount();
    document.body.setAttribute('data-theme-skin', 'mizu');
    render(<AppearanceSettings />);
    expect(screen.getByText('kito_mz_nav_pinned.label')).toBeTruthy();
    expect(screen.getByText('kito_mz_nav_pinned.description')).toBeTruthy();
  });

  it('keeps the choice on this device', () => {
    document.body.setAttribute('data-theme-skin', 'mizu');
    render(<AppearanceSettings />);
    const sw = screen.getByTestId('kito-appearance-mz-nav-pinned');
    act(() => { fireEvent.click(sw); });
    expect(localStorage.getItem('kito-mz-nav-pinned')).toBe('1');
    act(() => { fireEvent.click(sw); });
    expect(localStorage.getItem('kito-mz-nav-pinned')).toBeNull();
  });
});

describe('Appearance on the phone in Mizu: "Always show search bar" (r6m)', () => {
  afterEach(() => {
    cleanup();
    localStorage.removeItem('kito-mz-head-pinned');
    document.body.removeAttribute('data-theme-skin');
  });

  it('offers it only in Mizu, in its own card under "Always show navigation"', () => {
    document.body.setAttribute('data-theme-skin', 'kitomail');
    const { unmount } = render(<AppearanceSettings />);
    expect(screen.queryByText('kito_mz_head_pinned.label')).toBeNull();
    unmount();
    document.body.setAttribute('data-theme-skin', 'mizu');
    render(<AppearanceSettings />);
    expect(screen.getByText('kito_mz_head_pinned.label')).toBeTruthy();
    expect(screen.getByText('kito_mz_head_pinned.description')).toBeTruthy();
    const nav = screen.getByTestId('kito-appearance-mz-nav-pinned');
    const head = screen.getByTestId('kito-appearance-mz-head-pinned');
    expect(nav.compareDocumentPosition(head) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const card = (el: Element) => el.closest('[data-kito-card], [data-kito-settings-card]') ?? el.parentElement?.parentElement;
    expect(card(nav)).not.toBe(card(head));
  });

  it('keeps the choice on this device', () => {
    document.body.setAttribute('data-theme-skin', 'mizu');
    render(<AppearanceSettings />);
    const sw = screen.getByTestId('kito-appearance-mz-head-pinned');
    act(() => { fireEvent.click(sw); });
    expect(localStorage.getItem('kito-mz-head-pinned')).toBe('1');
    act(() => { fireEvent.click(sw); });
    expect(localStorage.getItem('kito-mz-head-pinned')).toBeNull();
  });
});
