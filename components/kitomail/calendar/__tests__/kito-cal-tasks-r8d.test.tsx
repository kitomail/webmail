import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoCalBoot } from '@/components/kitomail/calendar-boot/kito-cal-boot';
import type { Calendar, CalendarTask } from '@/lib/jmap/types';
import { useCalendarStore } from '@/stores/calendar-store';
import { setKitoCalSlot } from '../kito-cal-slot';
import { KitoCalTaskListOf, KitoCalTaskToolbar } from '../kito-cal-tasks';
import { KitoCalViewSkeletonOf } from '../kito-cal-views';

// kitomail (r8d): the tasks and the loading picture on the phone in Mizu. Everywhere else Bulwark's.
const phone = vi.hoisted(() => ({ value: true }));
const design = vi.hoisted(() => ({ value: 'mizu' as string | null }));
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => phone.value }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => design.value }));
vi.mock('@/lib/timezone', async (original) => ({
  ...(await original<typeof import('@/lib/timezone')>()),
  displayNow: () => new Date(2027, 0, 12, 10, 24),
  isDisplayToday: (date: Date) => date.toDateString() === new Date(2027, 0, 12).toDateString(),
  isDisplayTomorrow: (date: Date) => date.toDateString() === new Date(2027, 0, 13).toDateString(),
}));

const calendars = [{ id: 'a', name: 'Kalender', color: '#9B59EE' }, { id: 'f', name: 'Familie', color: '#3B82F6' }] as unknown as Calendar[];
const task = (id: string, due: string | null, extra: Partial<CalendarTask> = {}) => ({
  id, uid: `uid-${id}`, title: id, due: due && `${due}T00:00:00`, showWithoutTime: true, calendarIds: { a: true }, progress: 'needs-action', priority: 0, ...extra,
}) as unknown as CalendarTask;
const tasks = [
  task('Steuer', '2027-01-12'),
  task('Geschenk', '2027-01-11'),
  task('Koffer', '2027-01-17', { priority: 1 }),
  task('Fotos', null),
  task('Blumen', '2027-01-10', { progress: 'completed' }),
];

type Props = React.ComponentProps<typeof KitoCalTaskListOf>;
function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    isMobile: true, tasks, calendars, filter: 'all',
    onSelectTask: vi.fn(), onToggleComplete: vi.fn(), onQuickCreate: vi.fn(), onDeleteTask: vi.fn(), onSetDue: vi.fn(), onMoveTask: vi.fn(), onAddSubtask: vi.fn(),
    ...overrides,
  };
  return { props, ...render(<KitoCalTaskListOf {...props} />) };
}
const line = (id: string) => document.querySelector<HTMLElement>(`[data-kito-kal-aufgabe][data-task-id="${id}"]`)!;

let slot: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 12, 10, 24) });
  phone.value = true;
  design.value = 'mizu';
  slot = document.body.appendChild(document.createElement('div'));
  act(() => setKitoCalSlot(slot));
  useCalendarStore.setState({ hiddenTaskListIds: [] });
});
afterEach(() => {
  vi.useRealTimers();
  act(() => setKitoCalSlot(null));
  slot.remove();
});

describe('the tasks\' filters (kitomail r8d)', () => {
  const filters = (extra = {}) => {
    const onFilterChange = vi.fn();
    return { onFilterChange, ...render(<KitoCalTaskToolbar filter="pending" onFilterChange={onFilterChange} compact {...extra} />) };
  };

  it('stand in the head, the one that is on is marked, and there is no second "New task"', () => {
    const { container, onFilterChange } = filters();
    expect(container.childElementCount).toBe(0);
    const buttons = [...slot.querySelectorAll('button')];
    expect(buttons.map((button) => button.textContent)).toEqual(['tasks.filter_all', 'tasks.filter_pending', 'tasks.filter_completed', 'tasks.filter_overdue']);
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false', 'false']);
    fireEvent.click(buttons[3]);
    expect(onFilterChange).toHaveBeenCalledWith('overdue');
  });

  it('are Bulwark\'s on the desktop, on a tablet and in the other design', () => {
    for (const [compact, isPhone, skin] of [[false, false, 'mizu'], [true, false, 'mizu'], [true, true, 'kitomail']] as const) {
      phone.value = isPhone;
      design.value = skin;
      const { container, unmount } = filters({ compact });
      expect(slot.childElementCount).toBe(0);
      expect(container.querySelector('button')?.textContent).toBe('tasks.filter_all');
      unmount();
    }
  });
});

describe('the tasks (kitomail r8d)', () => {
  it('are Bulwark\'s on the desktop, on a tablet and in the other design', () => {
    for (const [isMobile, isPhone, skin] of [[false, false, 'mizu'], [true, false, 'mizu'], [true, true, 'kitomail']] as const) {
      phone.value = isPhone;
      design.value = skin;
      const { container, unmount } = setup({ isMobile });
      expect(container.querySelector('[data-kito-kal-aufgaben]')).toBeNull();
      expect(container.querySelectorAll('[data-task-id]')).toHaveLength(5);
      unmount();
    }
  });

  it('come in Bulwark\'s order, with the day they are due, late ones marked, done ones at the end', () => {
    setup();
    const lines = [...document.querySelectorAll<HTMLElement>('[data-kito-kal-aufgabe]')];
    expect(lines.map((el) => el.dataset.taskId)).toEqual(['Geschenk', 'Steuer', 'Koffer', 'Fotos', 'Blumen']);
    expect(line('Steuer').querySelector('small')?.textContent).toBe('tasks.due_today');
    expect(line('Geschenk').querySelector('small')?.dataset.spaet).toBe('');
    expect(line('Geschenk').querySelector('small')?.textContent).toMatch(/^tasks\.overdue: .*11/);
    expect(line('Koffer').querySelector('[data-rang]')?.getAttribute('data-rang')).toBe('high');
    expect(line('Fotos').querySelector('small')).toBeNull();
    expect(line('Blumen').dataset.fertig).toBe('');
    expect(line('Blumen').querySelector('small')?.dataset.spaet).toBeUndefined();
    // Each one's place follows from the heights before it.
    expect(lines.map((el) => el.style.top)).toEqual(['0px', '67px', '134px', '201px', '247px']);
  });

  it('name their list only where there are several', () => {
    const { rerender, props } = setup();
    expect(document.body.textContent).not.toContain('Kalender');
    rerender(<KitoCalTaskListOf {...props} tasks={[...tasks, task('Kuchen', null, { calendarIds: { f: true } })]} />);
    expect(line('Kuchen').querySelector('small')?.textContent).toBe('Familie');
    expect(line('Steuer').querySelector('small')?.textContent).toBe('tasks.due_today · Kalender');
  });

  it('a tap opens a task, one on the ring ticks it off', () => {
    const { props } = setup();
    fireEvent.click(line('Koffer').querySelector('b')!);
    expect(props.onSelectTask).toHaveBeenCalledWith(tasks[2]);
    expect(props.onToggleComplete).not.toHaveBeenCalled();
    const ring = screen.getByRole('button', { name: 'tasks.mark_complete: Koffer' });
    fireEvent.click(ring);
    expect(props.onToggleComplete).toHaveBeenCalledTimes(1);
    expect(props.onSelectTask).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'tasks.mark_incomplete: Blumen' })).toBeTruthy();
  });

  it('a long press has Bulwark\'s menu for the task', () => {
    vi.useFakeTimers();
    const { props } = setup();
    const down = new MouseEvent('pointerdown', { bubbles: true, clientX: 90, clientY: 300, button: 0 });
    Object.defineProperties(down, { isPrimary: { value: true }, pointerId: { value: 1 } });
    act(() => { line('Koffer').querySelector('b')!.dispatchEvent(down); });
    act(() => { vi.advanceTimersByTime(600); });
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    expect(props.onSelectTask).not.toHaveBeenCalled();
  });

  it('makes a new one, with the day Bulwark reads at the end of its title', () => {
    const { props } = setup();
    const field = screen.getByLabelText('tasks.quick_add_placeholder');
    fireEvent.change(field, { target: { value: 'Brot kaufen' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(props.onQuickCreate).toHaveBeenLastCalledWith('Brot kaufen', null);
    fireEvent.change(field, { target: { value: 'Call Ben tomorrow' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(props.onQuickCreate).toHaveBeenLastCalledWith('Call Ben', '2027-01-13');
    fireEvent.change(field, { target: { value: 'Call Ben tomorrow' } });
    fireEvent.click(screen.getByRole('button', { name: 'quick_task_due_remove' }));
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(props.onQuickCreate).toHaveBeenLastCalledWith('Call Ben tomorrow', null);
    expect((field as HTMLInputElement).value).toBe('');
  });

  it('draws only those near the screen, however many there are', () => {
    const { container } = setup({ tasks: Array.from({ length: 500 }, (_, i) => task(`t${i}`, null)) });
    expect(document.querySelectorAll('[data-kito-kal-aufgabe]').length).toBeLessThan(120);
    expect(container.querySelector<HTMLElement>('[data-kito-kal-laenge]')?.style.height).toBe(`${500 * 46}px`);
  });

  it('says so when there is nothing', () => {
    setup({ filter: 'overdue', tasks: [tasks[0]] });
    expect(screen.getByText('tasks.no_tasks')).toBeTruthy();
  });
});

describe('the loading picture (kitomail r8d)', () => {
  it('is drawn on the server, for every view, and hidden until the stylesheet shows it', () => {
    const html = renderToString(<KitoCalBoot text={{ title: 'Kalender', today: 'Heute' }} />);
    const box = document.createElement('div');
    box.innerHTML = html;
    expect(box.querySelector('[data-kito-kal-boot]')?.className).toBe('hidden');
    expect(box.querySelector('[data-kito-kal-boot]')?.getAttribute('aria-hidden')).toBe('true');
    expect([...box.querySelectorAll('[data-kito-kal-boot-seite]')].map((el) => el.getAttribute('data-kito-kal-boot-seite'))).toEqual(['month', 'week', 'day', 'agenda', 'tasks']);
  });

  it('has the page\'s own head above it once that is there', () => {
    const { container } = render(<KitoCalViewSkeletonOf isMobile view="week" label="Loading" />);
    expect(container.querySelector('[data-kito-kal-laedt]')).not.toBeNull();
    expect(container.querySelectorAll('[data-sieben]')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('Loading');
  });

  it('is Bulwark\'s on the desktop, on a tablet and in the other design', () => {
    for (const [isMobile, isPhone, skin] of [[false, false, 'mizu'], [true, false, 'mizu'], [true, true, 'kitomail']] as const) {
      phone.value = isPhone;
      design.value = skin;
      const { container, unmount } = render(<KitoCalViewSkeletonOf isMobile={isMobile} view="week" label="Loading" />);
      expect(container.querySelector('[data-kito-kal-laedt]')).toBeNull();
      expect(container.querySelector('[data-calendar-view-skeleton]')).not.toBeNull();
      unmount();
    }
  });
});
