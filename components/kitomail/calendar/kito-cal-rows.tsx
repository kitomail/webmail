"use client";

import { useTranslations } from "next-intl";
import { differenceInCalendarDays, format } from "date-fns";
import {
  getEventEndDate,
  getEventStartDate,
  primaryLocationName,
  useCollectionNames,
  useDisplayDateFormatter,
  useSettingsStore,
  type CalendarEvent,
  type CalendarTask,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoEventLook, type KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { daysOf } from "@/components/kitomail/calendar/use-kito-cal-events";

/** kitomail (r8a, 26.12.2026): the lines of a day's list, in "Month: list" and (r8c) in the agenda. */
export type KitoDayPart = "all-day" | "range" | "until";

/** A time of day as the settings want it (24 or 12 hours). */
export function useKitoCalClock(): (date: Date) => string {
  const intl = useDisplayDateFormatter();
  const twelve = useSettingsStore((state) => state.timeFormat) === "12h";
  return (date) => (twelve ? intl.dateTime(date, { hour: "numeric", minute: "2-digit", hour12: true }) : format(date, "HH:mm"));
}

export function KitoEventRow({ event, part, day, data }: { event: CalendarEvent; part: KitoDayPart; day: Date; data: KitoWeekData }) {
  const t = useTranslations("calendar");
  const tAgenda = useTranslations("ux_p3_pim_cal");
  const clock = useKitoCalClock();
  const names = useCollectionNames();
  const { calendar, color, off } = useKitoEventLook(data.calendars, data.emails).event(event);
  const place = primaryLocationName(event) ?? (calendar ? names.calendar(calendar) : "");
  const days = daysOf(event);
  const length = days ? differenceInCalendarDays(days.endDay, days.startDay) + 1 : 1;
  const which = days && length > 1 ? `${differenceInCalendarDays(day, days.startDay) + 1}/${length}` : "";
  return (
    <button type="button" data-kito-kal-zeile="" data-termin={event.id} data-aus={off ? "" : undefined}>
      <span data-uhr="">
        {part === "all-day" && t("events.all_day")}
        {part === "until" && tAgenda("agenda_until", { time: clock(getEventEndDate(event)) })}
        {part === "range" && <>{clock(getEventStartDate(event))}<span>{clock(getEventEndDate(event))}</span></>}
      </span>
      <i aria-hidden="true" style={{ backgroundColor: color }} />
      <span>
        <b dir="auto">{event.title || t("events.no_title")}</b>
        <small dir="auto">{[place, which].filter(Boolean).join(" · ")}</small>
      </span>
    </button>
  );
}

export function KitoTaskRow({ task, data }: { task: CalendarTask; data: KitoWeekData }) {
  const t = useTranslations("calendar");
  const clock = useKitoCalClock();
  const names = useCollectionNames();
  const { calendar, color, off } = useKitoEventLook(data.calendars, data.emails).task(task);
  const due = task.due && !task.showWithoutTime ? new Date(task.due) : null;
  return (
    <button type="button" data-kito-kal-zeile="" data-aufgabe={task.id} data-aus={off ? "" : undefined}>
      <span data-uhr="">{due && !Number.isNaN(due.getTime()) ? clock(due) : ""}</span>
      <i aria-hidden="true" style={{ borderColor: color }} />
      <span>
        <b dir="auto">{task.title || t("tasks.no_title")}</b>
        <small dir="auto">{calendar ? names.calendar(calendar) : ""}</small>
      </span>
    </button>
  );
}
