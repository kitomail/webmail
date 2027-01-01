"use client";

import { useEffect, useMemo } from "react";
import { differenceInCalendarDays } from "date-fns";
import {
  getEventDayBounds,
  getEventStartDate,
  groupTasksByDueDay,
  useAuthStore,
  useCalendarStore,
  type CalendarEvent,
  type CalendarTask,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { dayKey, parseDay, type KitoCalItem, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { daysOfWindow } from "@/components/kitomail/calendar/kito-cal-time";

interface Kept {
  account: string | null;
  events: CalendarEvent[];
}

let kept: Kept | null = null;
let unwatch: (() => void) | null = null;

/** Another account, or none: what was kept goes at once. */
function keep(next: Kept) {
  kept = next;
  unwatch ??= useAuthStore.subscribe((state) => {
    if (kept && state.activeAccountId !== kept.account) kept = null;
  });
}

/** An event's first and last day; none for one whose dates can't be read. */
export function daysOf(event: CalendarEvent): { startDay: Date; endDay: Date } | null {
  try {
    return getEventDayBounds(event);
  } catch {
    return null;
  }
}

/** The events with their days and times, for the weeks; those whose dates can't be read are left out. */
export function useKitoCalItems(events: CalendarEvent[]): KitoCalItem<CalendarEvent>[] {
  return useMemo(() => events.flatMap((event) => {
    const days = daysOf(event);
    if (!days || Number.isNaN(days.startDay.getTime()) || Number.isNaN(days.endDay.getTime())) return [];
    return [{ event, ...days, allDay: !!event.showWithoutTime, at: getEventStartDate(event).getTime(), title: event.title || "" }];
  }), [events]);
}

/** The tasks by the day they are due (yyyy-MM-dd); repeated ones on each of the days given. */
export function useKitoCalTasks(tasks: CalendarTask[] | undefined, from: string, to: string): Map<string, CalendarTask[]> {
  return useMemo(() => groupTasksByDueDay(tasks, { start: parseDay(from), end: parseDay(to) }), [tasks, from, to]);
}

/**
 * How often Bulwark's window has to be widened on one side so that it holds `needed` days beyond
 * the days it was started for, when it holds `have` (lib/calendar-scroll-window.ts: 30 days first,
 * then twice as many, at most a year).
 */
export function widenSteps(have: number, needed: number): number {
  let steps = 0;
  for (let days = Math.max(0, have); days < needed && days < 365; days = Math.min(365, Math.max(30, days * 2))) steps += 1;
  return steps;
}

/** Widens Bulwark's window of days to `from`…`to` (yyyy-MM-dd), at once, so that it is loaded once. */
export function widenWindow({ windowKey, weekStartsOn = 1, rangeStart, rangeEnd, from, to, onExtendStart, onExtendEnd }: {
  /** "month:yyyy-MM-dd", the view and the day the window was started for. */
  windowKey: string;
  weekStartsOn?: WeekStart;
  rangeStart: Date;
  rangeEnd: Date;
  from: string;
  to: string;
  onExtendStart?: () => void;
  onExtendEnd?: () => void;
}): void {
  const { first, last } = daysOfWindow(windowKey, weekStartsOn);
  // What it holds may be up to a week more than what was asked for: whole weeks. One step too many costs nothing.
  const before = widenSteps(differenceInCalendarDays(first, rangeStart) - 6, differenceInCalendarDays(first, parseDay(from)));
  const after = widenSteps(differenceInCalendarDays(rangeEnd, last) - 6, differenceInCalendarDays(parseDay(to), last));
  if (from < dayKey(rangeStart)) for (let i = 0; i < Math.max(1, before); i++) onExtendStart?.();
  if (to > dayKey(rangeEnd)) for (let i = 0; i < Math.max(1, after); i++) onExtendEnd?.();
}

/** Whether what is loaded (LocalDateTimes) holds every day from `from` to `to` (yyyy-MM-dd). */
export function coversDays(loaded: { start: string; end: string } | null, from: string, to: string): boolean {
  return !!loaded && loaded.start.slice(0, 10) <= from && loaded.end.slice(0, 10) >= to;
}

/**
 * The kept events to show while the month on screen is not loaded yet: those on days that are not
 * loaded, in calendars that are ticked. A loaded day shows what the server said and nothing else,
 * so an event deleted there is gone.
 */
export function keptEventsFor(
  before: CalendarEvent[],
  events: CalendarEvent[],
  loaded: { start: string; end: string } | null,
  ticked: string[],
): CalendarEvent[] {
  const have = new Set(events.map((event) => event.id));
  const from = loaded?.start.slice(0, 10) ?? "";
  const to = loaded?.end.slice(0, 10) ?? "";
  return before.filter((event) => {
    if (have.has(event.id) || !Object.keys(event.calendarIds ?? {}).some((id) => ticked.includes(id))) return false;
    const days = daysOf(event);
    return !loaded || (!!days && (dayKey(days.endDay) < from || dayKey(days.startDay) > to));
  });
}

/**
 * kitomail (r8a, 26.12.2026): the events of the days on screen. Bulwark holds the events of the days it loaded
 * last: back from a day the month would stand empty until it is loaded again. Until then it shows
 * what it showed before. Kept in memory only, and only for the account it was read for.
 */
export function useKitoCalEvents(events: CalendarEvent[], isLoading: boolean, from: string, to: string): CalendarEvent[] {
  const account = useAuthStore((state) => state.activeAccountId);
  // After a failed load the store names the days it asked for, not those it has.
  const loaded = useCalendarStore((state) => (state.eventsLoadError ? null : state.dateRange));
  const ticked = useCalendarStore((state) => state.selectedCalendarIds);
  const covered = coversDays(loaded, from, to);
  useEffect(() => {
    if (covered && !isLoading) keep({ account, events });
  }, [covered, isLoading, account, events]);
  return useMemo(() => {
    if (covered || !kept || kept.events === events || kept.account !== account) return events;
    const more = keptEventsFor(kept.events, events, loaded, ticked);
    return more.length > 0 ? [...events, ...more] : events;
  }, [covered, account, events, loaded, ticked]);
}

/** For the tests. */
export function forgetKitoCalEvents(): void {
  kept = null;
}
