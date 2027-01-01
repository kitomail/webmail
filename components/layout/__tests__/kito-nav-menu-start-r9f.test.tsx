import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (r9f, 01.01.2027, phone): at the start the page's ⋮ is in the navigation from the first
// painted picture on. It stood in the pill at the top for a moment, with the red dot of its
// notifications. Drawn here as the app draws it, without act(): React then leaves the browser
// room to paint between its steps.

vi.mock('../account-switcher', () => ({ AccountSwitcher: () => null }));

const { PhoneHeaderMenu } = await import('../phone-header-actions');
const { KITO_NAV_MENU_WAIT_MS, useOfferKitoNavMenu } = await import('@/hooks/use-kito-nav-menu');
const { useNotificationCenterStore } = await import('@/stores/notification-center-store');

function Nav() {
  const ref = React.useRef<HTMLSpanElement>(null);
  useOfferKitoNavMenu(ref, true);
  return <nav><span ref={ref} /></nav>;
}

const original = window.matchMedia;
const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
const before = env.IS_REACT_ACT_ENVIRONMENT;

beforeEach(() => {
  env.IS_REACT_ACT_ENVIRONMENT = false;
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: /max-width/.test(query), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
  document.body.setAttribute('data-theme-skin', 'mizu');
  useNotificationCenterStore.getState().add({ level: 'warning', title: 'x', body: 'y' });
});

afterEach(() => {
  env.IS_REACT_ACT_ENVIRONMENT = before;
  window.matchMedia = original;
  document.body.removeAttribute('data-theme-skin');
  useNotificationCenterStore.getState().clear();
});

// First: no navigation has offered a place in this file yet.
it('is in the header after all when no navigation comes, without the red dot', () => {
  env.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  try {
    const { rerender } = render(<header><PhoneHeaderMenu /></header>);
    const button = () => document.querySelector('button[aria-haspopup="menu"]');
    expect(button()).toBeNull();
    act(() => { vi.advanceTimersByTime(KITO_NAV_MENU_WAIT_MS); });
    expect(button()?.closest('header')).not.toBeNull();
    expect(button()!.querySelector('.bg-red-500')).toBeNull();
    rerender(<><header><PhoneHeaderMenu /></header><Nav /></>);
    expect(button()?.closest('nav')).not.toBeNull();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});

describe.each([['before', false], ['after', true]])('the navigation %s the header', (_name, after) => {
  it('has the ⋮ at once', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const seen: string[] = [];
    const look = new MutationObserver(() => {
      const button = host.querySelector('button[aria-haspopup="menu"]');
      if (button) seen.push(`${button.closest('nav') ? 'nav' : 'header'}${button.querySelector('.bg-red-500') ? ' dot' : ''}`);
    });
    look.observe(host, { childList: true, subtree: true });
    const root = createRoot(host);
    const head = <header key="head"><PhoneHeaderMenu /></header>;
    const nav = <Nav key="nav" />;
    root.render(after ? [head, nav] : [nav, head]);
    await vi.waitFor(() => expect(host.querySelector('nav button')).not.toBeNull());
    await new Promise((done) => setTimeout(done, 20));
    look.disconnect();
    expect(new Set(seen)).toEqual(new Set(['nav']));
    root.unmount();
    host.remove();
  });
});
