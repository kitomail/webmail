"use client";

import { useMemo } from "react";
import { format } from "date-fns";
import {
  formatIsoInTimeZone,
  fromDisplayDate,
  getEffectiveTimeZone,
  getEventStartDate,
  movedEventUpdates,
  useCalendarStore,
  useEventUserEmails,
  type CalendarEvent,
  type MoveEventHandler,
} from "@/components/kitomail/calendar/kito-cal-bridge";

const NO_EMAILS: string[] = [];

/** What a view needs to move an event with the finger. */
export interface KitoCalMove {
  canMove: (event: CalendarEvent) => boolean;
  /** Saves it `days` and `minutes` later (or earlier); done once it is saved or put aside. */
  move: (event: CalendarEvent, days: number, minutes: number) => Promise<void>;
}

/** `date`, `days` and `minutes` later on the clock: a day with a change of the clocks counts as any other. */
export function laterOnClock(date: Date, days: number, minutes: number): Date {
  const later = new Date(date);
  later.setDate(later.getDate() + days);
  later.setMinutes(later.getMinutes() + minutes);
  return later;
}

/** The event's `start` as the server wants it after the move: on the clock of its own time zone; a whole day at midnight. */
export function startAfterMove(event: CalendarEvent, days: number, minutes: number): string {
  const start = laterOnClock(getEventStartDate(event), days, event.showWithoutTime ? 0 : minutes);
  if (event.showWithoutTime) return format(start, "yyyy-MM-dd'T'00:00:00");
  return formatIsoInTimeZone(fromDisplayDate(start), event.timeZone || getEffectiveTimeZone());
}

/**
 * kitomail (r8i, 27.12.2026): saves an event moved with the finger, the way Bulwark saves one
 * dragged with the mouse: calendar-app.tsx (handleMoveEvent) asks which occurrences of a series
 * move and whether the others are told, and offers to undo it.
 */
export function useKitoCalMove({ canEditEvent, onMoveEvent, currentUserEmails }: {
  canEditEvent?: (event: CalendarEvent) => boolean;
  onMoveEvent?: MoveEventHandler;
  currentUserEmails?: string[];
}): KitoCalMove | undefined {
  const emailsFor = useEventUserEmails(currentUserEmails ?? NO_EMAILS);
  return useMemo(() => onMoveEvent && {
    canMove: (event) => canEditEvent?.(event) ?? true,
    move: async (event, days, minutes) => {
      // Some pages away the store may hold other days only; it saves what it knows.
      const { events } = useCalendarStore.getState();
      const known = events.find((other) => other.id === event.id);
      if (!known) useCalendarStore.setState({ events: [...events, event] });
      const now = known ?? event;
      const start = startAfterMove(now, days, minutes);
      if (start === now.start) return;
      const { updates, sendSchedulingMessages } = movedEventUpdates(now, { start }, emailsFor(now));
      await onMoveEvent(now, updates, sendSchedulingMessages, "move");
    },
  }, [onMoveEvent, canEditEvent, emailsFor]);
}
