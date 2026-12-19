import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (Nachtrag Kontakte, 12.12.2026): on the phone the list wears Mail's head pill
// (☰, search, ⋮ with Advanced filters, avatar), a long press selects as in Mail with the
// actions floating at the bottom, the filters are a sheet, and an open contact has its own
// head (← ✏ ⋮), two pills and its data in cards.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

const { ContactList } = await import('../contact-list');
const { ContactDetail } = await import('../contact-detail');

const contact = (id: string, given: string, extra: Partial<ContactCard> = {}): ContactCard => ({
  id,
  addressBookIds: {},
  name: { components: [{ kind: 'given', value: given }], isOrdered: true },
  ...extra,
});

const anna = contact('1', 'Anna', { emails: { e0: { address: 'anna@example.com' } } });
const ben = contact('2', 'Ben', { emails: { e0: { address: 'ben@example.com' } } });

const listProps = () => ({
  contacts: [anna, ben],
  selectedContactId: null,
  searchQuery: '',
  onSearchChange: vi.fn(),
  onSelectContact: vi.fn(),
  onCreateNew: vi.fn(),
  selectedContactIds: new Set<string>(),
  onToggleSelection: vi.fn(),
  onSelectRangeContacts: vi.fn(),
  onSelectAll: vi.fn(),
  onClearSelection: vi.fn(),
  onBulkDelete: vi.fn(),
  onBulkAddToGroup: vi.fn(),
  onBulkExport: vi.fn(),
  onBulkMerge: vi.fn(),
  onBulkCompose: vi.fn(),
  onMoveContacts: vi.fn(),
  onEditContact: vi.fn(),
  onDeleteContact: vi.fn(),
  onAddContactToGroup: vi.fn(),
  onMenuClick: vi.fn(),
});

describe('contact list on the phone', () => {
  it('has Mail\'s pill: no select box, no filter button, the search opens in the pill', () => {
    const props = listProps();
    render(<ContactList {...props} />);
    const head = document.querySelector('header[data-mobile-mail-header]')!;
    expect(head).not.toBeNull();
    expect(within(head as HTMLElement).queryByRole('checkbox')).toBeNull();
    expect(within(head as HTMLElement).queryByLabelText('filters.toggle')).toBeNull();
    fireEvent.click(within(head as HTMLElement).getByRole('button', { name: 'search_placeholder' }));
    const field = screen.getByTestId('kito-contact-search');
    fireEvent.change(field, { target: { value: 'an' } });
    expect(props.onSearchChange).toHaveBeenLastCalledWith('an');
    // ← leaves the search and empties it.
    fireEvent.click(document.querySelector('[data-kito-search-back]')!);
    expect(props.onSearchChange).toHaveBeenLastCalledWith('');
    expect(screen.queryByTestId('kito-contact-search')).toBeNull();
  });

  it('selects with a tap while selecting, shows Mail\'s selection head and the floating bar without export', () => {
    const props = listProps();
    render(<ContactList {...props} selectedContactIds={new Set(['1'])} />);
    expect(document.querySelector('[data-kito-select-head]')).toHaveTextContent('bulk.selected');
    const bar = screen.getByTestId('kito-contact-select-bar');
    for (const name of ['context_menu.send_email', 'bulk.add_to_group', 'address_books.move_to', 'bulk.delete', 'detail.more_actions']) {
      expect(within(bar).getByRole('button', { name })).toBeInTheDocument();
    }
    expect(within(bar).queryByRole('button', { name: 'bulk.export' })).toBeNull();
    fireEvent.click(screen.getByText('Ben'));
    expect(props.onToggleSelection).toHaveBeenCalledWith('2');
    expect(props.onSelectContact).not.toHaveBeenCalled();
    // The marked row: the avatar is the check mark, as in Mail.
    expect(document.querySelector('[data-contact-id="1"]')).toHaveAttribute('data-checked');
    expect(document.querySelector('[data-contact-id="1"] [role="checkbox"]')).toHaveAttribute('aria-checked', 'true');
  });

  it('a long press selects instead of opening the menu', () => {
    vi.useFakeTimers();
    const props = listProps();
    render(<ContactList {...props} />);
    const row = document.querySelector('[data-contact-id="2"]')!;
    fireEvent.touchStart(row, { touches: [{ clientX: 10, clientY: 10 }] });
    vi.advanceTimersByTime(600);
    fireEvent.touchEnd(row);
    vi.useRealTimers();
    expect(props.onToggleSelection).toHaveBeenCalledWith('2');
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('opens the filters as a sheet from the ⋮, with birthday and without company or job title', () => {
    render(<ContactList {...listProps()} phoneMenuItems={() => null} />);
    fireEvent.click(screen.getByRole('button', { name: /more|weitere|options/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'filters.title' }));
    const sheet = screen.getByTestId('kito-contact-filters');
    expect(within(sheet).getByTestId('kito-contact-filter-birthday')).toBeInTheDocument();
    expect(within(sheet).getByTestId('kito-contact-filter-location')).toBeInTheDocument();
    expect(within(sheet).queryByLabelText('filters.organization')).toBeNull();
    expect(within(sheet).queryByLabelText('filters.job_title')).toBeNull();
    fireEvent.click(within(sheet).getByRole('switch', { name: 'filters.has_email' }));
    expect(screen.getByText('Anna')).toBeInTheDocument();
  });
});

describe('contact view on the phone', () => {
  const lena = contact('9', 'Lena', {
    emails: { a: { address: 'anna@example.org', contexts: { private: true } }, b: { address: 'p@example.com', contexts: { work: true } } },
    phones: { p: { number: '+49 170 1234567', features: { cell: true } } },
    notes: { n: { note: 'Hallo' } },
    organizations: { o: { name: 'Acme' } },
  });

  it('has its own head, no pills, the data with copy buttons, and no other sections (r4d)', () => {
    const onBack = vi.fn();
    render(<ContactDetail contact={lena} onEdit={vi.fn()} onDelete={vi.fn()} onCompose={vi.fn()} onComposeAddress={vi.fn()} onBack={onBack} backLabel="back_to_contacts" isMobile />);
    fireEvent.click(screen.getByRole('button', { name: 'back_to_contacts' }));
    expect(onBack).toHaveBeenCalled();
    expect(screen.getByTestId('kito-contact-edit')).toBeInTheDocument();
    // r4d (13.12.2026): no "Send email" / "Call" - a tap on the address or number does it.
    expect(screen.queryByTestId('kito-contact-write')).toBeNull();
    expect(screen.queryByTestId('kito-contact-call')).toBeNull();
    const data = screen.getByTestId('kito-contact-data');
    expect(within(data).getAllByRole('button', { name: 'detail.copy_email' })).toHaveLength(2);
    // Buttons, not links: "Underline links" would mark the whole card (12.12.2026).
    expect(within(data).queryByRole('link')).toBeNull();
    expect(within(data).getByRole('button', { name: /\+49 170 1234567/ })).toBeInTheDocument();
    expect(screen.getByTestId('kito-contact-notes')).toHaveTextContent('Hallo');
    expect(screen.queryByText('detail.section_work')).toBeNull();
    // The company stands small below the name.
    expect(screen.getByTestId('kito-contact-org')).toHaveTextContent('Acme');
  });

  it('writes to the address tapped (r4d)', () => {
    const onComposeAddress = vi.fn();
    render(<ContactDetail contact={lena} onEdit={vi.fn()} onDelete={vi.fn()} onComposeAddress={onComposeAddress} isMobile />);
    fireEvent.click(within(screen.getByTestId('kito-contact-data')).getByText('p@example.com'));
    expect(onComposeAddress).toHaveBeenCalledWith('p@example.com');
  });

  it('shows "Online" and the birthday as rows when filled in (r4d)', () => {
    const anna = contact('5', 'Anna', {
      onlineServices: { s: { uri: 'https://anna.example', service: 'Website' } },
      anniversaries: { a: { kind: 'birth', date: '1980-03-12' }, w: { kind: 'wedding', date: '2010-06-01' } },
    });
    render(<ContactDetail contact={anna} onEdit={vi.fn()} onDelete={vi.fn()} isMobile />);
    const data = screen.getByTestId('kito-contact-data');
    expect(within(data).getByText('Website')).toBeInTheDocument();
    const link = within(data).getByRole('link');
    expect(link).toHaveAttribute('href', 'https://anna.example');
    expect(within(data).getByText('detail.anniversary_birth')).toBeInTheDocument();
    expect(within(data).queryByText('detail.anniversary_wedding')).toBeNull();
    expect(within(data).queryByRole('button', { name: 'detail.anniversary_birth' })).toBeNull(); // no copy button
  });

  it('folds the card as the data scrolls: photo to the left, name and company beside it', async () => {
    const { kitoFoldOnScroll } = await import('../contact-detail');
    render(<ContactDetail contact={lena} onEdit={vi.fn()} onDelete={vi.fn()} onComposeAddress={vi.fn()} isMobile />);
    const view = screen.getByTestId('kito-contact-view');
    // The head is outside the scrolling window, so it never moves.
    const scroller = view.querySelector<HTMLElement>('[data-kito-cv-scroll]')!;
    expect(scroller.querySelector('[data-kito-cv-head]')).toBeNull();
    const sticky = scroller.querySelector<HTMLElement>('[data-kito-cv-sticky]')!;
    const card = scroller.querySelector<HTMLElement>('[data-kito-cv-card]')!;
    const avatar = scroller.querySelector<HTMLElement>('[data-kito-cv-avatar]')!;
    const name = scroller.querySelector<HTMLElement>('[data-kito-cv-name]')!;
    const tail = scroller.querySelector<HTMLElement>('[data-kito-cv-tail]')!;
    // jsdom has no layout: give the open card and the window their sizes.
    const size = (el: HTMLElement, key: string, value: number) => Object.defineProperty(el, key, { configurable: true, get: () => value });
    size(card, 'offsetHeight', 210); size(card, 'clientWidth', 361);
    size(avatar, 'offsetLeft', 136); size(avatar, 'offsetTop', 16);
    size(name, 'offsetLeft', 120); size(name, 'offsetTop', 116); size(name, 'offsetHeight', 29);
    size(scroller, 'clientHeight', 600); size(scroller, 'scrollHeight', 520);
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => { cb(0); return 0; });
    vi.stubGlobal('CSS', { supports: () => false });
    const stop = kitoFoldOnScroll(scroller);
    expect(sticky.style.top).toBe('-122px');
    expect(scroller.style.getPropertyValue('--kito-cv-d')).toBe('122px');
    expect(scroller.style.getPropertyValue('--kito-cv-av-x')).toBe('-120px');
    expect(scroller.style.getPropertyValue('--kito-cv-av-y')).toBe('122px');
    expect(scroller.querySelectorAll('[data-kito-cv-snap]')).toHaveLength(2);
    // A short contact: room at the end so the fold completes (600 + 122 - 520).
    expect(tail.style.height).toBe('202px');
    // Without scroll-driven animations (jsdom), the scroll event moves them.
    scroller.scrollTop = 122;
    scroller.dispatchEvent(new Event('scroll'));
    expect(avatar.style.transform).toContain('scale(0.636');
    // r4f (13.12.2026): the company stays and moves with the name, beside the photo.
    const org = scroller.querySelector<HTMLElement>('[data-kito-cv-org]')!;
    expect(org).toHaveTextContent('Acme');
    expect(org.style.opacity).toBe('');
    expect(org.style.transform).toContain('translate(');
    expect(scroller.style.getPropertyValue('--kito-cv-og-x')).not.toBe('');
    scroller.scrollTop = 0;
    scroller.dispatchEvent(new Event('scroll'));
    expect(avatar.style.transform).toBe('');
    expect(org.style.transform).toBe('');
    stop();
    vi.unstubAllGlobals();
  });

  it('read-only: no ✏', () => {
    render(<ContactDetail contact={lena} onEdit={vi.fn()} onDelete={vi.fn()} readOnly isMobile />);
    expect(screen.queryByTestId('kito-contact-edit')).toBeNull();
  });
});

describe('contact list on the phone (r4d)', () => {
  it('puts the letter in a column beside the rows and marks the open contact on its row', () => {
    const scrolled: Element[] = [];
    const orig = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this); };
    try {
      render(<ContactList {...listProps()} selectedContactId="2" />);
      const groups = document.querySelectorAll('[data-kito-contact-group]');
      expect(groups).toHaveLength(2);
      expect(groups[0].querySelector('[data-kito-contact-letter]')).toHaveTextContent('A');
      expect(groups[1].querySelector('[data-kito-contact-letter]')).toHaveTextContent('B');
      const ben = document.querySelector('[data-contact-id="2"]')!;
      expect(ben.hasAttribute('data-kito-active')).toBe(true);
      expect(ben.className).not.toContain('bg-selection');
      expect(document.querySelector('[data-contact-id="1"]')!.hasAttribute('data-kito-active')).toBe(false);
      // r4g: only the list scrolls to the open contact - scrollIntoView moved the page too.
      expect(scrolled).toHaveLength(0);
    } finally {
      Element.prototype.scrollIntoView = orig;
    }
  });
});
