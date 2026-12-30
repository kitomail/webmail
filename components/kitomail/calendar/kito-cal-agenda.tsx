"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { addDays, startOfWeek } from "date-fns";
import {
  KITO_FOOT_AWAY,
  agendaDayPart,
  kitoHeadAway,
  kitoHeadRest,
  useCalendarLocale,
  useDisplayDateFormatter,
  useSettingsStore,
  type CalendarAgendaViewProps,
  type CalendarEvent,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoCalSlotHeight, useKitoCalViewData } from "@/components/kitomail/calendar/kito-cal-data";
import { dayKey, parseDay, rowIndexAt, rowsBetween, type KitoCalItem, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { leaveKitoCalPlace, takeKitoCalPlace } from "@/components/kitomail/calendar/kito-cal-place";
import { KitoEventRow, type KitoDayPart } from "@/components/kitomail/calendar/kito-cal-rows";
import { setKitoCalShown, useKitoCalShown } from "@/components/kitomail/calendar/kito-cal-shown";
import { useKitoCalSlot } from "@/components/kitomail/calendar/kito-cal-slot";
import { KITO_STRIP_HEIGHT, KitoCalStrip } from "@/components/kitomail/calendar/kito-cal-strip";
import type { KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { isKitoCalOut } from "@/components/kitomail/calendar/use-kito-cal-near";
import { useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { KITO_CAL_OWN_TOUCH, useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

/** The heights the stylesheet draws (px, at the normal font size): a day's heading, an event, "No events". */
const HEADING = 42;
const ROW = 66;
const EMPTY = 48;
/** Days are drawn this far around the screen (px), new ones at rest where possible (as in the month). */
const AHEAD = 1600;
const MARGIN = 400;
/** Nearer than this to an end of what is loaded, more days are asked for (px). */
const NEAR_END = 1200;
/** How long the list must stand still before it counts as at rest (ms). */
const REST_MS = 160;
/** Days before and after the day it opens on, asked for at once. */
const BEFORE = 30;

export interface KitoAgendaDay {
  key: string;
  day: Date;
  entries: { item: KitoCalItem<CalendarEvent>; part: KitoDayPart }[];
  top: number;
  height: number;
}

/**
 * The days of the agenda from `from` to `to` (yyyy-MM-dd) with their place in the list: those with
 * events, and those in `always` (today, the picked day) also without.
 */
export function layoutAgenda(items: KitoCalItem<CalendarEvent>[], from: string, to: string, always: string[], size: { heading: number; row: number; empty: number }): KitoAgendaDay[] {
  const days = new Map<string, { item: KitoCalItem<CalendarEvent>; part: KitoDayPart; sortAt: number }[]>();
  for (const key of always) if (key >= from && key <= to) days.set(key, []);
  const first = parseDay(from);
  const last = parseDay(to);
  for (const item of items) {
    for (let day = item.startDay < first ? first : item.startDay; day <= item.endDay && day <= last; day = addDays(day, 1)) {
      const key = dayKey(day);
      const { kind, sortAt } = agendaDayPart(item.event, day);
      const list = days.get(key);
      if (list) list.push({ item, part: kind, sortAt });
      else days.set(key, [{ item, part: kind, sortAt }]);
    }
  }
  let top = 0;
  return [...days.keys()].sort().map((key) => {
    const entries = days.get(key)!.sort((a, b) => a.sortAt - b.sortAt || a.item.title.localeCompare(b.item.title));
    const height = size.heading + (entries.length > 0 ? entries.length * size.row : size.empty);
    const day = { key, day: parseDay(key), entries, top, height };
    top += height;
    return day;
  });
}

/**
 * kitomail (r8c, 26.12.2026): the agenda on the phone: day by day what there is, with the week in
 * the head to pick a day from. The day at the head is the marked one. Every line has the same
 * height, so a day's place is known without drawing it, and only the days near the screen are drawn.
 */
export function KitoCalAgenda(props: CalendarAgendaViewProps & {
  selectedDate: Date;
  onJump?: (date: Date) => void;
  onCreateAtTime?: (start: Date) => void;
}) {
  const { focus, events, calendars, rangeStart, rangeEnd, windowKey, onExtendStart, onExtendEnd, isLoading = false, onVisibleDateChange, onSelectEvent, currentUserEmails, selectedDate, onJump, onCreateAtTime } = props;
  const { weekStartsOn } = useCalendarLocale();
  const scale = useKitoCalTextScale();
  const twelve = useSettingsStore((state) => state.timeFormat) === "12h";
  const list = useRef<HTMLDivElement>(null);
  const slot = useKitoCalSlot();
  const picked = dayKey(focus.date);

  // The events of all days Bulwark holds; the kept ones until those are loaded.
  const from = dayKey(rangeStart);
  const to = dayKey(rangeEnd);
  const { data, items } = useKitoCalViewData({ form: "list", events, calendars, isLoading, from, to, weekStartsOn, currentUserEmails });

  const size = useMemo(() => ({ heading: Math.round(HEADING * scale), row: Math.round((ROW - 18) * scale) + 18, empty: Math.round(EMPTY * scale) }), [scale]);
  const days = useMemo(() => layoutAgenda(items, from, to, [data.today, picked], size), [items, from, to, data.today, picked, size]);
  const length = days.length > 0 ? days[days.length - 1].top + days[days.length - 1].height : 0;

  const place = useRef<{ key: string; offset: number } | null>(null);
  const height = useRef(0);
  const [drawn, setDrawn] = useState<[number, number]>([-AHEAD, 2 * AHEAD]);
  const [a, b] = days.length > 0 ? rowsBetween(days, drawn[0], drawn[1]) : [0, -1];
  const drawnNow = useRef(drawn);
  useLayoutEffect(() => {
    drawnNow.current = drawn;
  }, [drawn]);
  const draw = useCallback((top: number, margin: number) => {
    const [start, end] = drawnNow.current;
    if (start > top - margin || end < top + height.current + margin) setDrawn([top - AHEAD, top + height.current + AHEAD]);
  }, []);

  // As tall as the way the head goes up without the search pill: that much more of the list is in sight then.
  const lift = useRef<HTMLDivElement>(null);
  const read = useCallback(() => {
    const el = list.current;
    if (!el || days.length === 0 || isKitoCalOut(el)) return;
    const top = el.scrollTop;
    // The day whose heading stands right under the head, which is the one marked in the head's week.
    const away = !!lift.current && !!document.querySelector("[data-kito-kal-kopf][data-kito-kal-weg]");
    const day = days[rowIndexAt(days, top - (away ? lift.current!.offsetHeight : 0) + 1)];
    place.current = { key: day.key, offset: top - day.top };
    setKitoCalShown(day.day);
    draw(top, MARGIN);
  }, [days, draw]);

  // More days at either end once a finger has moved the list there; one step each time.
  const moved = useRef(false);
  const ownJump = useRef(false);
  const rest = useCallback(() => {
    const el = list.current;
    if (!el || !place.current || isKitoCalOut(el)) return;
    draw(el.scrollTop, AHEAD / 2);
    onVisibleDateChange?.(parseDay(place.current.key));
    if (!moved.current || isLoading) return;
    const atStart = el.scrollTop < NEAR_END;
    const atEnd = length - el.scrollTop - height.current < NEAR_END;
    if (!atStart && !atEnd) return;
    moved.current = false;
    if (atStart) onExtendStart?.();
    if (atEnd) onExtendEnd?.();
    // Bulwark's window ends here: a new one around the day on screen.
    if (((atStart && !onExtendStart) || (atEnd && !onExtendEnd)) && onJump && place.current.key !== picked) {
      ownJump.current = true;
      onJump(parseDay(place.current.key));
    }
  }, [draw, isLoading, length, onExtendStart, onExtendEnd, onJump, onVisibleDateChange, picked]);
  const latest = useRef({ read, rest });
  useEffect(() => {
    latest.current = { read, rest };
  });

  const frame = useRef<number | null>(null);
  const still = useRef<ReturnType<typeof setTimeout> | null>(null);
  const own = useRef(-1);
  const onScroll = useCallback(() => {
    // Put in place by the view itself: no finger asked for more days.
    if (Math.abs((list.current?.scrollTop ?? 0) - own.current) > 1) moved.current = true;
    frame.current ??= requestAnimationFrame(() => {
      frame.current = null;
      latest.current.read();
    });
    if (still.current) clearTimeout(still.current);
    still.current = setTimeout(() => {
      still.current = null;
      latest.current.rest();
    }, REST_MS);
  }, []);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (still.current) clearTimeout(still.current);
    setKitoCalShown(null);
  }, []);

  // The month before and after the picked day are loaded from the start.
  useEffect(() => {
    if (isLoading) return;
    if (dayKey(addDays(parseDay(picked), -BEFORE)) < from) onExtendStart?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each window
  }, [windowKey, isLoading]);

  // Another day was picked (the week in the head, Today, a saved event): the list goes there.
  const nonce = useRef<number | null>(null);
  const openedAt = useRef("");
  const bars = useRef(false);
  useLayoutEffect(() => {
    if (nonce.current === focus.nonce) return;
    const opening = nonce.current === null;
    nonce.current = focus.nonce;
    if (ownJump.current) {
      ownJump.current = false;
      return;
    }
    if (!opening) {
      place.current = { key: picked, offset: 0 };
      kitoHeadRest();
      return;
    }
    const back = takeKitoCalPlace("agenda");
    openedAt.current = back?.exact ?? dayKey(selectedDate);
    bars.current = !!back?.away;
    place.current = { key: openedAt.current, offset: back?.offset ?? 0 };
  });
  // Laid out anew (events have come, more days, another font size): the same day stays where it was.
  useLayoutEffect(() => {
    const el = list.current;
    const kept = place.current;
    if (!el || !kept || days.length === 0) return;
    height.current = Math.max(0, el.clientHeight - parseFloat(getComputedStyle(el).paddingTop || "0"));
    const day = days.find(({ key }) => key >= kept.key) ?? days[days.length - 1];
    const top = day.top + (day.key === kept.key ? kept.offset : 0);
    if (Math.abs(el.scrollTop - top) > 0.5) el.scrollTop = top;
    own.current = el.scrollTop;
    read();
  }, [days, size, focus.nonce, read]);

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (bars.current && list.current) kitoHeadAway(list.current);
    if (picked === openedAt.current || !onJump) return;
    // Bulwark goes there as well; the list is there already.
    ownJump.current = true;
    onJump(parseDay(openedAt.current));
  });
  // r8j: Back finds the list at the same place.
  useLayoutEffect(() => () => {
    if (!place.current) return;
    const { key, offset } = place.current;
    const month = key.slice(0, 7);
    leaveKitoCalPlace({ view: "agenda", month, offset, shown: [month], away: document.body.hasAttribute(KITO_FOOT_AWAY), exact: key });
  }, []);

  const stripHeight = Math.round(KITO_STRIP_HEIGHT.list * scale);
  useKitoCalSlotHeight(list, stripHeight);

  useKitoCalPress(list, {
    onTap: (target) => {
      const row = target.closest<HTMLElement>("[data-termin]");
      const event = row && events.find(({ id }) => id === row.dataset.termin);
      if (event) onSelectEvent(event, row.getBoundingClientRect());
    },
    onPress: onCreateAtTime && ((target) => {
      const day = target.closest<HTMLElement>("[data-kito-kal-abschnitt]")?.dataset.kitoKalAbschnitt;
      if (day && !target.closest("[data-termin]")) onCreateAtTime(parseDay(day));
    }),
  });

  return (
    <>
      {slot && createPortal(
        <KitoAgendaStrip height={stripHeight} scale={scale} data={data} selectedDate={selectedDate} weekStartsOn={weekStartsOn} onJump={onJump} onCreate={onCreateAtTime} />,
        slot,
      )}
      <div
        ref={list}
        data-kito-kal-agenda=""
        className="min-h-0 flex-1 overflow-y-auto"
        onScroll={onScroll}
        style={{ "--kal-t": scale, "--kal-uhr": twelve ? "78px" : "58px", "--kal-na": `${size.heading}px`, "--kal-ze": `${size.row}px`, "--kal-le": `${size.empty}px` } as CSSProperties}
        {...KITO_CAL_OWN_TOUCH}
      >
        <div ref={lift} data-kito-kal-hub="" aria-hidden="true" />
        <div data-kito-kal-laenge="" style={{ height: length }}>
          {days.slice(a, b + 1).map((day) => <KitoAgendaSection key={day.key} day={day} data={data} />)}
        </div>
        <div data-kito-kal-ende="" aria-hidden="true" />
      </div>
    </>
  );
}

/** The week in the head with the day the list is at. Alone in following it, so that the list is not drawn anew. */
function KitoAgendaStrip({ height, scale, data, selectedDate, weekStartsOn, onJump, onCreate }: {
  height: number;
  scale: number;
  data: KitoWeekData;
  selectedDate: Date;
  weekStartsOn: WeekStart;
  onJump?: (date: Date) => void;
  onCreate?: (day: Date) => void;
}) {
  const shown = useKitoCalShown();
  const at = dayKey(shown ?? selectedDate);
  const firstOfWeek = startOfWeek(parseDay(at), { weekStartsOn }).getTime();
  const weeks = useMemo(() => [-7, 0, 7].map((step) => addDays(new Date(firstOfWeek), step)), [firstOfWeek]);
  return (
    <KitoCalStrip
      weeks={weeks}
      height={height}
      week={height}
      scale={scale}
      data={data}
      selected={at}
      onPick={(day) => onJump?.(day)}
      onTurn={(step) => onJump?.(addDays(parseDay(at), step * 7))}
      onCreate={onCreate}
    />
  );
}

/** Kept as it is while the list moves on to another day: only the mark in the head changes then. */
const KitoAgendaSection = memo(function KitoAgendaSection({ day: { key, day, entries, top, height }, data }: { day: KitoAgendaDay; data: KitoWeekData }) {
  const t = useTranslations("calendar");
  const intl = useDisplayDateFormatter();
  const tomorrow = dayKey(addDays(parseDay(data.today), 1));
  const near = key === data.today ? t("events.today_header") : key === tomorrow ? t("events.tomorrow_header") : null;
  const date = intl.dateTime(day, { weekday: "long", day: "numeric", month: "long" });
  return (
    <section data-kito-kal-abschnitt={key} aria-label={near ? `${near}, ${date}` : date} style={{ top, height }}>
      <h3 data-kito-kal-tagzeile="">{near && <b>{near}</b>}<span>{date}</span></h3>
      {entries.map(({ item, part }) => <KitoEventRow key={item.event.id} event={item.event} part={part} day={day} data={data} />)}
      {entries.length === 0 && <p data-kito-kal-leer="">{t("events.no_events")}</p>}
    </section>
  );
});
