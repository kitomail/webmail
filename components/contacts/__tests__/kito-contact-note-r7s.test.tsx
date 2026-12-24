import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContactCard } from '@/lib/jmap/types';

// kitomail (r7s, 24.12.2026): a contact's note is written right in the contact view on the
// phone and saves by itself; the navigation below the contact goes and comes with its scrolling.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));

const { ContactDetail } = await import('../contact-detail');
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
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'detail.notes' });

beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }); });
afterEach(() => { vi.useRealTimers(); });

describe('the note in the contact view', () => {
  it('is there to write in without a note yet, and saves when it is left', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    show(lena(), { onSaveNote });
    expect(field()).toHaveAttribute('placeholder', 'form.note_placeholder');
    fireEvent.change(field(), { target: { value: 'Ruft lieber abends an' } });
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
    fireEvent.change(field(), { target: { value: 'eins' } });
    expect(onSaveNote).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(KITO_NOTE_REST_MS + 10); });
    expect(onSaveNote).toHaveBeenLastCalledWith('c1', 'eins');
    fireEvent.change(field(), { target: { value: 'eins zwei' } });
    unmount();
    await act(async () => {});
    expect(onSaveNote).toHaveBeenLastCalledWith('c1', 'eins zwei');
  });

  it('saves when the app goes to the background', async () => {
    const onSaveNote = vi.fn().mockResolvedValue(true);
    show(lena(), { onSaveNote });
    fireEvent.change(field(), { target: { value: 'unterwegs' } });
    const state = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await act(async () => {});
    expect(onSaveNote).toHaveBeenCalledWith('c1', 'unterwegs');
    state.mockRestore();
  });

  it('keeps the text when saving fails, and tries again', async () => {
    const onSaveNote = vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(true);
    show(lena(), { onSaveNote });
    fireEvent.change(field(), { target: { value: 'bleibt' } });
    for (let i = 1; i <= 3; i++) {
      fireEvent.blur(field());
      await act(async () => {});
      expect(onSaveNote).toHaveBeenCalledTimes(i);
      expect(field().value).toBe('bleibt');
    }
  });

  it('sends one text at a time, the newest last', async () => {
    let done: ((ok: boolean) => void) | undefined;
    const onSaveNote = vi.fn().mockImplementationOnce(() => new Promise<boolean>((r) => { done = r; })).mockResolvedValue(true);
    show(lena(), { onSaveNote });
    fireEvent.change(field(), { target: { value: 'alt' } });
    fireEvent.blur(field());
    fireEvent.change(field(), { target: { value: 'neu' } });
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
    expect(field().value).toBe('b');
    fireEvent.change(field(), { target: { value: 'b hier' } });
    rerender(<ContactDetail contact={lena({ n0: { note: 'c' } })} {...props} />);
    expect(field().value).toBe('b hier');
  });

  it('opens the form only once the note is saved', async () => {
    const order: string[] = [];
    const onSaveNote = vi.fn(async () => { order.push('saved'); return true; });
    show(lena(), { onSaveNote, onEdit: () => order.push('form') });
    fireEvent.change(field(), { target: { value: 'x' } });
    fireEvent.click(screen.getByTestId('kito-contact-edit'));
    await act(async () => {});
    expect(order).toEqual(['saved', 'form']);
  });

  it('writes the first note and shows further ones as they are', () => {
    show(lena({ n0: { note: 'erste' }, n1: { note: 'zweite' } }), { onSaveNote: vi.fn() });
    expect(field().value).toBe('erste');
    expect(screen.getByText('zweite')).toBeInTheDocument();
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
