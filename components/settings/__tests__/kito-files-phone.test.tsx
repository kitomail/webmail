import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { useSettingsStore } from '@/stores/settings-store';
import { DEFAULT_FILES_SETTINGS } from '@/lib/files-settings';
import { getFilesSettings } from '@/components/files/files-settings';

// kitomail (Style Guide „Files“, Patch r2r, 10.12.2026).

vi.mock('next-intl', () => {
  const t = (key: string) => key;
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { FilesSettingsComponent } = await import('../files-settings');

const initial = useSettingsStore.getState();
afterEach(() => useSettingsStore.setState(initial, true));

describe('Files settings on the phone', () => {
  it('shows only the sorting, as two rows in one card', () => {
    render(<FilesSettingsComponent />);
    const page = screen.getByTestId('kito-files-settings');
    expect(within(page).getByTestId('kito-files-sort')).toBeTruthy();
    expect(within(page).getByTestId('kito-files-dir')).toBeTruthy();
    for (const gone of ['preview.label', 'default_view.label', 'show_icons.label', 'colored_icons.label', 'show_thumbnails.label', 'show_hidden.label']) {
      expect(within(page).queryByText(gone)).toBeNull();
    }
  });

  it('a sort chosen is saved', () => {
    render(<FilesSettingsComponent />);
    fireEvent.change(screen.getByTestId('kito-files-sort'), { target: { value: 'modified' } });
    expect(useSettingsStore.getState().filesSettings.defaultSortKey).toBe('modified');
  });

  it('symbols in one colour, previews on and hidden files off, whatever was stored; list or grid stays', () => {
    useSettingsStore.setState({
      filesSettings: { ...DEFAULT_FILES_SETTINGS, coloredIcons: true, showIcons: false, showThumbnails: false, showHiddenFiles: true, defaultViewMode: 'grid' },
    });
    expect(getFilesSettings()).toMatchObject({ coloredIcons: false, showIcons: true, showThumbnails: true, showHiddenFiles: false, defaultViewMode: 'grid' });
  });
});
