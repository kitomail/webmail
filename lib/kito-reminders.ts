import type { AlertRow, AlertUnit } from '@/lib/calendar-alerts';
import type { Calendar, CalendarEventAlert } from '@/lib/jmap/types';

/**
 * kitomail (29.12.2026, r8w): one default reminder for all calendars, and a menu to pick a
 * reminder from. Reminders for all-day events come at nine in the morning, not at midnight.
 * Nothing here imports a store or calendar-alerts (which asks this file about nine o'clock).
 */

const HOUR = 3_600_000;
const NINE = 9 * HOUR;
const DAY = 24 * HOUR;

type Amount = Pick<AlertRow, 'value' | 'unit'>;

/** An offset from an all-day event's midnight, in ms, that ends at nine: which day it is. Null for any other. */
export function kitoNineUnit(ms: number | null): Amount | null {
  if (ms === null) return null;
  const days = (NINE - ms) / DAY;
  if (!Number.isInteger(days) || days < 0) return null;
  if (days === 0) return { value: 0, unit: 'at_time' };
  return days % 7 === 0 ? { value: days / 7, unit: 'weeks' } : { value: days, unit: 'days' };
}

/** The offset for nine in the morning, that many days before an all-day event (0: on the day). */
export function kitoNineOffset({ value, unit }: Amount): string | null {
  if (unit === 'at_time') return 'PT9H';
  const days = Math.floor(value) * (unit === 'weeks' ? 7 : 1);
  if (!Number.isFinite(days) || days <= 0) return null;
  return days === 1 ? '-PT15H' : `-P${days - 1}DT15H`;
}

type Choice = Amount & { nine?: boolean };
const TIMED: Choice[] = [
  { value: 0, unit: 'at_time' },
  { value: 5, unit: 'minutes' }, { value: 10, unit: 'minutes' }, { value: 15, unit: 'minutes' }, { value: 30, unit: 'minutes' },
  { value: 1, unit: 'hours' }, { value: 2, unit: 'hours' },
  { value: 1, unit: 'days' }, { value: 2, unit: 'days' }, { value: 1, unit: 'weeks' },
];
const ALL_DAY: Choice[] = [
  { value: 0, unit: 'at_time', nine: true },
  { value: 1, unit: 'days', nine: true }, { value: 2, unit: 'days', nine: true }, { value: 1, unit: 'weeks', nine: true },
];

/** The reminders the menu offers; everything else is „Anpassen“. */
export const kitoReminderChoices = (allDay: boolean): Choice[] => (allDay ? ALL_DAY : TIMED);

const keyOf = (c: Choice) => `${c.value}-${c.unit}${c.nine ? '-9' : ''}`;
export const kitoChoiceKey = keyOf;

/** What the menu shows as chosen: a reminder it offers, none, or „current“ for one it doesn't. */
export function kitoReminderValue(rows: Omit<AlertRow, 'id'>[], keptCount: number, allDay: boolean): string {
  if (keptCount > 0 || rows.length > 1) return 'current';
  if (rows.length === 0) return 'none';
  const key = keyOf(rows[0]);
  return rows[0].action === 'display' && kitoReminderChoices(allDay).some((c) => keyOf(c) === key) ? key : 'current';
}

export const kitoChoiceOf = (value: string, allDay: boolean): Choice | undefined => kitoReminderChoices(allDay).find((c) => keyOf(c) === value);

/** The units a reminder's own menu offers. All-day events: days and weeks at nine, and the row's own if it is another. */
export function kitoUnitChoices(row: Omit<AlertRow, 'id'>, allDay: boolean): { value: string; unit: AlertUnit; nine: boolean }[] {
  const units: AlertUnit[] = allDay ? ['at_time', 'days', 'weeks'] : ['at_time', 'minutes', 'hours', 'days', 'weeks'];
  const list = units.map((unit) => ({ value: kitoUnitValue({ unit, nine: allDay }), unit, nine: allDay }));
  const own = kitoUnitValue(row);
  return list.some((u) => u.value === own) ? list : [{ value: own, unit: row.unit, nine: !!row.nine }, ...list];
}
export const kitoUnitValue = (row: { unit: AlertUnit; nine?: boolean }) => (row.nine ? `${row.unit}-9` : row.unit);
export function kitoWithUnit<R extends Omit<AlertRow, 'id'>>(row: R, value: string): R {
  const nine = value.endsWith('-9');
  const unit = (nine ? value.slice(0, -2) : value) as AlertUnit;
  return { ...row, unit, nine: nine || undefined, value: unit === 'at_time' ? 0 : row.value || 1 };
}

/**
 * A reminder made for a timed event, once the event is all day, and back: days and weeks stay
 * and come at nine, minutes and hours become nine on the day itself. Untouched otherwise.
 */
export function kitoRowFor<R extends AlertRow>(row: R, allDay: boolean): R {
  if ((row.allDay ?? false) === allDay) return row;
  if (!allDay) return { ...row, nine: undefined, allDay };
  return row.unit === 'days' || row.unit === 'weeks'
    ? { ...row, nine: true, allDay }
    : { ...row, unit: 'at_time', value: 0, nine: true, allDay };
}

/** The calendars the default reminder is for: the user's own, not subscribed feeds, not shared ones. */
export function kitoReminderCalendars(calendars: Calendar[], isSubscription: (id: string) => boolean): Calendar[] {
  return calendars.filter((c) => !c.isShared && !isSubscription(c.id));
}

/** The one whose reminders are shown for all: the signed-in account's default calendar. */
export function kitoLeadCalendar(own: Calendar[], localAccountId?: string | null): Calendar | undefined {
  const mine = own.filter((c) => !c.localAccountId || !localAccountId || c.localAccountId === localAccountId);
  return mine.find((c) => c.isDefault) ?? mine[0] ?? own[0];
}

export type KitoDefaultAlerts = Partial<Pick<Calendar, 'defaultAlertsWithTime' | 'defaultAlertsWithoutTime'>>;

/** The same reminders under ids of their own: the server wants every default reminder's id once per account (#1435). An empty list is {}. */
export function kitoFreshAlerts(alerts: CalendarEventAlert[], list: 'timed' | 'allday'): Record<string, CalendarEventAlert> {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return Object.fromEntries(alerts.map((alert, i) => [`kito-${list}-${stamp}-${i + 1}`, structuredClone(alert)]));
}

/** A calendar about to be made, with the reminders the user's other calendars have. */
export function kitoWithDefaultReminder<T extends Partial<Calendar>>(own: Calendar[], calendar: T): T {
  if (calendar.defaultAlertsWithTime || calendar.defaultAlertsWithoutTime) return calendar;
  const lead = kitoLeadCalendar(own);
  const timed = Object.values(lead?.defaultAlertsWithTime ?? {});
  const allDay = Object.values(lead?.defaultAlertsWithoutTime ?? {});
  return {
    ...calendar,
    ...(timed.length > 0 ? { defaultAlertsWithTime: kitoFreshAlerts(timed, 'timed') } : {}),
    ...(allDay.length > 0 ? { defaultAlertsWithoutTime: kitoFreshAlerts(allDay, 'allday') } : {}),
  };
}
