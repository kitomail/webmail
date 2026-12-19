import { render } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useBrowserNavigation, type NavSnapshot } from '../use-browser-navigation';

// kitomail (r4l, 13.12.2026): on the phone the back entry for a message is made when it is
// tapped, while the list is still on screen. iOS takes the picture for its back swipe when an
// entry is made; made once the message had arrived, it pictured the reader's loading placeholder.
// There must still be exactly one step back per message.

const EMPTY: NavSnapshot = { mailboxId: 'inbox', emailId: null, threadId: null, composerOpen: false, sidebarOpen: false };

let pushAhead: (s: Partial<NavSnapshot>) => void = () => {};
function Harness(props: NavSnapshot) {
  ({ pushAhead } = useBrowserNavigation({
    ...props,
    onRestore: () => {},
    buildUrl: (s) => (s.emailId ? `/mail/message/${s.emailId}` : s.threadId ? `/mail/thread/${s.threadId}` : '/mail'),
  }));
  return null;
}

const stored = () => (window.history.state as Record<string, { emailId: string | null; threadId: string | null; ahead?: boolean }>)?.__mailNav;
let pushSpy: ReturnType<typeof vi.spyOn>;
let replaceSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  pushSpy = vi.spyOn(window.history, 'pushState');
  replaceSpy = vi.spyOn(window.history, 'replaceState');
});
afterEach(() => vi.restoreAllMocks());

describe('back entry made ahead (r4l)', () => {
  it('pushes at once on the tap, and the message arriving replaces it - one step', () => {
    const { rerender } = render(<Harness {...EMPTY} />);
    pushSpy.mockClear(); replaceSpy.mockClear();
    pushAhead({ emailId: 'm1', emailKey: 'm1' });
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(window.location.pathname).toBe('/mail/message/m1');
    expect(stored()).toMatchObject({ emailId: 'm1', ahead: true });
    rerender(<Harness {...EMPTY} emailId="m1" emailKey="m1" />);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(stored()).toMatchObject({ emailId: 'm1' });
    expect(stored().ahead).toBeUndefined();
  });

  it('a message that arrives under another key still replaces the entry made ahead', () => {
    const { rerender } = render(<Harness {...EMPTY} />);
    pushSpy.mockClear();
    pushAhead({ emailId: 'm1', emailKey: 'm1' });
    rerender(<Harness {...EMPTY} emailId="m1" emailKey="acc:m1" />);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(stored()).toMatchObject({ emailId: 'm1', emailKey: 'acc:m1' });
    expect(stored().ahead).toBeUndefined();
  });

  it('a second tap before the first message came replaces the stale entry', () => {
    render(<Harness {...EMPTY} />);
    pushSpy.mockClear(); replaceSpy.mockClear();
    pushAhead({ emailId: 'm1', emailKey: 'm1' });
    pushAhead({ emailId: 'm2', emailKey: 'm2' });
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(stored()).toMatchObject({ emailId: 'm2', ahead: true });
  });

  it('after a confirmed message the next open is a new step again', () => {
    const { rerender } = render(<Harness {...EMPTY} />);
    pushSpy.mockClear();
    pushAhead({ emailId: 'm1', emailKey: 'm1' });
    rerender(<Harness {...EMPTY} emailId="m1" emailKey="m1" />);
    pushAhead({ emailId: 'm2', emailKey: 'm2' });
    expect(pushSpy).toHaveBeenCalledTimes(2);
  });

  it('a message that could not be opened replaces the entry with what is shown', () => {
    const { rerender } = render(<Harness {...EMPTY} emailId="m0" emailKey="m0" />);
    pushSpy.mockClear();
    pushAhead({ emailId: 'm1', emailKey: 'm1' });
    // The reader went back to nothing (open failed).
    rerender(<Harness {...EMPTY} />);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(stored()).toMatchObject({ emailId: null });
    expect(stored().ahead).toBeUndefined();
  });

  it('a conversation gets its entry ahead too', () => {
    const { rerender } = render(<Harness {...EMPTY} />);
    pushSpy.mockClear();
    pushAhead({ threadId: 't1' });
    expect(window.location.pathname).toBe('/mail/thread/t1');
    rerender(<Harness {...EMPTY} threadId="t1" />);
    expect(pushSpy).toHaveBeenCalledTimes(1);
    expect(stored().ahead).toBeUndefined();
  });

  it('the same view again makes no entry', () => {
    render(<Harness {...EMPTY} emailId="m1" emailKey="m1" />);
    pushSpy.mockClear();
    pushAhead({ emailId: 'm1', emailKey: 'm1' });
    expect(pushSpy).not.toHaveBeenCalled();
  });
});
