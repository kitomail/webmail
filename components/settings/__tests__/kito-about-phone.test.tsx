import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import React from 'react';

// kitomail (Style Guide „Über“, Patch r2t, 10.12.2026, variant B1).

vi.mock('next-intl', () => {
  const t = (key: string) => key;
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ appName: 'kitomail' }) }));
vi.mock('../spam-siege-game', () => ({ SpamSiegeGame: () => <div data-testid="spam-siege" /> }));

const { AboutSettings } = await import('../about-data-settings');

describe('About on the phone', () => {
  it('one card, no heading repeating the title, no negative margin, version without (unknown)', () => {
    render(<AboutSettings />);
    const page = screen.getByTestId('kito-about');
    expect(document.querySelector('[data-settings-section]')).toBeNull();
    expect(document.querySelector('.-mx-3')).toBeNull();
    expect(within(page).getByTestId('settings-about').textContent).not.toContain('unknown');
  });

  it('three taps on the logo open no game', () => {
    render(<AboutSettings />);
    const logo = within(screen.getByTestId('settings-about')).getAllByRole('button')[0];
    fireEvent.click(logo); fireEvent.click(logo); fireEvent.click(logo);
    expect(document.body.textContent).not.toMatch(/Spam Siege/i);
    expect(screen.queryByTestId('spam-siege')).toBeNull();
  });
});
