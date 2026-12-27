import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { contactToWire } from '@/lib/jmap/contact-wire';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (r8i): a birthday can be changed and taken out again on the iPhone too.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { ContactForm } = await import('../contact-form');

const card = (anniversaries: unknown) => ({ id: 'c1', addressBookIds: { b: true }, name: { full: 'Lena', components: [{ kind: 'given', value: 'Lena' }] }, anniversaries }) as unknown as ContactCard;
const birth = (year: number | undefined, month: number, day?: number) => ({ '@type': 'Anniversary', kind: 'birth', date: { '@type': 'PartialDate', ...(year ? { year } : {}), month, ...(day ? { day } : {}) } });
const save = () => fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
/** What the iPhone's "Reset" does: back to the field's default value. */
const reset = (input: HTMLElement) => fireEvent.change(input, { target: { value: (input as HTMLInputElement).defaultValue } });

function open(anniversaries: unknown) {
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<ContactForm contact={card(anniversaries)} onSave={onSave} onCancel={vi.fn()} />);
  return { onSave, saved: async () => { save(); await waitFor(() => expect(onSave).toHaveBeenCalledOnce()); return onSave.mock.calls[0][0] as Partial<ContactCard>; } };
}

describe('birthday in the phone form (r8i)', () => {
  it('"Reset" takes a stored birthday out, and the server is told so', async () => {
    const { saved } = open({ k1: birth(1980, 4, 12) });
    const field = screen.getByTestId('kito-contact-birthday');
    expect(field).toHaveValue('1980-04-12');
    reset(field);
    expect(field).toHaveValue('');
    expect(screen.getByText('anniversary_date')).toBeInTheDocument();
    const data = await saved();
    expect('anniversaries' in data).toBe(true);
    expect(contactToWire(data, 'update').anniversaries).toBeNull();
  });

  it('"Reset" still works after another date was picked', () => {
    open({ k1: birth(1980, 4, 12) });
    const field = screen.getByTestId('kito-contact-birthday');
    fireEvent.change(field, { target: { value: '1991-07-03' } });
    expect(field).toHaveValue('1991-07-03');
    reset(field);
    expect(field).toHaveValue('');
  });

  it('changes the date and keeps the entry and other days', async () => {
    const wedding = { '@type': 'Anniversary', kind: 'wedding', date: { year: 2010, month: 6, day: 5 } };
    const { saved } = open({ k1: birth(1980, 4, 12), k2: wedding });
    fireEvent.change(screen.getByTestId('kito-contact-birthday'), { target: { value: '1991-07-03' } });
    const data = await saved();
    expect(data.anniversaries).toMatchObject({ k1: { kind: 'birth', date: { year: 1991, month: 7, day: 3 } }, k2: wedding });
  });

  it('a card with two birthdays shows both; one can go', async () => {
    const { saved } = open({ k1: birth(1980, 4, 12), k2: birth(1980, 12, 4) });
    const fields = screen.getAllByTestId('kito-contact-birthday');
    expect(fields).toHaveLength(2);
    reset(fields[1]);
    const data = await saved();
    expect(Object.keys(data.anniversaries ?? {})).toEqual(['k1']);
  });

  it('a birthday without a year reads as a date', () => {
    open({ k1: birth(undefined, 4, 12) });
    expect(document.querySelector('[data-kito-contact-birthday]')?.textContent).not.toContain('--');
  });

  it('the field stays the same element while the first date is picked', () => {
    open(undefined);
    const field = screen.getByTestId('kito-contact-birthday');
    fireEvent.change(field, { target: { value: '1980-04-12' } });
    expect(screen.getByTestId('kito-contact-birthday')).toBe(field);
    fireEvent.change(field, { target: { value: '1980-04-13' } });
    expect(field).toHaveValue('1980-04-13');
  });
});
