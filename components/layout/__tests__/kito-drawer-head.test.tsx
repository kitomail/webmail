import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('@/hooks/use-config', () => ({
  useConfig: () => ({ appName: 'kitomail', appLogoLightUrl: '', appLogoDarkUrl: '/branding/logo-dark.svg' }),
}));

import { KitoDrawerHead } from '../kito-drawer-head';

describe('KitoDrawerHead (kitomail)', () => {
  it('shows the logo for dark surfaces and the name it is given', () => {
    const { container } = render(<KitoDrawerHead login="anna@kitomail.com" />);
    const logo = container.querySelector('img[data-kito-drawer-logo]') as HTMLImageElement;
    expect(logo).not.toBeNull();
    expect(logo.getAttribute('src')).toContain('logo-dark.svg');
    expect(logo.getAttribute('alt')).toBe('kitomail');
    expect(screen.getByText('anna@kitomail.com')).toBeInTheDocument();
  });

  it('closes the drawer from its X', () => {
    const onClose = vi.fn();
    render(<KitoDrawerHead login="anna@kitomail.com" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows no address line without a login', () => {
    const { container } = render(<KitoDrawerHead login="" />);
    expect(container.querySelector('[data-kito-drawer-login]')).toBeNull();
  });

  it('has no + unless asked for one (Mail)', () => {
    const { container } = render(<KitoDrawerHead login="anna" />);
    expect(container.querySelector('[data-kito-drawer-create]')).toBeNull();
  });

  it('shows a named + beside the X that makes something new (calendar, r6p)', () => {
    const onCreate = vi.fn();
    const { container } = render(<KitoDrawerHead login="anna" onCreate={onCreate} createLabel="New event" />);
    const plus = screen.getByRole('button', { name: 'New event' });
    expect(plus.hasAttribute('data-kito-drawer-create')).toBe(true);
    const buttons: HTMLElement[] = [...container.querySelectorAll('button')];
    expect(buttons.indexOf(plus)).toBeLessThan(buttons.indexOf(screen.getByRole('button', { name: 'close' })));
    fireEvent.click(plus);
    expect(onCreate).toHaveBeenCalledTimes(1);
  });
});
