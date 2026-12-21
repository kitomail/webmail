import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Email, Mailbox } from '@/lib/jmap/types';
import { useSettingsStore } from '@/stores/settings-store';

// kitomail r4q (Mizu, phone): the subject wanders into the reader's top bar.
// jsdom does no layout, so the boxes are stubbed: the subject's top at 130px,
// the bar's title from 62 to 110px (jsdom's 16px type, no layout), and the
// message scrolls `maxScroll`.

vi.mock('@/hooks/use-media-query', () => ({
  useDeviceDetection: () => ({ isMobile: true, isTablet: false, isDesktop: false }),
  useMediaQuery: () => false,
}));
vi.mock('@/components/tour/tour-provider', () => ({
  useTour: () => ({ activeTour: null, startTour: vi.fn(), endTour: vi.fn(), registerStep: vi.fn() }),
}));
vi.mock('@/components/plugins/plugin-slot', () => ({ PluginSlot: () => null }));
vi.mock('@/hooks/use-plugin-slot-offers', () => ({ usePluginSlotOffers: () => [] }));

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', NoopResizeObserver);

const { EmailViewer } = await import('../email-viewer');

const mailboxes = [
  { id: 'inbox', name: 'Inbox', role: 'inbox', parentId: null, myRights: { mayAddItems: true } },
] as unknown as Mailbox[];

const email = {
  id: 'm1', blobId: 'b1', threadId: 't1', mailboxIds: { inbox: true }, keywords: { $seen: true },
  from: [{ name: 'Sender', email: 's@example.com' }], to: [{ name: 'Me', email: 'me@example.com' }],
  subject: 'Erfrischt weiterfahren', receivedAt: '2026-10-16T15:00:00Z', preview: 'x', hasAttachment: false, size: 100,
  textBody: [{ partId: '1', type: 'text/plain' }], htmlBody: [], attachments: [],
  bodyValues: { '1': { value: 'Body', isTruncated: false } },
} as unknown as Email;

function box(top: number, height: number): DOMRect {
  return { top, height, bottom: top + height, left: 16, right: 377, width: 361, x: 16, y: top, toJSON: () => ({}) } as DOMRect;
}

let maxScroll = 400;
const realRect = Element.prototype.getBoundingClientRect;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.setAttribute('data-theme-skin', 'mizu');
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.matches('[data-reader-subject] h2')) return box(130, 56);
    if (this.matches('[data-reader-toolbar-title]')) return box(62, 48);
    return box(0, 0);
  };
});

afterEach(() => {
  vi.useRealTimers();
  Element.prototype.getBoundingClientRect = realRect;
  document.body.removeAttribute('data-theme-skin');
  useSettingsStore.setState({ interfaceLayout: 'default' });
});

function renderReader() {
  useSettingsStore.setState({ interfaceLayout: 'mountain-view', markAsReadDelay: 0 });
  const proto = HTMLElement.prototype;
  const heights = {
    scrollHeight: Object.getOwnPropertyDescriptor(proto, 'scrollHeight'),
    clientHeight: Object.getOwnPropertyDescriptor(proto, 'clientHeight'),
  };
  Object.defineProperty(proto, 'scrollHeight', { configurable: true, get() { return (this as HTMLElement).hasAttribute('data-reader-scroll') ? 800 + maxScroll : 0; } });
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get() { return (this as HTMLElement).hasAttribute('data-reader-scroll') ? 800 : 0; } });
  const result = render(
    <EmailViewer email={email} mailboxes={mailboxes} selectedMailbox="inbox" currentMailboxRole="inbox" />,
  );
  const restore = () => {
    for (const [name, d] of Object.entries(heights)) {
      if (d) Object.defineProperty(proto, name, d);
      else delete (proto as unknown as Record<string, unknown>)[name];
    }
  };
  return { ...result, restore };
}

describe('kitomail: the subject wanders into the bar (r4q, Mizu)', () => {
  it('puts the wandering subject in the bar and lets a long message carry it', () => {
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      const bar = container.querySelector('[data-viewer-top-toolbar]') as HTMLElement;
      const ghost = bar.querySelector('[data-kito-subject-ghost]') as HTMLElement | null;
      expect(ghost?.textContent).toBe('Erfrischt weiterfahren');
      expect(ghost?.getAttribute('aria-hidden')).toBe('true');
      expect(container.querySelector('[data-kito-subject-wander]')).not.toBeNull();
      // At the start it lies exactly on the subject.
      expect(ghost!.style.top).toBe('130px');
      expect(container.querySelector('[data-kito-subject-arrived]')).toBeNull();
    } finally {
      restore();
    }
  });

  it('keeps the bar row as its first child, the only part that takes taps (r4r)', () => {
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      // kitomail.css lets taps through the bar and catches them again on
      // `> div:first-child`; the subject in front of the row (r4q) made
      // ‹, ˄ and ˅ dead.
      const bar = container.querySelector('[data-viewer-top-toolbar]') as HTMLElement;
      expect(bar.firstElementChild?.tagName).toBe('DIV');
      expect(bar.firstElementChild?.querySelector('[data-reader-toolbar-start]')).not.toBeNull();
      expect(bar.lastElementChild?.hasAttribute('data-kito-subject-ghost')).toBe(true);
    } finally {
      restore();
    }
  });

  it('arrives in the bar at the end of the way', () => {
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      const scroll = container.querySelector('[data-reader-scroll]') as HTMLElement;
      const ghost = container.querySelector('[data-kito-subject-ghost]') as HTMLElement;
      scroll.scrollTop = 200;
      act(() => {
        scroll.dispatchEvent(new Event('scroll'));
        vi.advanceTimersByTime(50);
      });
      // The bar's title: 62 to 110px, its line 20px (jsdom's 16px type).
      expect(ghost.style.top).toBe('76px');
      expect(container.querySelector('[data-kito-subject-arrived]')).not.toBeNull();
    } finally {
      restore();
    }
  });

  it('arrives in the middle between the buttons by default', () => {
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      const scroll = container.querySelector('[data-reader-scroll]') as HTMLElement;
      const ghost = container.querySelector('[data-kito-subject-ghost]') as HTMLElement;
      scroll.scrollTop = 200;
      act(() => {
        scroll.dispatchEvent(new Event('scroll'));
        vi.advanceTimersByTime(50);
      });
      // The title's middle, 361 / 2 from its start (jsdom gives the copy no width).
      expect(ghost.style.left).toBe('180.5px');
    } finally {
      restore();
    }
  });

  it("arrives at the title's start when kitomail.css says so (r6w)", () => {
    const sheet = document.createElement('style');
    sheet.textContent = '[data-reader-toolbar-title]{--kito-subject-align:start;padding-left:6px}';
    document.head.appendChild(sheet);
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      const scroll = container.querySelector('[data-reader-scroll]') as HTMLElement;
      const ghost = container.querySelector('[data-kito-subject-ghost]') as HTMLElement;
      scroll.scrollTop = 200;
      act(() => {
        scroll.dispatchEvent(new Event('scroll'));
        vi.advanceTimersByTime(50);
      });
      // The title's start plus its padding.
      expect(ghost.style.left).toBe('6px');
    } finally {
      restore();
      sheet.remove();
    }
  });

  it('keeps the subject in place when the message is too short (variant A)', () => {
    maxScroll = 20;
    const { container, restore } = renderReader();
    try {
      expect(container.querySelector('[data-kito-subject-ghost]')).not.toBeNull();
      expect(container.querySelector('[data-kito-subject-wander]')).toBeNull();
    } finally {
      restore();
    }
  });

  it('settles a scroll that stopped halfway at the nearer end (variant B)', () => {
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      const scroll = container.querySelector('[data-reader-scroll]') as HTMLElement;
      const scrollTo = vi.fn();
      scroll.scrollTo = scrollTo as unknown as typeof scroll.scrollTo;
      // jsdom's 16px type on a 20px line: the way is 130 - (62 + 24 - 10) = 54px,
      // and stopping at 30 goes on into the bar.
      scroll.scrollTop = 30;
      act(() => {
        scroll.dispatchEvent(new Event('scroll'));
        if ('onscrollend' in scroll) scroll.dispatchEvent(new Event('scrollend'));
        vi.advanceTimersByTime(200);
      });
      expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 54 }));
    } finally {
      restore();
    }
  });

  it('does not settle while a finger is still on the message', () => {
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      const scroll = container.querySelector('[data-reader-scroll]') as HTMLElement;
      const scrollTo = vi.fn();
      scroll.scrollTo = scrollTo as unknown as typeof scroll.scrollTo;
      act(() => {
        const touch = new Event('touchstart') as Event & { touches: unknown[] };
        Object.defineProperty(touch, 'touches', { value: [{}] });
        scroll.dispatchEvent(touch);
        scroll.scrollTop = 10;
        scroll.dispatchEvent(new Event('scroll'));
        if ('onscrollend' in scroll) scroll.dispatchEvent(new Event('scrollend'));
        vi.advanceTimersByTime(200);
      });
      expect(scrollTo).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it('leaves Shimo as it is: no copy, nothing wanders', () => {
    document.body.setAttribute('data-theme-skin', 'kitomail');
    maxScroll = 400;
    const { container, restore } = renderReader();
    try {
      expect(container.querySelector('[data-kito-subject-ghost]')).toBeNull();
      expect(container.querySelector('[data-kito-subject-wander]')).toBeNull();
    } finally {
      restore();
    }
  });
});
