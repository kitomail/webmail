"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { addDays, addMonths, differenceInCalendarDays, format, startOfMonth } from "date-fns";
import {
  ChevronRight,
  agendaDayPart,
  getEventEndDate,
  getEventStartDate,
  primaryLocationName,
  useCalendarLocale,
  useCalendarStore,
  useCollectionNames,
  useDisplayDateFormatter,
  useSettingsStore,
  type CalendarEvent,
  type CalendarTask,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import type { KitoCalMonthProps } from "@/components/kitomail/calendar/kito-cal-month";
import { byWeek, dayKey, monthKey, parseDay, weeksOfMonth } from "@/components/kitomail/calendar/kito-cal-months";
import { useKitoCalSlot } from "@/components/kitomail/calendar/kito-cal-slot";
import { KitoCalWeek, useKitoEventLook, type KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { useKitoCalToday } from "@/components/kitomail/calendar/use-kito-cal-day";
import { daysOf, useKitoCalEvents, useKitoCalItems, useKitoCalTasks, widenWindow } from "@/components/kitomail/calendar/use-kito-cal-events";
import { useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { useKitoCalPager, useKitoCalSwipe } from "@/components/kitomail/calendar/use-kito-cal-pager";
import { KITO_CAL_OWN_TOUCH, useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

/** The heights the stylesheet draws (px, at the normal font size): a week, and the room under the last one. */
const WEEK_HEIGHT = 46;
const GRID_FOOT = 6;
const PAGES = [-1, 0, 1] as const;
const NO_EMAILS: string[] = [];

/**
 * kitomail (r8a, 26.12.2026): "Month: list". A small month in the head, one week line below the
 * other with dots, and under it what the picked day holds. A swipe over the month turns to the next
 * one, a swipe over the list to the next day. A tap on a day fills the list; its heading opens the day.
 */
export function KitoCalMonthList({
  shown,
  selectedDate,
  events,
  calendars,
  tasks,
  rangeStart,
  rangeEnd,
  windowKey,
  onExtendStart,
  onExtendEnd,
  isLoading = false,
  onVisibleDateChange,
  onSelectEvent,
  onOpenDay,
  onSelectTask,
  onCreateAtTime,
  onJump,
  currentUserEmails,
}: KitoCalMonthProps & { shown: { current: Date | null } }) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const { weekStartsOn } = useCalendarLocale();
  const scale = useKitoCalTextScale();
  const today = useKitoCalToday();
  const slot = useKitoCalSlot();
  const list = useRef<HTMLDivElement>(null);
  const twelve = useSettingsStore((state) => state.timeFormat) === "12h";
  const setSelectedDate = useCalendarStore((state) => state.setSelectedDate);

  const selected = dayKey(selectedDate);
  const month = monthKey(selectedDate);
  const pages = useMemo(() => {
    const first = startOfMonth(parseDay(`${month}-01`));
    return PAGES.map((step) => {
      const date = addMonths(first, step);
      return { key: monthKey(date), first: date, weeks: weeksOfMonth(date, weekStartsOn) };
    });
  }, [month, weekStartsOn]);
  const from = dayKey(pages[0].weeks[0]);
  const to = dayKey(addDays(pages[2].weeks[pages[2].weeks.length - 1], 6));

  const pick = (day: Date) => {
    setSelectedDate(day);
    onVisibleDateChange?.(day);
  };
  /** Another month starts with today, or with its first day. */
  const pickMonth = (date: Date) => pick(monthKey(date) === today.slice(0, 7) ? parseDay(today) : startOfMonth(date));

  // The month that was on screen in the other form stays on screen.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (shown.current && monthKey(shown.current) !== month) pickMonth(shown.current);
  });
  useEffect(() => {
    shown.current = parseDay(`${month}-01`);
  }, [month, shown]);

  // The three months need their events: Bulwark widens its window of days, or starts one here where that ends.
  useEffect(() => {
    if (isLoading) return;
    const before = from < dayKey(rangeStart);
    const after = to > dayKey(rangeEnd);
    widenWindow({ windowKey, rangeStart, rangeEnd, from, to, onExtendStart, onExtendEnd });
    if ((before && !onExtendStart) || (after && !onExtendEnd)) onJump?.(parseDay(selected));
  }, [from, to, windowKey, rangeStart, rangeEnd, isLoading, onExtendStart, onExtendEnd, onJump, selected]);

  const loadedEvents = useKitoCalEvents(events, isLoading, from, to);
  const items = useKitoCalItems(loadedEvents);
  const weekEvents = useMemo(() => byWeek(items, weekStartsOn), [items, weekStartsOn]);
  const dayTasks = useKitoCalTasks(tasks, from, to);
  const calendarMap = useMemo(() => new Map(calendars.map((calendar) => [calendar.id, calendar])), [calendars]);
  const emails = currentUserEmails ?? NO_EMAILS;
  const fullDate = useMemo(() => {
    const full = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return (day: Date) => full.format(day);
  }, [locale]);
  const data = useMemo<KitoWeekData>(
    () => ({ form: "list", today, selected, events: weekEvents, tasks: dayTasks, calendars: calendarMap, emails, fullDate }),
    [today, selected, weekEvents, dayTasks, calendarMap, emails, fullDate],
  );

  const gridHeight = Math.round((pages[1].weeks.length * WEEK_HEIGHT + GRID_FOOT) * scale);
  const dayEvents = useMemo(() => {
    const day = parseDay(selected);
    return items
      .filter((item) => item.startDay <= day && item.endDay >= day)
      .map(({ event }) => ({ event, part: agendaDayPart(event, day) }))
      .sort((a, b) => a.part.sortAt - b.part.sortAt || (a.event.title || "").localeCompare(b.event.title || ""));
  }, [items, selected]);
  const due = dayTasks.get(selected) ?? [];

  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [selected]);
  // The view starts below the small month: what stands above the list (a notice) as well.
  useLayoutEffect(() => {
    const view = list.current?.parentElement;
    view?.style.setProperty("--kal-fach", `${gridHeight}px`);
    return () => { view?.style.removeProperty("--kal-fach"); };
  }, [gridHeight]);
  useKitoCalSwipe(list, (step) => pick(addDays(parseDay(selected), step)));
  useKitoCalPress(list, {
    onTap: (target) => {
      const row = target.closest<HTMLElement>("[data-kito-kal-zeile]");
      if (row?.dataset.termin !== undefined) {
        const found = dayEvents.find(({ event }) => event.id === row.dataset.termin);
        if (found) onSelectEvent(found.event, row.getBoundingClientRect());
      } else if (row?.dataset.aufgabe !== undefined) {
        const task = due.find(({ id }) => id === row.dataset.aufgabe);
        if (task) onSelectTask?.(task);
      } else if (target.closest("[data-kito-kal-tagname]")) {
        onOpenDay?.(parseDay(selected));
      }
    },
    onPress: onCreateAtTime && ((target) => {
      if (!target.closest("[data-kito-kal-zeile]")) onCreateAtTime(parseDay(selected));
    }),
  });

  const heading = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(parseDay(selected));

  return (
    <>
      {slot && createPortal(
        <MonthPager
          pages={pages}
          height={gridHeight}
          scale={scale}
          data={data}
          onPick={pick}
          onTurn={(step) => pickMonth(addMonths(pages[1].first, step))}
          onCreate={onCreateAtTime}
        />,
        slot,
      )}
      <div
        ref={list}
        data-kito-kal-liste=""
        role="group"
        aria-label={heading}
        className="min-h-0 flex-1 overflow-y-auto"
        style={{ "--kal-t": scale, "--kal-uhr": twelve ? "78px" : "58px" } as CSSProperties}
        {...KITO_CAL_OWN_TOUCH}
      >
        <div data-kito-kal-inhalt="">
          <button type="button" data-kito-kal-tagname="">
            <span>{heading}</span>
            <ChevronRight aria-hidden="true" />
          </button>
          {dayEvents.map(({ event, part }) => (
            <EventRow key={event.id} event={event} part={part.kind} day={parseDay(selected)} data={data} />
          ))}
          {due.map((task) => <TaskRow key={`${task.id}-${task.due}`} task={task} data={data} />)}
          {dayEvents.length + due.length === 0 && <p data-kito-kal-leer="">{t("events.no_events")}</p>}
        </div>
      </div>
    </>
  );
}

/** The small month in the head, between the one before and the next. */
function MonthPager({ pages, height, scale, data, onPick, onTurn, onCreate }: {
  pages: { key: string; first: Date; weeks: Date[] }[];
  height: number;
  scale: number;
  data: KitoWeekData;
  onPick: (day: Date) => void;
  onTurn: (step: -1 | 1) => void;
  onCreate?: (day: Date) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  useKitoCalPager(frame, track, pages[1].key, onTurn);
  const dayOf = (target: Element) => target.closest<HTMLElement>("[data-kito-kal-tag]")?.dataset.kitoKalTag;
  useKitoCalPress(frame, {
    onTap: (target) => {
      const day = dayOf(target);
      if (day) onPick(parseDay(day));
    },
    onPress: onCreate && ((target) => {
      const day = dayOf(target);
      if (day) onCreate(parseDay(day));
    }),
  });
  return (
    <div
      ref={frame}
      data-kito-kal-fenster=""
      style={{ height, "--kal-t": scale, "--kal-wo": `${Math.round(WEEK_HEIGHT * scale)}px` } as CSSProperties}
      {...KITO_CAL_OWN_TOUCH}
    >
      <div ref={track} data-kito-kal-bahn="">
        {pages.map((page, i) => (
          // Only the month in the middle is there to read and to tap.
          <div key={page.key} inert={i !== 1} style={{ insetInlineStart: `${(i - 1) * 100}%` }}>
            {page.weeks.map((first) => <KitoCalWeek key={first.getTime()} first={first} month={page.key} data={data} />)}
          </div>
        ))}
      </div>
    </div>
  );
}

function useClock(): (date: Date) => string {
  const intl = useDisplayDateFormatter();
  const twelve = useSettingsStore((state) => state.timeFormat) === "12h";
  return (date) => (twelve ? intl.dateTime(date, { hour: "numeric", minute: "2-digit", hour12: true }) : format(date, "HH:mm"));
}

function EventRow({ event, part, day, data }: { event: CalendarEvent; part: "all-day" | "range" | "until"; day: Date; data: KitoWeekData }) {
  const t = useTranslations("calendar");
  const tAgenda = useTranslations("ux_p3_pim_cal");
  const clock = useClock();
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

function TaskRow({ task, data }: { task: CalendarTask; data: KitoWeekData }) {
  const t = useTranslations("calendar");
  const clock = useClock();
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
