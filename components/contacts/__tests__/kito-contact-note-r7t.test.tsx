import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (r7s, r7t, 24.12.2026): a contact's note is written right in the contact view on the
// phone and saves by itself, or - without `--kito-note-inline: 1` in kitomail.css - a tap on it
// opens the form at the notes; the navigation below the contact goes and comes with its scrolling.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { ContactDetail } = await import('../contact-detail');
const { ContactForm } = await import('../contact-form');
const { KITO_NOTE_REST_MS } = await import('../kito-contact-note');
const { kitoBarFor } = await import('@/components/providers/kito-read-bars');

const lena = (notes?: ContactCard['notes']): ContactCard => ({
  id: 'c1',
  addressBookIds: {},
  name: { components: [{ kind: 'given', value: 'Lena' }], isOrdered: true },
  ...(notes ? { notes } : {}),
});

const show = (contact: ContactCard, props: Partial<Parameters<typeof ContactDetail>[0]> = {}) =>
  render(<ContactDetail contact={contact} onEdit={vi.fn()} onDelete={vi.fn()} isMobile {...props} />);
const field = () => screen.getByRole<HTMLDivElement>('textbox', { name: 'detail.notes' });
const type = (text: string) => { field().textContent = text; fireEvent.input(field()); };
const inline = (on: boolean) => document.documentElement.style.setProperty('--kito-note-inline', on ? '1' : '0');

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); inline(true); });
afterEach(() => { vi.useRealTimers(); });

describe('the note in the contact view', () => {
  it('is there to write in without a note yet, and saves when it is left', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    show(lena(), { onSaveNote });
    expect(field()).toHaveAttribute('data-placeholder', 'form.note_placeholder');
    type('Ruft lieber abends an');
    fireEvent.blur(field());
    await waitFor(() => expect(onSaveNote).toHaveBeenCalledWith('c1', 'Ruft lieber abends an'));
    // Nothing new: nothing sent.
    fireEvent.blur(field());
    await act(async () => {});
    expect(onSaveNote).toHaveBeenCalledTimes(1);
  });

  it('only looked at, it saves nothing', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    const { unmount } = show(lena({ n0: { note: 'Hallo\n' } }), { onSaveNote });
    fireEvent.focus(field());
    fireEvent.blur(field());
    unmount();
    await act(async () => {});
    expect(onSaveNote).not.toHaveBeenCalled();
  });

  it('saves after a rest while typing, and what is left when the contact closes', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    const { unmount } = show(lena(), { onSaveNote });
    type('eins');
    expect(onSaveNote).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(KITO_NOTE_REST_MS + 10); });
    expect(onSaveNote).toHaveBeenLastCalledWith('c1', 'eins');
    type('eins zwei');
    unmount();
    await act(async () => {});
    expect(onSaveNote).toHaveBeenLastCalledWith('c1', 'eins zwei');
  });

  it('saves when the app goes to the background', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    show(lena(), { onSaveNote });
    type('unterwegs');
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {});
    expect(onSaveNote).toHaveBeenCalledWith('c1', 'unterwegs');
    state.mockRestore();
  });

  it('keeps the text when saving fails, and tries again', async () => {
    const onSaveNote = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(true);
    show(lena(), { onSaveNote });
    type('bleibt');
    for (let i = 1; i <= 3; i++) {
      fireEvent.blur(field());
      await act(async () => {});
      expect(onSaveNote).toHaveBeenCalledTimes(i);
      expect(field().textContent).toBe('bleibt');
    }
  });

  it('sends one text at a time, the newest last', async () => {
    let done: ((ok: boolean) => void) | undefined;
    const onSaveNote = vi.fn().mockImplementationOnce(() => new Promise<boolean>((r) => { done = r; })).mockResolvedValue(true);
    show(lena(), { onSaveNote });
    type('alt');
    fireEvent.blur(field());
    type('neu');
    fireEvent.blur(field());
    await act(async () => {});
    expect(onSaveNote).toHaveBeenCalledTimes(1);
    await act(async () => { done!(true); });
    expect(onSaveNote.mock.calls.map((c) => c[1])).toEqual(['alt', 'neu']);
  });

  it('shows a change from elsewhere, but not over something typed here', () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    const props = { onEdit: vi.fn(), onDelete: vi.fn(), isMobile: true, onSaveNote };
    const { rerender } = render(<ContactDetail contact={lena({ n0: { note: 'a' } })} {...props} />);
    rerender(<ContactDetail contact={lena({ n0: { note: 'b' } })} {...props} />);
    expect(field().textContent).toBe('b');
    type('b hier');
    rerender(<ContactDetail contact={lena({ n0: { note: 'c' } })} {...props} />);
    expect(field().textContent).toBe('b hier');
  });

  it('opens the form only once the note is saved', async () => {
    const order: string[] = [];
    const onSaveNote = vi.fn(async () => { order.push('saved'); return true; });
    show(lena(), { onSaveNote, onEdit: () => order.push('form') });
    type('x');
    fireEvent.click(screen.getByTestId('kito-contact-edit'));
    await act(async () => {});
    expect(order).toEqual(['saved', 'form']);
  });

  it('writes the first note and shows further ones as they are', () => {
    show(lena({ n0: { note: 'erste' }, n1: { note: 'zweite' } }), { onSaveNote: vi.fn() });
    expect(field().textContent).toBe('erste');
    expect(screen.getByText('zweite')).toBeInTheDocument();
  });

  it('emptied, it shows the placeholder again and saves the empty note', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    show(lena({ n0: { note: 'weg damit' } }), { onSaveNote });
    field().innerHTML = '<br>';
    fireEvent.input(field());
    expect(field().childNodes).toHaveLength(0);
    fireEvent.blur(field());
    await act(async () => {});
    expect(onSaveNote).toHaveBeenCalledWith('c1', '');
  });

  it('read-only: text, and no empty card', () => {
    const { unmount } = show(lena({ n0: { note: 'nur lesen' } }), { onSaveNote: vi.fn(), readOnly: true });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText('nur lesen')).toBeInTheDocument();
    unmount();
    show(lena(), { onSaveNote: vi.fn(), readOnly: true });
    expect(screen.queryByTestId('kito-contact-notes')).toBeNull();
  });
});

describe('without writing in the contact view (kitomail.css), a tap opens the form at the notes', () => {
  beforeEach(() => inline(false));

  it('shows text; a tap or Enter opens the form at the notes', () => {
    const onEditNote = vi.fn();
    show(lena({ n0: { note: 'Hallo' } }), { onSaveNote: vi.fn(), onEditNote });
    expect(screen.queryByRole('textbox')).toBeNull();
    const note = within(screen.getByTestId('kito-contact-notes')).getByRole('button');
    expect(note).toHaveTextContent('Hallo');
    fireEvent.click(note);
    fireEvent.keyDown(note, { key: 'Enter' });
    expect(onEditNote).toHaveBeenCalledTimes(2);
  });

  it('no note: no card; read-only: no button', () => {
    const { unmount } = show(lena(), { onSaveNote: vi.fn(), onEditNote: vi.fn() });
    expect(screen.queryByTestId('kito-contact-notes')).toBeNull();
    unmount();
    show(lena({ n0: { note: 'nur lesen' } }), { onEditNote: vi.fn(), readOnly: true });
    expect(within(screen.getByTestId('kito-contact-notes')).queryByRole('button')).toBeNull();
  });
});

describe('the form over an open contact', () => {
  it('marks the contact view behind it, so its head goes', () => {
    show(lena(), { covered: true });
    expect(screen.getByTestId('kito-contact-view')).toHaveAttribute('data-kito-cv-covered');
  });

  it('opens at the notes: unfolded, also without a note', () => {
    const props = { contact: lena(), onSave: vi.fn(), onCancel: vi.fn() };
    const { unmount } = render(<ContactForm {...props} />);
    expect(screen.getByTestId('kito-contact-note-toggle')).toHaveAttribute('aria-expanded', 'false');
    unmount();
    render(<ContactForm {...props} openAt="note" />);
    expect(screen.getByTestId('kito-contact-note-toggle')).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('the navigation below an open contact', () => {
  it('goes with the contact\'s scrolling, if it is on screen', () => {
    document.body.innerHTML = '<div data-kito-cv-page=""></div><nav data-mobile-navigation=""></nav>';
    const page = document.querySelector<HTMLElement>('[data-kito-cv-page]')!;
    const nav = document.querySelector<HTMLElement>('nav')!;
    expect(kitoBarFor(page)).toBeNull();
    nav.getClientRects = () => [{}] as unknown as DOMRectList;
    expect(kitoBarFor(page)).toBe(nav);
    document.body.innerHTML = '';
  });
});
