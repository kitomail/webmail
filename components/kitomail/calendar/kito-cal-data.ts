"use client";

import { useLayoutEffect, useMemo, type RefObject } from "react";
import { useLocale } from "next-intl";
import { startOfWeek } from "date-fns";
import type { Calendar, CalendarEvent, CalendarTask } from "@/components/kitomail/calendar/kito-cal-bridge";
import { byWeek, dayKey, type KitoCalItem, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { useKitoCalSlot } from "@/components/kitomail/calendar/kito-cal-slot";
import type { KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { useKitoCalToday } from "@/components/kitomail/calendar/use-kito-cal-day";
import { useKitoCalEvents, useKitoCalItems, useKitoCalTasks } from "@/components/kitomail/calendar/use-kito-cal-events";

const NO_EMAILS: string[] = [];

/** kitomail (r8c, 26.12.2026): what the week, the day and the agenda draw from: the days `from`…`to` (yyyy-MM-dd) by week. */
export function useKitoCalViewData({ form, events, tasks, calendars, isLoading, from, to, weekStartsOn, currentUserEmails }: {
  form: KitoWeekData["form"];
  events: CalendarEvent[];
  tasks?: CalendarTask[];
  calendars: Calendar[];
  isLoading: boolean;
  from: string;
  to: string;
  weekStartsOn: WeekStart;
  currentUserEmails?: string[];
}): {
  data: KitoWeekData;
  items: KitoCalItem<CalendarEvent>[];
} {
  const locale = useLocale();
  const today = useKitoCalToday();
  const shown = useKitoCalEvents(events, isLoading, from, to);
  const items = useKitoCalItems(shown);
  const weekEvents = useMemo(() => byWeek(items, weekStartsOn), [items, weekStartsOn]);
  const dayTasks = useKitoCalTasks(tasks, from, to);
  const calendarMap = useMemo(() => new Map(calendars.map((calendar) => [calendar.id, calendar])), [calendars]);
  const emails = currentUserEmails ?? NO_EMAILS;
  const fullDate = useMemo(() => {
    const full = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return (day: Date) => full.format(day);
  }, [locale]);
  const data = useMemo<KitoWeekData>(
    () => ({ form, today, events: weekEvents, tasks: dayTasks, calendars: calendarMap, emails, fullDate }),
    [form, today, weekEvents, dayTasks, calendarMap, emails, fullDate],
  );
  return { data, items };
}

/** The items that reach into the week of `day`. */
export function itemsAround(data: KitoWeekData, day: Date, weekStartsOn: WeekStart): KitoCalItem<CalendarEvent>[] {
  return data.events.get(dayKey(startOfWeek(day, { weekStartsOn }))) ?? [];
}

/**
 * Tells the stylesheet how tall what the view puts into the head is (`--kal-fach`): the view
 * starts below it, and the head's glass covers it.
 */
export function useKitoCalSlotHeight(view: RefObject<HTMLElement | null>, height: number): void {
  const slot = useKitoCalSlot();
  useLayoutEffect(() => {
    const parts = [view.current?.parentElement, slot?.closest<HTMLElement>("[data-kito-kal-kopf]")];
    for (const part of parts) part?.style.setProperty("--kal-fach", `${height}px`);
    return () => { for (const part of parts) part?.style.removeProperty("--kal-fach"); };
  }, [view, slot, height]);
}
