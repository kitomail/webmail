import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const wipe = vi.hoisted(() => ({ whole: vi.fn(async () => {}), unsent: 0 as number | null }));
vi.mock('@/lib/offline/device-wipe', () => ({ wipeWholeDevice: wipe.whole }));
vi.mock('@/lib/offline/offline-mode', () => ({ unsentForWipe: async () => wipe.unsent }));


import { WipeDeviceSection } from '../wipe-device-section';
import { usePolicyStore } from '@/stores/policy-store';

const plugins = (on: boolean) => usePolicyStore.setState({ isFeatureEnabled: (f: string) => (f === 'pluginsEnabled' ? on : true) } as never);

beforeEach(() => {
  wipe.whole.mockClear();
  wipe.unsent = 0;
  plugins(true);
});

describe('the wipe in settings', () => {
  it('says what goes before anything happens', async () => {
    render(<WipeDeviceSection />);
    fireEvent.click(screen.getByTestId('wipe-device-button'));
    const details = await screen.findByTestId('wipe-device-details');
    for (const key of ['confirm_mail', 'confirm_keys', 'confirm_plugins', 'confirm_files', 'confirm_templates', 'confirm_accounts']) {
      expect(details.textContent).toContain(key);
    }
    expect(details.textContent).not.toContain('confirm_unsent');
    expect(wipe.whole).not.toHaveBeenCalled();
  });

  // kitomail (decided 09.12.2026): no keys or plugin data named where there can be none.
  it('leaves out keys and plugin data when plugins are off', async () => {
    plugins(false);
    render(<WipeDeviceSection />);
    fireEvent.click(screen.getByTestId('wipe-device-button'));
    const details = await screen.findByTestId('wipe-device-details');
    for (const key of ['confirm_mail', 'confirm_files', 'confirm_templates', 'confirm_accounts']) {
      expect(details.textContent).toContain(key);
    }
    expect(details.textContent).not.toContain('confirm_keys');
    expect(details.textContent).not.toContain('confirm_plugins');
  });

  it('names unsent mail when there is some', async () => {
    wipe.unsent = 2;
    render(<WipeDeviceSection />);
    fireEvent.click(screen.getByTestId('wipe-device-button'));
    expect((await screen.findByTestId('wipe-device-details')).textContent).toContain('confirm_unsent');
  });

  it('says it can\'t tell, not that there\'s nothing, when the count is unknown', async () => {
    wipe.unsent = null;
    render(<WipeDeviceSection />);
    fireEvent.click(screen.getByTestId('wipe-device-button'));
    const details = await screen.findByTestId('wipe-device-details');
    expect(details.textContent).toContain('confirm_unsent_unknown');
  });

  it('wipes only after the yes, as the user\'s own', async () => {
    render(<WipeDeviceSection />);
    fireEvent.click(screen.getByTestId('wipe-device-button'));
    fireEvent.click(await screen.findByRole('button', { name: 'confirm_button' }));
    await waitFor(() => expect(wipe.whole).toHaveBeenCalledWith('user'));
  });

  it('a no leaves everything', async () => {
    render(<WipeDeviceSection />);
    fireEvent.click(screen.getByTestId('wipe-device-button'));
    await screen.findByTestId('wipe-device-details');
    // The question is drawn after the count comes in, outside act(): its
    // focus trap, which answers Escape, starts in an effect a moment later.
    // It has once it has moved the focus in.
    const dialog = screen.getByRole('alertdialog');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('wipe-device-details')).toBeNull());
    expect(wipe.whole).not.toHaveBeenCalled();
  });
});
