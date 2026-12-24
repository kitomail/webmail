import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Email, Mailbox } from '@/lib/jmap/types';
import { useSettingsStore } from '@/stores/settings-store';

// kitomail r7w (Mizu, phone): the line above a message comes to rest at the
// glass head's line. jsdom does no layout, so the boxes are stubbed: the bar
// ends at 68px, its glass at 80px, and the message starts `start` px below the
// page's top. The subject's way is 54px (kito-subject-wander-viewer.test.tsx).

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
let start = 200;
let contentBottom = 0;
const animate = vi.fn();
const realRect = Element.prototype.getBoundingClientRect;

const realRects = Element.prototype.getClientRects;
let reduce = false;
const sheet = document.createElement('style');
sheet.textContent = '[data-viewer-top-toolbar]{--mz-lesekopf-luft:12px}';

beforeEach(() => {
  vi.useFakeTimers();
  start = 200; maxScroll = 400; contentBottom = 1200; reduce = false;
  animate.mockReset().mockReturnValue({ onfinish: null, cancel: vi.fn() });
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate;
  Element.prototype.getClientRects = function () { return [{}] as unknown as DOMRectList; };
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') ? reduce : q.includes('767px'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
  document.head.appendChild(sheet);
  document.body.setAttribute('data-theme-skin', 'mizu');
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const top = document.querySelector('[data-reader-scroll]')?.scrollTop ?? 0;
    if (this.matches('[data-reader-subject] h2')) return box(130 - top, 56);
    if (this.matches('[data-viewer-top-toolbar]')) return box(0, 68);
    if (this.matches('[data-kito-message-start]')) return box(start - top, 110);
    if (this.matches('[data-reader-scroll]')) return box(0, 800);
    if (this.matches('[data-reader-scroll] > :first-child')) return box(-top, contentBottom);
    if (this.matches('[data-reader-toolbar-title]')) return box(62, 48);
    return box(0, 0);
  };
});

afterEach(() => {
  vi.useRealTimers();
  Element.prototype.getBoundingClientRect = realRect;
  Element.prototype.getClientRects = realRects;
  delete (Element.prototype as unknown as Record<string, unknown>).animate;
  sheet.remove();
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

const rest = (scroll: HTMLElement, at: number) => act(() => {
  scroll.scrollTop = at;
  scroll.dispatchEvent(new Event('scroll'));
  if ('onscrollend' in scroll) scroll.dispatchEvent(new Event('scrollend'));
  vi.advanceTimersByTime(200);
});
const reader = (container: HTMLElement) => container.querySelector('[data-reader-scroll]') as HTMLElement;

describe('kitomail: the line above a message comes to rest at the head\'s line (r7w, Mizu)', () => {
  it('swings the last few pixels into place, from below and from above', () => {
    const { container, restore } = renderReader();
    try {
      const scroll = reader(container);
      rest(scroll, 106);
      expect(scroll.scrollTop).toBe(120);
      expect(animate.mock.calls[0][0][0].transform).toBe('translateY(14.00px)');
      expect(animate.mock.contexts[0]).toBe(scroll.firstElementChild);
      act(() => { (animate.mock.results[0].value as Animation).onfinish?.call(null as never, null as never); });
      rest(scroll, 130);
      expect(scroll.scrollTop).toBe(120);
      expect(animate.mock.calls[1][0][0].transform).toBe('translateY(-10.00px)');
    } finally {
      restore();
    }
  });

  it('leaves the message where it stopped further away, and in place', () => {
    const { container, restore } = renderReader();
    try {
      for (const at of [95, 145, 300, 120]) {
        rest(reader(container), at);
        expect(reader(container).scrollTop).toBe(at);
      }
      expect(animate).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it('only goes there when less motion is asked for', () => {
    reduce = true;
    const { container, restore } = renderReader();
    try {
      rest(reader(container), 106);
      expect(reader(container).scrollTop).toBe(120);
      expect(animate).not.toHaveBeenCalled();
    } finally {
      restore();
    }
  });

  it('tells the bar below that this is no scrolling by hand', () => {
    const { container, restore } = renderReader();
    try {
      const scroll = reader(container);
      act(() => {
        scroll.scrollTop = 130;
        scroll.dispatchEvent(new Event('scroll'));
        if ('onscrollend' in scroll) scroll.dispatchEvent(new Event('scrollend'));
        else vi.advanceTimersByTime(140);
      });
      expect(scroll.hasAttribute('data-kito-line-moving')).toBe(true);
      act(() => { vi.advanceTimersByTime(100); });
      expect(scroll.hasAttribute('data-kito-line-moving')).toBe(false);
    } finally {
      restore();
    }
  });

  it('gives the page the pixels it is short of the line in place', () => {
    contentBottom = 905;
    maxScroll = 105;
    const { container, restore } = renderReader();
    try {
      expect(container.querySelector<HTMLElement>('[data-kito-line-room]')!.style.height).toBe('15px');
    } finally {
      restore();
    }
  });

  it('adds nothing to a page that ends further off, and nothing at all in another design', () => {
    contentBottom = 880;
    maxScroll = 80;
    const { container, restore, unmount } = renderReader();
    try {
      expect(container.querySelector<HTMLElement>('[data-kito-line-room]')!.style.height).toBe('0px');
      unmount();
      document.body.setAttribute('data-theme-skin', 'kitomail');
      const other = renderReader();
      expect(other.container.querySelector('[data-kito-line-room]')).toBeNull();
      other.restore();
    } finally {
      restore();
    }
  });
});
