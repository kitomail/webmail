import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Accessibility, phone; decided 09.12.2026, variant C).

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { AccessibilitySettings } = await import('@/components/settings/accessibility-settings');
const { useSettingsStore } = await import('@/stores/settings-store');

beforeEach(() => {
  vi.useRealTimers();
  useSettingsStore.getState().resetSettings(['appFont', 'fontSize', 'lineSpacing', 'letterSpacing', 'wordSpacing', 'toastDuration'] as never);
});

describe('Accessibility on the phone', () => {
  it('shows presets and the short list, nothing for keyboard or mouse', () => {
    render(<AccessibilitySettings />);
    expect(screen.getByTestId('kito-a11y-presets').querySelectorAll('button')).toHaveLength(7);
    for (const id of ['kito-a11y-font-size', 'kito-a11y-font', 'kito-a11y-contrast', 'kito-a11y-underline', 'kito-a11y-motion', 'kito-a11y-mail-size', 'kito-a11y-voice', 'kito-a11y-announce', 'kito-a11y-reset']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    for (const hidden of ['focus_ring.label', 'large_cursor.label', 'reading_mask.label', 'native_scrollbars.label', 'quick_button.label', 'word_spacing.label', 'reset.description']) {
      expect(screen.queryByText(hidden)).toBeNull();
    }
  });

  it('names the default voice just "Default"', () => {
    render(<AccessibilitySettings />);
    const voice = screen.getByTestId('kito-a11y-voice') as HTMLSelectElement;
    expect(voice.options[0].textContent).toBe('compose_font.default');
  });

  it('a preset answers with a pill without the list, and Undo takes it back', () => {
    render(<AccessibilitySettings />);
    fireEvent.click(screen.getByTestId('kito-a11y-preset-dyslexia'));
    expect(useSettingsStore.getState().appFont).not.toBe('default');
    const pill = screen.getByTestId('kito-a11y-pill');
    expect(pill.querySelector('ul')).toBeNull();
    fireEvent.click(screen.getByTestId('kito-a11y-undo'));
    expect(useSettingsStore.getState().appFont).toBe('default');
    expect(screen.queryByTestId('kito-a11y-pill')).toBeNull();
  });

  it('the pill can be closed', () => {
    render(<AccessibilitySettings />);
    fireEvent.click(screen.getByTestId('kito-a11y-preset-hearing'));
    expect(screen.getByTestId('kito-a11y-pill')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kito-a11y-pill-close'));
    expect(screen.queryByTestId('kito-a11y-pill')).toBeNull();
  });

  it('the pill goes after the notice time', () => {
    vi.useFakeTimers();
    render(<AccessibilitySettings />);
    fireEvent.click(screen.getByTestId('kito-a11y-preset-dyslexia'));
    expect(screen.getByTestId('kito-a11y-pill')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(useSettingsStore.getState().toastDuration * 1000 + 10); });
    expect(screen.queryByTestId('kito-a11y-pill')).toBeNull();
  });
});
