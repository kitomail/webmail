"use client";

import { useMemo, useRef, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import {
  fitMonthWeek,
  isTimedEventFullDayOnDate,
  type CalendarEvent,
  type CalendarTask,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { itemsAround } from "@/components/kitomail/calendar/kito-cal-data";
import { dayKey, packWeek, weekDays, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { wholeDayItems } from "@/components/kitomail/calendar/kito-cal-time";
import { useKitoEventLook, type KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

/** Lines of whole-day entries the week's head has room for; the last says "+2" when there are more. */
export const KITO_WHOLE_ROWS = 3;

/** The whole-day events and the tasks of one week, in lines. */
export function wholeWeek(data: KitoWeekData, first: Date, weekStartsOn: WeekStart) {
  const days = weekDays(first);
  const items = wholeDayItems(itemsAround(data, first, weekStartsOn), days[0], days[6], isTimedEventFullDayOnDate);
  const parts = packWeek(items, first);
  const tasks = days.map((day) => data.tasks.get(dayKey(day)) ?? []);
  const rows = days.map((_, i) => parts.reduce(
    (most, part) => (i >= part.startIndex && i < part.startIndex + part.span ? Math.max(most, part.row + 1) : most),
    0,
  ));
  const counts = tasks.map((list) => list.length);
  return {
    days,
    parts,
    tasks,
    rows,
    fit: fitMonthWeek(parts, rows, counts, KITO_WHOLE_ROWS),
    /** How many lines are drawn. */
    lines: Math.min(KITO_WHOLE_ROWS, Math.max(0, ...rows.map((row, i) => row + counts[i]))),
  };
}

/** kitomail (r8c, 26.12.2026): what the week has for whole days, under its days: bars as in the month. */
export function KitoCalWholeWeek({ first, data, weekStartsOn }: { first: Date; data: KitoWeekData; weekStartsOn: WeekStart }) {
  const t = useTranslations("calendar");
  const look = useKitoEventLook(data.calendars, data.emails);
  const { days, parts, tasks, rows, fit, lines } = useMemo(() => wholeWeek(data, first, weekStartsOn), [data, first, weekStartsOn]);
  if (lines === 0) return null;
  return (
    <div data-kito-kal-balken="" data-kito-kal-ganz="">
      {parts.filter(fit.isShown).map((part) => {
        const { event } = part.item;
        const { color, off } = look.event(event);
        return (
          <button
            key={event.id}
            type="button"
            data-termin={event.id}
            data-aus={off ? "" : undefined}
            style={{ "--f": color, "--x": part.startIndex, "--b": part.span, "--z": part.row } as CSSProperties}
          >
            {event.title || t("events.no_title")}
          </button>
        );
      })}
      {tasks.map((list, i) => list.slice(0, Math.max(0, fit.limits[i] - rows[i])).map((task, n) => {
        const { color, off } = look.task(task);
        return (
          <button
            key={`${task.id}-${task.due}`}
            type="button"
            data-aufgabe={task.id}
            data-aus={off ? "" : undefined}
            style={{ "--f": color, "--x": i, "--b": 1, "--z": rows[i] + n } as CSSProperties}
          >
            {task.title || t("tasks.no_title")}
          </button>
        );
      }))}
      {fit.hidden.map((count, i) => count > 0 && (
        <button key={days[i].getDay()} type="button" data-mehr={dayKey(days[i])} style={{ "--x": i, "--b": 1, "--z": fit.limits[i] } as CSSProperties}>+{count}</button>
      ))}
    </div>
  );
}

/** The same for one day, a line each; a task can be ticked off here. More than four lines scroll. */
export function KitoCalWholeDay({ events, tasks, data, height, onSelectEvent, onSelectTask, onToggleTask }: {
  events: CalendarEvent[];
  tasks: CalendarTask[];
  data: KitoWeekData;
  height: number;
  onSelectEvent: (event: CalendarEvent, rect: DOMRect) => void;
  onSelectTask?: (task: CalendarTask) => void;
  onToggleTask?: (task: CalendarTask) => void;
}) {
  const t = useTranslations("calendar");
  const look = useKitoEventLook(data.calendars, data.emails);
  const box = useRef<HTMLDivElement>(null);
  useKitoCalPress(box, {
    onTap: (target) => {
      const row = target.closest<HTMLElement>("[data-termin],[data-aufgabe]");
      if (row?.dataset.termin !== undefined) {
        const event = events.find(({ id }) => id === row.dataset.termin);
        if (event) onSelectEvent(event, row.getBoundingClientRect());
        return;
      }
      const task = tasks.find(({ id }) => id === row?.dataset.aufgabe);
      if (!task) return;
      if (target.closest("[data-haken]")) onToggleTask?.(task);
      else onSelectTask?.(task);
    },
  });
  return (
    <div ref={box} data-kito-kal-ganztag="" style={{ height }}>
      {events.map((event) => {
        const { color, off, open } = look.event(event);
        return (
          <button key={event.id} type="button" data-termin={event.id} data-aus={off ? "" : undefined} data-offen={open ?? undefined} style={{ "--f": color } as CSSProperties}>
            <span dir="auto">{event.title || t("events.no_title")}</span>
          </button>
        );
      })}
      {tasks.map((task) => {
        const { color, off } = look.task(task);
        const title = task.title || t("tasks.no_title");
        return (
          <div key={`${task.id}-${task.due}`} data-aufgabe={task.id} data-aus={off ? "" : undefined} style={{ "--f": color } as CSSProperties}>
            <button type="button" data-haken="" role="checkbox" aria-checked={off} aria-label={title} />
            <button type="button"><span dir="auto">{title}</span></button>
          </div>
        );
      })}
    </div>
  );
}
