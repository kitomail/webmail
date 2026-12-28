"use client";

import { memo, useMemo, type CSSProperties } from "react";
import { useTranslations } from "next-intl";
import {
  fitMonthWeek,
  getPrimaryCalendarId,
  gridReplyState,
  isDeclinedByUser,
  useCvdColor,
  useReplyEmailsFor,
  type Calendar,
  type CalendarEvent,
  type CalendarTask,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { dayKey, monthKey, packWeek, weekDays, type KitoCalItem } from "@/components/kitomail/calendar/kito-cal-months";
import type { KitoMonthForm } from "@/components/kitomail/calendar/kito-cal-form";

const FALLBACK_COLOR = "#9B59EE";
/** Rows of titles a week has room for; the last one says "+2" when there are more. */
export const KITO_TITLE_ROWS = 4;
const DOTS = 3;

/** What every week needs to draw itself; one object for all of them, so they are drawn anew together. */
export interface KitoWeekData {
  /** r8c: "days" draws the numbers alone (the week's head), "list" with dots (the day's and the agenda's). */
  form: Exclude<KitoMonthForm, "year"> | "days";
  today: string;
  /** The picked day (Month: list). */
  selected?: string;
  events: Map<string, KitoCalItem<CalendarEvent>[]>;
  tasks: Map<string, CalendarTask[]>;
  calendars: Map<string, Calendar>;
  emails: string[];
  /** The event saved last: it gets the first row, so that a full day does not hide it. */
  recentEventId?: string | null;
  fullDate: (day: Date) => string;
}

/** Colour and state of an event as every form of the month draws it. */
export function useKitoEventLook(calendars: Map<string, Calendar>, emails: string[]) {
  const paint = useCvdColor();
  const emailsFor = useReplyEmailsFor(emails);
  return useMemo(() => ({
    event: (event: CalendarEvent) => {
      const id = getPrimaryCalendarId(event);
      const calendar = id ? calendars.get(id) : undefined;
      const own = emailsFor(event, calendar);
      const off = event.status === "cancelled" || isDeclinedByUser(event, own);
      return {
        calendar,
        color: paint(calendar?.color || FALLBACK_COLOR),
        off,
        /** An invitation not answered yet, or answered with maybe. */
        open: off ? null : gridReplyState(event, own),
      };
    },
    task: (task: CalendarTask) => {
      const id = Object.keys(task.calendarIds).find((key) => calendars.has(key));
      const calendar = id ? calendars.get(id) : undefined;
      return { calendar, color: paint(calendar?.color || FALLBACK_COLOR), off: task.progress === "completed" };
    },
  }), [calendars, paint, emailsFor]);
}

/**
 * One week: seven days to tap and, by form, dots under the numbers or the events' titles as bars.
 * `month` greys the days of others. With titles, where the months stand below one another, their
 * places stay empty (r8q, 28.12.2026): the week a month ends in was there twice, with its events.
 */
export const KitoCalWeek = memo(function KitoCalWeek({ first, month, data, top }: { first: Date; month?: string; data: KitoWeekData; top?: number }) {
  const t = useTranslations("calendar");
  const look = useKitoEventLook(data.calendars, data.emails);
  const { form, today, selected, events, tasks, recentEventId, fullDate } = data;
  const key = dayKey(first);
  const titles = form === "titles";
  const only = titles ? month : undefined;

  const { days, segments, dayTasks, eventRows, fit } = useMemo(() => {
    const week = weekDays(first);
    const drawn = week.map((day) => !only || monthKey(day) === only);
    const parts = packWeek(events.get(key) ?? [], first, (event) => event.id === recentEventId, [drawn.indexOf(true), drawn.lastIndexOf(true)]);
    const taskLists = week.map((day, i) => (drawn[i] ? tasks.get(dayKey(day)) ?? [] : []));
    const rows = week.map((_, i) => parts.reduce(
      (most, part) => (i >= part.startIndex && i < part.startIndex + part.span ? Math.max(most, part.row + 1) : most),
      0,
    ));
    return {
      days: week,
      segments: parts,
      dayTasks: taskLists,
      eventRows: rows,
      fit: titles ? fitMonthWeek(parts, rows, taskLists.map((list) => list.length), KITO_TITLE_ROWS) : null,
    };
  }, [first, key, events, tasks, recentEventId, titles, only]);

  const nameOf = (title: string | undefined, none: string) => title || none;
  // The same for a picked day as for any other: worked out once.
  const perDay = useMemo(() => days.map((day, i) => {
    const parts = segments.filter((part) => i >= part.startIndex && i < part.startIndex + part.span);
    const names = [
      ...parts.map((part) => part.item.event.title || t("events.no_title")),
      ...dayTasks[i].map((task) => task.title || t("tasks.no_title")),
    ];
    return { date: dayKey(day), parts, label: [fullDate(day), ...names].join(", ") };
  }), [days, segments, dayTasks, fullDate, t]);

  return (
    <div data-kito-kal-woche={key} data-kito-kal-in={month} style={top === undefined ? undefined : { top }}>
      {days.map((day, i) => {
        const { date, parts, label } = perDay[i];
        const isToday = date === today;
        if (only && monthKey(day) !== only) return <span key={date} data-kito-kal-leer="" />;
        return (
          <button
            key={date}
            type="button"
            data-kito-kal-tag={date}
            data-aus={!month || monthKey(day) === month ? undefined : ""}
            data-gewaehlt={date === selected ? "" : undefined}
            aria-label={label}
            aria-current={isToday ? "date" : undefined}
            aria-pressed={selected === undefined ? undefined : date === selected}
          >
            <span data-kito-kal-zahl="">{day.getDate()}</span>
            {!titles && form !== "days" && (
              <span data-kito-kal-punkte="" aria-hidden="true">
                {parts.slice(0, DOTS).map((part) => {
                  const { color, off } = look.event(part.item.event);
                  return <i key={part.item.event.id} data-matt={off ? "" : undefined} style={{ backgroundColor: color }} />;
                })}
                {dayTasks[i].slice(0, Math.max(0, DOTS - parts.length)).map((task) => {
                  const { color, off } = look.task(task);
                  return <i key={`${task.id}-${task.due}`} data-aufgabe="" data-matt={off ? "" : undefined} style={{ borderColor: color }} />;
                })}
              </span>
            )}
          </button>
        );
      })}
      {fit && (
        <div data-kito-kal-balken="" aria-hidden="true">
          {segments.filter(fit.isShown).map((part) => {
            const { color, off } = look.event(part.item.event);
            return (
              <span
                key={part.item.event.id}
                data-termin={part.item.event.id}
                data-aus={off ? "" : undefined}
                style={{ "--f": color, "--x": part.startIndex, "--b": part.span, "--z": part.row } as CSSProperties}
              >
                {nameOf(part.item.event.title, t("events.no_title"))}
              </span>
            );
          })}
          {dayTasks.map((list, i) => list.slice(0, Math.max(0, fit.limits[i] - eventRows[i])).map((task, n) => {
            const { color, off } = look.task(task);
            return (
              <span
                key={`${task.id}-${task.due}`}
                data-aufgabe=""
                data-aus={off ? "" : undefined}
                style={{ "--f": color, "--x": i, "--b": 1, "--z": eventRows[i] + n } as CSSProperties}
              >
                {nameOf(task.title, t("tasks.no_title"))}
              </span>
            );
          }))}
          {fit.hidden.map((count, i) => count > 0 && (
            <small key={days[i].getDay()} style={{ "--x": i, "--z": fit.limits[i] } as CSSProperties}>+{count}</small>
          ))}
        </div>
      )}
    </div>
  );
});
