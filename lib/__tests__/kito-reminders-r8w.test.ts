import { describe, expect, it } from 'vitest';
import { alertRowToOffset, alertsToRows, computeFireTime, describeAlert, newAlertRow, rowsToAlerts } from '@/lib/calendar-alerts';
import {
  kitoChoiceOf, kitoFreshAlerts, kitoLeadCalendar, kitoNineOffset, kitoNineUnit, kitoReminderCalendars, kitoReminderChoices,
  kitoReminderValue, kitoRowFor, kitoUnitChoices, kitoWithDefaultReminder, kitoWithUnit,
} from '@/lib/kito-reminders';
import type { Calendar, CalendarEvent, CalendarEventAlert } from '@/lib/jmap/types';

// kitomail r8w (29.12.2026): one default reminder for all calendars, all-day events at nine.

const alert = (offset: string, action: 'display' | 'email' = 'display'): CalendarEventAlert =>
  ({ '@type': 'Alert', trigger: { '@type': 'OffsetTrigger', offset, relativeTo: 'start' }, action, acknowledged: null, relatedTo: null });
const cal = (id: string, extra: Partial<Calendar> = {}) => ({ id, name: id, isDefault: false, isShared: false, ...extra }) as Calendar;
const H = 3_600_000;

describe('reminders of all-day events', () => {
  it('come at nine: on the day, days and weeks before', () => {
    const offsets = kitoReminderChoices(true).map((c) => alertRowToOffset(c));
    expect(offsets).toEqual(['PT9H', '-PT15H', '-P1DT15H', '-P6DT15H']);
    const event = { start: '2027-01-14T00:00:00', showWithoutTime: true, utcStart: null } as unknown as CalendarEvent;
    const at = offsets.map((offset) => new Date(computeFireTime(event, { '@type': 'OffsetTrigger', offset: offset!, relativeTo: 'start' })!));
    expect(at.map((d) => [d.getDate(), d.getHours(), d.getMinutes()])).toEqual([[14, 9, 0], [13, 9, 0], [12, 9, 0], [7, 9, 0]]);
  });

  it('are read back however the server writes the duration, and only for all-day events', () => {
    for (const offset of ['-P1DT15H', '-PT39H', '-PT2340M']) expect(describeAlert(alert(offset), true)).toEqual({ value: 2, unit: 'days', nine: true, action: 'display' });
    expect(describeAlert(alert('PT9H'), true)).toEqual({ value: 0, unit: 'at_time', nine: true, action: 'display' });
    expect(describeAlert(alert('PT9H'))).toBeNull();
    expect(describeAlert(alert('-PT15H'))).toEqual({ value: 15, unit: 'hours', action: 'display' });
    // Midnight ones, from before or another app, stay what they are.
    expect(describeAlert(alert('-P1D'), true)).toEqual({ value: 1, unit: 'days', action: 'display' });
  });

  it('round-trip through rows for every amount', () => {
    for (let days = 0; days <= 40; days += 1) {
      const unit = kitoNineUnit((9 - 24 * days) * H)!;
      const offset = kitoNineOffset(unit)!;
      const { rows } = alertsToRows({ a: alert(offset) }, true);
      expect(Object.values(rowsToAlerts(rows))[0].trigger).toMatchObject({ offset });
    }
    expect(kitoNineOffset({ value: 0, unit: 'days' })).toBeNull();
    expect(kitoNineUnit(8 * H)).toBeNull();
    expect(kitoNineUnit(33 * H)).toBeNull();
  });
});

describe('the reminder menu', () => {
  it('knows its own values; several, e-mail and unusual ones are „current“', () => {
    for (const allDay of [false, true]) {
      for (const c of kitoReminderChoices(allDay)) {
        const value = kitoReminderValue([{ ...c, action: 'display' }], 0, allDay);
        expect(kitoChoiceOf(value, allDay)).toEqual(c);
      }
    }
    expect(kitoReminderValue([], 0, false)).toBe('none');
    expect(kitoReminderValue([], 1, false)).toBe('current');
    expect(kitoReminderValue([newAlertRow(45, 'minutes')], 0, false)).toBe('current');
    expect(kitoReminderValue([newAlertRow(15, 'minutes', 'email')], 0, false)).toBe('current');
    expect(kitoReminderValue([newAlertRow(15, 'minutes'), newAlertRow(1, 'days')], 0, false)).toBe('current');
    // Midnight, the day before: not the menu's nine o'clock.
    expect(kitoReminderValue([newAlertRow(1, 'days')], 0, true)).toBe('current');
  });

  it('a reminder follows the event from timed to all day and back; an untouched one stays', () => {
    const quarter = newAlertRow(15, 'minutes');
    expect(kitoRowFor(quarter, false)).toBe(quarter);
    expect(kitoRowFor(quarter, true)).toMatchObject({ unit: 'at_time', value: 0, nine: true });
    const day = kitoRowFor(newAlertRow(1, 'days'), true);
    expect(alertRowToOffset(day)).toBe('-PT15H');
    expect(alertRowToOffset(kitoRowFor(day, false))).toBe('-P1D');
    const midnight = alertsToRows({ a: alert('-P1D') }, true).rows[0];
    expect(alertRowToOffset(kitoRowFor(midnight, true))).toBe('-P1D');
  });

  it('the unit menu keeps an unusual unit until another is picked', () => {
    const midnight = alertsToRows({ a: alert('-P1D') }, true).rows[0];
    expect(kitoUnitChoices(midnight, true).map((u) => u.value)).toEqual(['days', 'at_time-9', 'days-9', 'weeks-9']);
    expect(alertRowToOffset(kitoWithUnit(midnight, 'days-9'))).toBe('-PT15H');
    expect(kitoUnitChoices(newAlertRow(5, 'minutes'), false).map((u) => u.value)).toEqual(['at_time', 'minutes', 'hours', 'days', 'weeks']);
  });
});

describe('the calendars it is for', () => {
  const calendars = [cal('a', { localAccountId: 'one' }), cal('b', { isDefault: true, localAccountId: 'two' }), cal('c', { isDefault: true, localAccountId: 'one' }), cal('s', { isShared: true }), cal('feed')];
  const own = kitoReminderCalendars(calendars, (id) => id === 'feed');

  it('leaves out shared calendars and feeds, and shows the signed-in account\'s default one', () => {
    expect(own.map((c) => c.id)).toEqual(['a', 'b', 'c']);
    expect(kitoLeadCalendar(own, 'one')?.id).toBe('c');
    expect(kitoLeadCalendar(own, 'two')?.id).toBe('b');
    expect(kitoLeadCalendar([])).toBeUndefined();
  });

  it('gives a new calendar the same reminders under ids of their own', () => {
    const lead = cal('x', { isDefault: true, defaultAlertsWithTime: { t1: alert('-PT15M') }, defaultAlertsWithoutTime: { d1: alert('-PT15H') } });
    const made = kitoWithDefaultReminder<Partial<Calendar>>([lead], { name: 'Neu' });
    expect(Object.values(made.defaultAlertsWithTime!)).toEqual([alert('-PT15M')]);
    expect(Object.values(made.defaultAlertsWithoutTime!)).toEqual([alert('-PT15H')]);
    expect(Object.keys({ ...made.defaultAlertsWithTime, ...made.defaultAlertsWithoutTime, t1: 1, d1: 1 })).toHaveLength(4);
    const plain = { name: 'Neu' };
    expect(kitoWithDefaultReminder([cal('x', { isDefault: true, defaultAlertsWithTime: {}, defaultAlertsWithoutTime: null })], plain)).toEqual(plain);
    expect(kitoWithDefaultReminder([lead], { name: 'Neu', defaultAlertsWithTime: {} })).toEqual({ name: 'Neu', defaultAlertsWithTime: {} });
  });

  it('never makes the same id twice, nor one the server refuses', () => {
    const ids = Array.from({ length: 200 }, () => Object.keys(kitoFreshAlerts([alert('PT0S'), alert('-PT5M')], 'timed'))).flat();
    expect(new Set(ids).size).toBe(400);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{1,255}$/);
    expect(kitoFreshAlerts([], 'allday')).toEqual({});
  });
});
