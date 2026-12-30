"use client";

import { memo, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { parseISO } from "date-fns";
import {
  BulwarkTaskListView,
  BulwarkTaskToolbar,
  CalendarDays,
  Check,
  Flag,
  PluginActions,
  Plus,
  TaskContextMenu,
  X,
  displayNow,
  filterTasksForList,
  isDisplayToday,
  isDisplayTomorrow,
  isTaskOverdue,
  nestTasks,
  parseTaskDue,
  useCalendarStore,
  useCollectionNames,
  useContextMenu,
  useDisplayDateFormatter,
  useSettingsStore,
  type Calendar,
  type CalendarTask,
  type NestedTaskRow,
  type TaskListViewProps,
  type TaskToolbarProps,
  type TaskViewFilter,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoCalSlotHeight } from "@/components/kitomail/calendar/kito-cal-data";
import { rowsBetween } from "@/components/kitomail/calendar/kito-cal-months";
import { useKitoCalSlot } from "@/components/kitomail/calendar/kito-cal-slot";
import { useKitoCalNear } from "@/components/kitomail/calendar/use-kito-cal-near";
import { useKitoCalHeadOwn, useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { KITO_CAL_OWN_TOUCH, useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

const FILTERS: TaskViewFilter[] = ["all", "pending", "completed", "overdue"];
/** The filters' line in the head (px, at the normal font size). */
const FILTER_LINE = 40;
/** A task's height (px): its title, a second line, and the room around them, which does not grow with the font. */
const TITLE = 24;
const SECOND = 21;
const ROOM = 22;
/** Subtasks start further in, one step per level, up to this many. */
const MOST_STEPS = 4;
const NO_IDS: string[] = [];

/**
 * kitomail (r8d, 26.12.2026): the tasks' filter and list. On the phone in Mizu the block's own,
 * anywhere else Bulwark's as they are. calendar-app.tsx imports them under Bulwark's names.
 */
export function KitoCalTaskToolbar(props: TaskToolbarProps) {
  const own = useKitoCalHeadOwn();
  return props.compact && own ? <KitoCalTaskFilters {...props} /> : <BulwarkTaskToolbar {...props} />;
}

export function KitoCalTaskListOf({ isMobile, ...props }: TaskListViewProps & { isMobile?: boolean }) {
  const own = useKitoCalHeadOwn();
  return isMobile && own ? <KitoCalTasks {...props} /> : <BulwarkTaskListView {...props} />;
}

/** The filters stand in the head and go with it; the one that is on lies on a pill. "+" makes a new task. */
function KitoCalTaskFilters({ filter, onFilterChange, taskIds = NO_IDS }: TaskToolbarProps) {
  const t = useTranslations("calendar");
  const slot = useKitoCalSlot();
  const scale = useKitoCalTextScale();
  const pluginContext = useMemo(() => ({ taskIds }), [taskIds]);
  return slot && createPortal(
    <div
      data-kito-kal-filter=""
      role="group"
      aria-label={t("tasks.label")}
      style={{ height: Math.round(FILTER_LINE * scale), "--kal-t": scale } as CSSProperties}
      {...KITO_CAL_OWN_TOUCH}
    >
      {FILTERS.map((value) => (
        <button key={value} type="button" aria-pressed={value === filter} onClick={() => onFilterChange(value)}>
          {t(`tasks.filter_${value}`)}
        </button>
      ))}
      <PluginActions surface="task-list-actions" context={pluginContext} compact />
    </div>,
    slot,
  );
}

interface PlacedTask extends NestedTaskRow {
  key: string;
  second: string;
  top: number;
  height: number;
}

/**
 * The list. A tap on a task opens it, one on its ring ticks it off, a long press has Bulwark's
 * menu for it. Every line has a height known beforehand, so only those near the screen are drawn.
 */
function KitoCalTasks({ tasks, calendars, filter, onSelectTask, onToggleComplete, onQuickCreate, onDeleteTask, onSetDue, moveLists, onMoveTask, onAddSubtask }: TaskListViewProps) {
  const t = useTranslations("calendar");
  const names = useCollectionNames();
  const intl = useDisplayDateFormatter();
  const scale = useKitoCalTextScale();
  const twelve = useSettingsStore((state) => state.timeFormat) === "12h";
  const hiddenLists = useCalendarStore((state) => state.hiddenTaskListIds);
  const list = useRef<HTMLDivElement>(null);
  useKitoCalSlotHeight(list, Math.round(FILTER_LINE * scale));

  const rows = useMemo(() => nestTasks(filterTasksForList(tasks, hiddenLists, filter)), [tasks, hiddenLists, filter]);
  const placed = useMemo(() => {
    const listOf = (task: CalendarTask): Calendar | undefined => calendars.find(({ id }) => task.calendarIds?.[id]);
    // With one list there is nothing to tell apart.
    const several = new Set(rows.map(({ task }) => listOf(task)?.id)).size > 1;
    const dueText = (task: CalendarTask) => {
      if (!task.due) return "";
      const due = parseISO(task.due);
      if (Number.isNaN(due.getTime())) return "";
      const open = task.progress !== "completed" && task.progress !== "cancelled";
      if (open && isDisplayToday(due)) return t("tasks.due_today");
      if (open && isDisplayTomorrow(due)) return t("tasks.due_tomorrow");
      return intl.dateTime(due, {
        weekday: "short", day: "numeric", month: "short", year: "numeric",
        ...(task.showWithoutTime ? {} : { hour: "numeric", minute: "2-digit", hour12: twelve }),
      });
    };
    let top = 0;
    return rows.map((row): PlacedTask => {
      const calendar = several ? listOf(row.task) : undefined;
      const second = [dueText(row.task), calendar && names.calendar(calendar)].filter(Boolean).join(" · ");
      const height = ROOM + Math.round((TITLE + (second ? SECOND : 0)) * scale);
      const place = { ...row, key: row.task.id, second, top, height };
      top += height;
      return place;
    });
  }, [rows, calendars, names, intl, twelve, scale, t]);
  const length = placed.length > 0 ? placed[placed.length - 1].top + placed[placed.length - 1].height : 0;
  const [from, to] = useKitoCalNear(list);
  const [first, last] = placed.length > 0 ? rowsBetween(placed, from, to) : [0, -1];

  // A series is listed as its next open occurrence; what is changed is the task itself.
  const taskOf = (target: Element) => {
    const id = target.closest<HTMLElement>("[data-task-id]")?.dataset.taskId;
    return id === undefined ? undefined : tasks.find((task) => task.id === id) ?? placed.find(({ task }) => task.id === id)?.task;
  };
  const { contextMenu, openContextMenuFrom, closeContextMenu, menuRef } = useContextMenu<CalendarTask>();
  useKitoCalPress(list, {
    onTap: (target) => {
      const task = taskOf(target);
      if (!task) return;
      // As Bulwark does it: ticked off is the occurrence that is listed.
      if (target.closest("[data-haken]")) onToggleComplete(placed.find((row) => row.task.id === task.id)?.task ?? task);
      else onSelectTask(task);
    },
    onPress: (target) => {
      const task = taskOf(target);
      const row = target.closest<HTMLElement>("[data-task-id]");
      if (task && row) openContextMenuFrom(row, task);
    },
  });
  const menuTask = contextMenu.data;

  return (
    <div
      ref={list}
      data-kito-kal-aufgaben=""
      className="min-h-0 flex-1 overflow-y-auto"
      style={{ "--kal-t": scale } as CSSProperties}
      {...KITO_CAL_OWN_TOUCH}
    >
      {onQuickCreate && <KitoCalNewTask onQuickCreate={onQuickCreate} />}
      {placed.length === 0 && <p data-kito-kal-leer="">{t("tasks.no_tasks")}</p>}
      <div data-kito-kal-laenge="" style={{ height: length }}>
        {placed.slice(first, last + 1).map((row) => <KitoCalTaskLine key={row.key} row={row} />)}
      </div>
      {menuTask && (
        <TaskContextMenu
          task={menuTask}
          position={contextMenu.position}
          isOpen={contextMenu.isOpen}
          onClose={closeContextMenu}
          menuRef={menuRef}
          onOpen={() => onSelectTask(menuTask)}
          onToggleComplete={() => onToggleComplete(menuTask)}
          onSetDue={onSetDue && ((choice) => onSetDue(menuTask, choice))}
          lists={moveLists}
          onMoveTo={onMoveTask && ((calendarId) => onMoveTask(menuTask, calendarId))}
          onAddSubtask={onAddSubtask && (!moveLists || moveLists.some(({ id }) => menuTask.calendarIds?.[id])) ? () => onAddSubtask(menuTask) : undefined}
          onDelete={onDeleteTask && (() => onDeleteTask(menuTask))}
        />
      )}
    </div>
  );
}

const KitoCalTaskLine = memo(function KitoCalTaskLine({ row: { task, depth, parent, second, top, height } }: { row: PlacedTask }) {
  const t = useTranslations("calendar");
  const done = task.progress === "completed";
  const late = isTaskOverdue(task);
  const title = task.title || t("tasks.no_title");
  const weight = task.priority >= 1 && task.priority <= 4 ? "high" : task.priority === 5 ? "middle" : task.priority >= 6 && task.priority <= 9 ? "low" : null;
  return (
    <div
      data-kito-kal-aufgabe=""
      data-menu-row=""
      data-task-id={task.id}
      data-fertig={done ? "" : undefined}
      style={{ top, height, "--ein": Math.min(depth, MOST_STEPS) } as CSSProperties}
    >
      <button type="button" data-haken="" aria-label={`${done ? t("tasks.mark_incomplete") : t("tasks.mark_complete")}: ${title}`}>
        <span>{done && <Check aria-hidden="true" />}</span>
      </button>
      <button type="button">
        {parent && <span className="sr-only">{t("tasks.subtask_of", { title: parent.title || t("tasks.no_title") })}</span>}
        <b><span dir="auto">{title}</span>{weight && <Flag aria-hidden="true" data-rang={weight} />}</b>
        {second && <small data-spaet={late ? "" : undefined}>{late && <span className="sr-only">{t("tasks.overdue")}: </span>}{second}</small>}
      </button>
    </div>
  );
});

/** "Add a task…": Bulwark reads a day at the end of the title; the chip shows it, its × keeps the words. */
function KitoCalNewTask({ onQuickCreate }: { onQuickCreate: NonNullable<TaskListViewProps["onQuickCreate"]> }) {
  const t = useTranslations("calendar");
  const tQuick = useTranslations("ux_pim_calendar");
  const locale = useLocale();
  const intl = useDisplayDateFormatter();
  const dueId = useId();
  const [title, setTitle] = useState("");
  const [declined, setDeclined] = useState<string | null>(null);
  const read = useMemo(
    () => (title.trim() && title !== declined ? parseTaskDue(title, locale, displayNow()) : null),
    [title, declined, locale],
  );
  const submit = () => {
    if (!title.trim()) return;
    onQuickCreate(read ? read.title : title.trim(), read ? read.due : null);
    setTitle("");
    setDeclined(null);
  };
  return (
    <div data-kito-kal-neu="">
      <Plus aria-hidden="true" />
      <input
        type="text"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) submit(); }}
        placeholder={t("tasks.quick_add_placeholder")}
        aria-label={t("tasks.quick_add_placeholder")}
        aria-describedby={read ? dueId : undefined}
        autoComplete="off"
        enterKeyHint="done"
      />
      {read && (
        <span id={dueId}>
          <CalendarDays aria-hidden="true" />
          {tQuick("quick_task_due", { date: intl.dateTime(parseISO(read.due), { weekday: "short", month: "short", day: "numeric" }) })}
          <button type="button" onClick={() => setDeclined(title)} aria-label={tQuick("quick_task_due_remove", { words: read.matched })}>
            <X aria-hidden="true" />
          </button>
        </span>
      )}
    </div>
  );
}
