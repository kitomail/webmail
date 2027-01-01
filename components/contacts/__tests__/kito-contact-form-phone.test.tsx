import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (Style Guide "Neuer Kontakt", 03./12.12.2026): on the phone the form is a sheet:
// head card with photo, Person/Organization and the names; one card with phone, email,
// address and notes; the address book last. Hidden fields keep their values.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
  isKitoPhone: () => true,
}));

const { ContactForm } = await import('../contact-form');

const save = () => fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);

describe('Neuer Kontakt on the phone', () => {
  it('shows only the Style Guide fields', () => {
    render(<ContactForm onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByTestId('kito-contact-form')).toBeInTheDocument();
    expect(screen.getByText('create_title')).toBeInTheDocument();
    // r4d (13.12.2026): no Person/Organization switch; the company below the surname.
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.getByPlaceholderText('given_name')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('surname')).toBeInTheDocument();
    expect(screen.getByTestId('kito-contact-org')).toHaveAttribute('placeholder', 'organization_placeholder');
    for (const hidden of ['prefix_placeholder', 'suffix_placeholder', 'middle_name', 'nickname_placeholder', 'categories_placeholder']) {
      expect(screen.queryByPlaceholderText(hidden)).toBeNull();
    }
    expect(screen.queryByText('anniversaries')).toBeNull();
    expect(screen.queryByText('save')).toBeNull(); // no Cancel/Save footer
    expect(screen.getByTestId('kito-contact-address-toggle')).toHaveAttribute('aria-expanded', 'false');
  });

  it('adds an empty row after each typed number and saves without the empty one', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ContactForm onSave={onSave} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('given_name'), { target: { value: 'Lena' } });
    fireEvent.change(screen.getByTestId('kito-contact-phone-0'), { target: { value: '+49 170 1234567' } });
    expect(screen.getByTestId('kito-contact-phone-1')).toHaveValue('');
    fireEvent.change(screen.getByTestId('kito-contact-email-0'), { target: { value: 'anna@example.org' } });
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const data = onSave.mock.calls[0][0] as Partial<ContactCard>;
    expect(Object.values(data.phones ?? {}).map((p) => p.number)).toEqual(['+49 170 1234567']);
    expect(Object.values(data.emails ?? {}).map((e) => e.address)).toEqual(['anna@example.org']);
  });

  it('picks the phone type on its own page in the sheet', () => {
    render(<ContactForm onSave={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'phone_type: phone_cell' }));
    expect(screen.getByTestId('kito-contact-type-page')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'phone_fax' }));
    expect(screen.getByRole('button', { name: 'phone_type: phone_fax' })).toBeInTheDocument();
  });

  it('keeps hidden values of an existing contact when saving', async () => {
    const contact: ContactCard = {
      id: 'c1',
      addressBookIds: {},
      name: { components: [{ kind: 'title', value: 'Dr.' }, { kind: 'given', value: 'Ann' }, { kind: 'surname', value: 'Lee' }], isOrdered: true },
      nicknames: { k0: { name: 'Annie' } },
      keywords: { Family: true },
      anniversaries: { a0: { kind: 'birth', date: { '@type': 'PartialDate', year: 1990, month: 5, day: 4 } } },
      organizations: { o0: { name: 'Acme' } },
    } as unknown as ContactCard;
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ContactForm contact={contact} onSave={onSave} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('surname'), { target: { value: 'Lee-Smith' } });
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const data = onSave.mock.calls[0][0] as Partial<ContactCard>;
    const comps = data.name?.components ?? [];
    expect(comps.find((c) => c.kind === 'title')?.value).toBe('Dr.');
    expect(comps.find((c) => c.kind === 'surname')?.value).toBe('Lee-Smith');
    // An edit sends only what changed: the hidden fields are not touched (not sent, so not cleared).
    for (const key of ['nicknames', 'keywords', 'anniversaries', 'organizations'] as const) {
      expect(key in data).toBe(false);
    }
  });

  it('opens the address with its rows, the address book last as a page in the sheet', () => {
    render(<ContactForm onSave={vi.fn()} onCancel={vi.fn()} addressBooks={[
      { id: 'b1', name: 'Kontakte' }, { id: 'b2', name: 'Arbeit' },
    ] as never} />);
    fireEvent.click(screen.getByTestId('kito-contact-address-toggle'));
    for (const p of ['street', 'postcode', 'city', 'country']) expect(screen.getByPlaceholderText(p)).toBeInTheDocument();
    const cards = document.querySelectorAll('[data-kito-card]');
    const book = cards[cards.length - 1].querySelector<HTMLElement>('[data-testid="kito-contact-book"]')!;
    expect(book.tagName).toBe('BUTTON');
    fireEvent.click(book);
    expect(screen.getByTestId('kito-contact-type-page')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Arbeit' }));
    expect(screen.getByTestId('kito-contact-book')).toHaveTextContent('Arbeit');
  });

  it('a new email row is "Private" and the form cannot slide sideways', () => {
    render(<ContactForm onSave={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'context_label: context_private' })).toBeInTheDocument();
    expect(document.querySelector('[data-kito-contact-form]')!.className).toContain('min-w-0');
  });

  it('r4d: the next new email row is "Work" once a private address is typed', () => {
    render(<ContactForm onSave={vi.fn()} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByTestId('kito-contact-email-0'), { target: { value: 'anna@example.org' } });
    expect(screen.getByRole('button', { name: 'context_label: context_private' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'context_label: context_work' })).toBeInTheDocument();
  });

  it('r4d: saves company, "Online" rows and the birthday', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ContactForm onSave={onSave} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('given_name'), { target: { value: 'Lena' } });
    fireEvent.change(screen.getByTestId('kito-contact-org'), { target: { value: 'Muster GmbH' } });
    const online = screen.getByTestId('kito-contact-online-toggle');
    expect(online).toHaveTextContent('kito_online');
    expect(online).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(online);
    fireEvent.change(screen.getByPlaceholderText('service_placeholder'), { target: { value: 'Website' } });
    fireEvent.change(screen.getByTestId('kito-contact-online-0'), { target: { value: 'https://example.org' } });
    expect(screen.getByTestId('kito-contact-online-1')).toHaveValue('');
    fireEvent.change(screen.getByTestId('kito-contact-birthday'), { target: { value: '1980-03-12' } });
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const data = onSave.mock.calls[0][0] as Partial<ContactCard>;
    expect(Object.values(data.organizations ?? {})[0]?.name).toBe('Muster GmbH');
    expect(data.kind).not.toBe('org');
    const svc = Object.values(data.onlineServices ?? {});
    expect(svc).toHaveLength(1);
    expect(svc[0]).toMatchObject({ uri: 'https://example.org', service: 'Website' });
    const ann = Object.values(data.anniversaries ?? {});
    expect(ann).toHaveLength(1);
    expect(ann[0].kind).toBe('birth');
  });

  it('r4d: an organization card keeps its kind', async () => {
    const org = { id: 'o1', addressBookIds: {}, kind: 'org', name: { full: 'Acme' }, organizations: { o0: { name: 'Acme' } } } as unknown as ContactCard;
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ContactForm contact={org} onSave={onSave} onCancel={vi.fn()} />);
    expect(screen.getByTestId('kito-contact-org')).toHaveValue('Acme');
    fireEvent.change(screen.getByTestId('kito-contact-email-0'), { target: { value: 'info@acme.example' } });
    save();
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    const data = onSave.mock.calls[0][0] as Partial<ContactCard>;
    expect(data.kind === undefined || data.kind === 'org').toBe(true);
  });

  it('groups a phone number while it is typed', async () => {
    render(<ContactForm onSave={vi.fn()} onCancel={vi.fn()} />);
    await act(async () => { await import('libphonenumber-js/min'); await new Promise((r) => setTimeout(r, 0)); });
    const field = screen.getByTestId('kito-contact-phone-0') as HTMLInputElement;
    fireEvent.change(field, { target: { value: '+491749938' } });
    expect(screen.getByTestId('kito-contact-phone-0')).toHaveValue('+49 174 9938');
  });
});
