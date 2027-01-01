import { render, screen, fireEvent } from '@testing-library/react';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { RecurrenceScopeDialog } from '../recurrence-scope-dialog';

// The delete scope dialog asked "Which events would you like to modify?":
// no word of what is lost (R3), and a title without a question mark.

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const phone = vi.hoisted(() => ({ value: false }));
vi.mock('@/hooks/use-kito-phone', async (original) => ({
  ...(await original<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.value,
  kitoSheetCloseMs: () => 0,
}));
beforeEach(() => { phone.value = false; });

describe('RecurrenceScopeDialog', () => {
  it('asks to delete with a question and says what goes for the chosen scope', () => {
    render(
      <RecurrenceScopeDialog isOpen actionType="delete" eventTitle="Yoga" note="others_cancellation" onSelect={vi.fn()} onClose={vi.fn()} />,
    );
    const dialog = screen.getByRole('dialog', { name: 'delete_question' });
    expect(dialog).toHaveAccessibleDescription('delete_this_message(Yoga)');
    fireEvent.click(screen.getByLabelText('all_events'));
    expect(dialog).toHaveAccessibleDescription('delete_all_message(Yoga)');
    fireEvent.click(screen.getByLabelText('this_and_future'));
    expect(dialog).toHaveAccessibleDescription('delete_following_message(Yoga)');
    // The cancellation note for an organizer's event with participants
    expect(screen.getByText('others_cancellation')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'delete' }).className).toMatch(/destructive/);
  });

  it('keeps the edit wording for an edit', () => {
    render(<RecurrenceScopeDialog isOpen actionType="edit" eventTitle="Yoga" onSelect={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'edit_title' });
    expect(dialog).toHaveAccessibleDescription('description');
    expect(screen.getByRole('button', { name: 'save' })).toBeInTheDocument();
  });

  it('uses task wording when itemType is task', () => {
    render(
      <RecurrenceScopeDialog isOpen actionType="edit" itemType="task" eventTitle="Bins" onSelect={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.getByRole('dialog', { name: 'edit_task_title' })).toHaveAccessibleDescription('task_description');
    expect(screen.getByLabelText('this_task')).toBeInTheDocument();
    expect(screen.getByLabelText('this_and_future_tasks')).toBeInTheDocument();
    expect(screen.getByLabelText('all_tasks')).toBeInTheDocument();
  });
});

// kitomail (r8k): on the phone the question is an action sheet, and a tap on a scope answers it.
describe('RecurrenceScopeDialog on the phone', () => {
  beforeEach(() => { phone.value = true; });
  const names = () => screen.getAllByRole('button').map((button) => button.textContent);

  it('asks for the scope of a change; a tap answers once, there is no Save', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<RecurrenceScopeDialog isOpen actionType="edit" onSelect={onSelect} onClose={onClose} />);
    const sheet = document.querySelector('[data-kito-action-sheet]')!;
    expect(sheet).toHaveAccessibleName('edit_title');
    expect(sheet).toHaveAccessibleDescription('description');
    expect(names()).toEqual(['this_event', 'this_and_future', 'all_events', 'cancel']);
    expect(document.querySelector('[data-kito-destructive]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'this_and_future' }));
    expect(onSelect.mock.calls).toEqual([['this_and_future']]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('a delete is red and starts on Cancel; what goes to the participants is said', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<RecurrenceScopeDialog isOpen actionType="delete" eventTitle="Yoga" note="cancel_notification" onSelect={onSelect} onClose={onClose} />);
    const sheet = document.querySelector('[data-kito-action-sheet]')!;
    expect(sheet).toHaveAccessibleName('delete_question');
    expect(sheet).toHaveAccessibleDescription('cancel_notification');
    expect(document.querySelectorAll('[data-kito-destructive]')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'cancel' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('keeps the note under the question, and offers an answer for one or for all only', () => {
    const { rerender } = render(<RecurrenceScopeDialog isOpen actionType="edit" note="note" onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('description')).toBeInTheDocument();
    expect(screen.getByText('note')).toBeInTheDocument();
    rerender(<RecurrenceScopeDialog isOpen actionType="rsvp" onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(names()).toEqual(['this_event', 'all_events', 'cancel']);
    rerender(<RecurrenceScopeDialog isOpen={false} actionType="rsvp" onSelect={vi.fn()} onClose={vi.fn()} />);
    expect(document.querySelector('[data-kito-action-sheet]')).toBeNull();
  });
});
