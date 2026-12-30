import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (r7u, 24.12.2026, variant B): "Send email" and "Call" above an open contact's data on
// the phone. Each shows only when there is something for it; with several addresses or numbers it
// asks which, in a sheet.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { ContactDetail } = await import('../contact-detail');

const MAIL = { a: { address: 'lena@example.org', contexts: { private: true } } };
const MAILS = { ...MAIL, b: { address: 'l@example.com', contexts: { work: true } } };
const PHONE = { p: { number: '+49 170 1234567', features: { cell: true } } };
const PHONES = { ...PHONE, q: { number: '+49 30 555', contexts: { work: true } } };

const show = (extra: Partial<ContactCard>, props: Partial<React.ComponentProps<typeof ContactDetail>> = {}) => {
  const onComposeAddress = vi.fn();
  const contact: ContactCard = { id: '9', addressBookIds: {}, name: { components: [{ kind: 'given', value: 'Lena' }], isOrdered: true }, ...extra };
  render(<ContactDetail contact={contact} onEdit={vi.fn()} onDelete={vi.fn()} onComposeAddress={onComposeAddress} isMobile {...props} />);
  return onComposeAddress;
};
const write = () => screen.queryByTestId('kito-contact-write');
const callButton = () => screen.queryByTestId('kito-contact-call');

describe('the buttons above a contact\'s data (r7u)', () => {
  const real = window.location;
  let href = '';
  beforeEach(() => {
    href = '';
    Object.defineProperty(window, 'location', { configurable: true, value: { ...real, get href() { return href; }, set href(v: string) { href = v; } } });
  });
  afterEach(() => { Object.defineProperty(window, 'location', { configurable: true, value: real }); });

  it('one address, one number: both, and each goes straight there', () => {
    const compose = show({ emails: MAIL, phones: PHONE });
    expect(write()).toHaveTextContent('detail.compose_email');
    expect(callButton()).toHaveTextContent('context_menu.call');
    fireEvent.click(write()!);
    expect(compose).toHaveBeenCalledWith('lena@example.org');
    fireEvent.click(callButton()!);
    expect(href).toBe('tel:+491701234567');
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows only what is filled in, and nothing without either', () => {
    show({ emails: MAIL });
    expect(write()).not.toBeNull();
    expect(callButton()).toBeNull();
  });

  it('a number alone: only "Call"', () => {
    show({ phones: PHONE });
    expect(write()).toBeNull();
    expect(callButton()).not.toBeNull();
  });

  it('neither: no buttons and no gap for them', () => {
    show({ emails: { a: { address: ' ' } }, notes: { n: { note: 'Hallo' } } });
    expect(document.querySelector('[data-kito-cv-actions]')).toBeNull();
  });

  it('nowhere to write from: no "Send email"', () => {
    show({ emails: MAIL, phones: PHONE }, { onComposeAddress: undefined });
    expect(write()).toBeNull();
    expect(callButton()).not.toBeNull();
  });

  it('several addresses: asks which one', () => {
    const compose = show({ emails: MAILS, phones: PHONE });
    fireEvent.click(write()!);
    expect(compose).not.toHaveBeenCalled();
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent('l@example.com');
    fireEvent.click(items[1]);
    expect(compose).toHaveBeenCalledExactlyOnceWith('l@example.com');
  });

  it('several numbers: asks which one, with its kind', () => {
    show({ emails: MAIL, phones: PHONES });
    fireEvent.click(callButton()!);
    expect(href).toBe('');
    const items = within(screen.getByRole('menu')).getAllByRole('menuitem');
    expect(items).toHaveLength(2);
    expect(items[0].querySelector('[data-menu-label]')).toHaveTextContent('+49 170 1234567');
    expect(items[0].textContent).not.toBe('+49 170 1234567');
    fireEvent.click(items[1]);
    expect(href).toBe('tel:+4930555');
  });

  it('hides the head behind "which address" and behind the ⋮, and brings it back (r7v)', () => {
    show({ emails: MAILS });
    const view = screen.getByTestId('kito-contact-view');
    expect(view).not.toHaveAttribute('data-kito-cv-covered');
    fireEvent.click(write()!);
    expect(view).toHaveAttribute('data-kito-cv-covered');
    fireEvent.click(within(screen.getByRole('menu')).getAllByRole('menuitem')[0]);
    expect(view).not.toHaveAttribute('data-kito-cv-covered');
    fireEvent.click(screen.getByRole('button', { name: 'detail.more_actions' }));
    expect(view).toHaveAttribute('data-kito-cv-covered');
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(view).not.toHaveAttribute('data-kito-cv-covered');
  });
});
