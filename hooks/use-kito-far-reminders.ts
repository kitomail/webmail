import { useEffect, useRef, type RefObject } from 'react';
import { format } from 'date-fns';
import { getEffectiveAlerts, parseAlertOffset } from '@/lib/calendar-alerts';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { CalendarEvent } from '@/lib/jmap/types';
import { changesAnyType, subscribePushStateChanges } from '@/lib/push-events';
import { expandRecurringEvents } from '@/lib/recurrence-expansion';
import { useCalendarStore } from '@/stores/calendar-store';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Bulwark reads the next 24 hours for reminders; a little overlap leaves no gap. */
const FROM_MS = 23 * HOUR;
/** Two weeks before, the furthest anyone usually asks for, and the hours of an all-day event. */
const TO_MS = 15 * DAY;
const FIRST_MS = 30_000;
const CHECK_MS = 5 * MINUTE;
const EVERY_MS = HOUR;

const reachesFar = (alerts: CalendarEvent['alerts'] | undefined) => Object.values(alerts ?? {}).some((alert) =>
  alert?.action === 'display' && alert.trigger?.['@type'] === 'OffsetTrigger' && (parseAlertOffset(alert.trigger.offset ?? '') ?? 0) < -FROM_MS);

/**
 * kitomail (29.12.2026, r8w): the events whose reminder comes more than a day before they start
 * („2 Tage vorher“, „1 Woche vorher“). Bulwark's reminders know only the events of the next
 * 24 hours and those on the calendar's screen, so such a reminder came only while its week was
 * open. Read once an hour, and within five minutes after a change; only events with such a
 * reminder are kept.
 */
export function useKitoFarReminders(client: IJMAPClient | null, active: boolean): RefObject<CalendarEvent[]> {
  const events = useRef<CalendarEvent[]>([]);
  useEffect(() => {
    // Another account's events never remind in this one.
    events.current = [];
    if (!client || !active) return;
    let gone = false;
    let readAt = 0;
    let changed = false;
    const read = async () => {
      const now = Date.now();
      if (!changed && now - readAt < EVERY_MS) return;
      readAt = now;
      changed = false;
      try {
        const found = await client.queryCalendarEvents({ after: new Date(now + FROM_MS).toISOString(), before: new Date(now + TO_MS).toISOString() });
        if (gone) return;
        const { calendars } = useCalendarStore.getState();
        const far = found.filter((event) => reachesFar(getEffectiveAlerts(event, calendars)));
        const stamp = (ms: number) => format(new Date(ms), "yyyy-MM-dd'T'HH:mm:ss");
        events.current = far.length > 0 ? expandRecurringEvents(far, stamp(now + FROM_MS - DAY), stamp(now + TO_MS + DAY)) : [];
      } catch {
        changed = true;
      }
    };
    const first = setTimeout(() => void read(), FIRST_MS);
    const timer = setInterval(() => void read(), CHECK_MS);
    const stop = subscribePushStateChanges((change, _client, role) => {
      if (role === 'active' && changesAnyType(change, ['CalendarEvent'])) changed = true;
    });
    return () => { gone = true; clearTimeout(first); clearInterval(timer); stop(); events.current = []; };
  }, [client, active]);
  return events;
}
