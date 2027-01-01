"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { addDays } from "date-fns";
import {
  HiddenEventsIndicator,
  agendaDayPart,
  clipToDisplayHours,
  displayNow,
  endAfterEventLength,
  getEventEndDate,
  getEventStartDate,
  isTimedEventFullDayOnDate,
  layoutOverlappingEvents,
  partitionByDisplayHours,
  useDisplayDateFormatter,
  useSettingsStore,
  type CalendarEvent,
  type DisplayHours,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { itemsAround } from "@/components/kitomail/calendar/kito-cal-data";
import { liftInHours } from "@/components/kitomail/calendar/kito-cal-lift";
import { dayKey, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { useKitoCalClock } from "@/components/kitomail/calendar/kito-cal-rows";
import { blocksOfDay, minutesAt } from "@/components/kitomail/calendar/kito-cal-time";
import { useKitoEventLook, type KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { laterOnClock, type KitoCalMove } from "@/components/kitomail/calendar/use-kito-cal-move";
import { useKitoCalPager } from "@/components/kitomail/calendar/use-kito-cal-pager";
import { useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

/** An hour's height at the normal font size (px); r8d: 76 instead of 64, decided 26.12.2026. */
export const KITO_HOUR_HEIGHT = 76;
/** A block is never lower than this (px). */
const LEAST_HEIGHT = 20;
/** From this length on (minutes) an event has room for its time under its title. */
const WITH_TIME = 45;
/** From this length on (minutes) the title stays in sight while its event runs past the head. */
const LONG = 180;

export interface KitoHoursPage {
  key: string;
  days: Date[];
}

/**
 * kitomail (r8c, 26.12.2026): the hours of the week and the day, with the page before and the next
 * beside the one on screen. A swipe turns the page, a tap opens an event, a long press on a free
 * half hour makes one there. The lines and the hours stand still; the blocks lie in a grid and not
 * freely over the page, where the browser would make a layer of each.
 *
 * r8i (27.12.2026): a long press on an event lifts it, and the finger takes it to another time or
 * day (`move`).
 */
export function KitoCalHours({ pages, narrow, data, weekStartsOn, hours, hourHeight, track, along, onTurn, onSelectEvent, onMore, onCreate, move, onReveal }: {
  pages: KitoHoursPage[];
  /** Seven days beside each other: short titles, no times, "+3" for what has no room. */
  narrow: boolean;
  data: KitoWeekData;
  weekStartsOn: WeekStart;
  hours: DisplayHours;
  hourHeight: number;
  track: RefObject<HTMLDivElement | null>;
  along?: RefObject<HTMLElement | null>;
  onTurn: (step: -1 | 1) => void;
  onSelectEvent: (event: CalendarEvent, rect: DOMRect) => void;
  /** "+3": the day, and the minutes it is about. */
  onMore: (day: string, minutes: number) => void;
  onCreate?: (start: Date, end: Date) => void;
  move?: KitoCalMove;
  onReveal: (minutes: number) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const clock = useKitoCalClock();
  const twelve = useSettingsStore((state) => state.timeFormat) === "12h";
  const eventLength = useSettingsStore((state) => state.defaultEventLength);
  const intl = useDisplayDateFormatter();
  const first = hours.startMinutes / 60;
  const list = Array.from({ length: (hours.endMinutes - hours.startMinutes) / 60 }, (_, i) => first + i);
  const label = (hour: number) => (twelve
    ? intl.dateTime(new Date(2000, 0, 1, hour), { hour: "numeric", hour12: true })
    : `${String(hour).padStart(2, "0")}:00`);

  const turnPage = useKitoCalPager(frame, track, pages[1].key, onTurn, along);
  // While an event is held the page may turn: it lands on the days that are there then.
  const shown = useRef<string[]>([]);
  useLayoutEffect(() => {
    shown.current = pages[1].days.map(dayKey);
  }, [pages]);
  /** The time beside the hours as an event is moved: "11:15", without "AM", which has no room there. */
  const timeBeside = (minutes: number) => {
    const at = new Date(2000, 0, 1, 0, minutes);
    if (!twelve) return clock(at);
    return intl.dateTime(at, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/[^\d:.]+$/u, "");
  };
  useKitoCalPress(frame, {
    onTap: (target) => {
      const block = target.closest<HTMLElement>("[data-kito-kal-termin]");
      const day = target.closest<HTMLElement>("[data-kito-kal-spalte]")?.dataset.kitoKalSpalte;
      if (!block || !day) return;
      if (block.dataset.mehr !== undefined) return onMore(day, Number(block.dataset.ab));
      const event = data.events.size > 0 ? findEvent(data, block.dataset.kitoKalTermin) : undefined;
      if (event) onSelectEvent(event, block.getBoundingClientRect());
    },
    lifts: !!move,
    onPress: (onCreate || move) && ((target, point) => {
      const column = target.closest<HTMLElement>("[data-kito-kal-spalte]");
      if (!column) return;
      const key = column.dataset.kitoKalSpalte!;
      const block = target.closest<HTMLElement>("[data-kito-kal-termin]");
      if (block) {
        const id = block.dataset.kitoKalTermin;
        const event = id ? findEvent(data, id) : undefined;
        const view = block.closest<HTMLElement>("[data-kito-kal-zeit]");
        if (!move || !id || !event || !view || !layer.current || !frame.current || !move.canMove(event)) return;
        return liftInHours({
          view,
          layer: layer.current,
          frame: frame.current,
          block,
          id,
          day: key,
          days: () => shown.current,
          startMinutes: Number(block.dataset.ab),
          first: hours.startMinutes,
          last: hours.endMinutes,
          hourHeight,
          time: timeBeside,
          range: (days, minutes) => (
            `${clock(laterOnClock(getEventStartDate(event), days, minutes))} – ${clock(laterOnClock(getEventEndDate(event), days, minutes))}`
          ),
          turn: turnPage,
          onDrop: (days, minutes) => move.move(event, days, minutes),
        }, point);
      }
      if (!onCreate || target.closest("button")) return;
      const [year, month, day] = key.split("-").map(Number);
      const minutes = minutesAt(point.y - column.getBoundingClientRect().top, hourHeight, hours.startMinutes, hours.endMinutes);
      const start = new Date(year, month - 1, day, 0, minutes);
      // With its end: without one the editor takes the next full hour.
      onCreate(start, endAfterEventLength(start, eventLength));
    }),
  });

  return (
    <div data-kito-kal-raster="" style={{ height: list.length * hourHeight, "--kal-std": `${hourHeight}px` } as CSSProperties}>
      <div data-kito-kal-stunden="" aria-hidden="true">
        {list.map((hour, i) => <span key={hour} data-erste={i === 0 ? "" : undefined}>{i > 0 || first > 0 ? label(hour) : ""}</span>)}
      </div>
      <div data-kito-kal-linien="" aria-hidden="true">
        {list.map((hour) => <i key={hour} />)}
      </div>
      <div ref={frame} data-kito-kal-seiten="">
        <div ref={track} data-kito-kal-bahn="">
          {pages.map((page, i) => (
            <div key={page.key} inert={i !== 1} data-kito-kal-spalten="" style={{ insetInlineStart: `${(i - 1) * 100}%`, "--n": page.days.length } as CSSProperties}>
              {page.days.map((day) => (
                <KitoCalColumn
                  key={dayKey(day)}
                  day={dayKey(day)}
                  narrow={narrow}
                  data={data}
                  weekStartsOn={weekStartsOn}
                  hours={hours}
                  hourHeight={hourHeight}
                  onReveal={onReveal}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      {/* Its place is here as well: without it an older stylesheet would give it a row of its own. */}
      <div ref={layer} data-kito-kal-hebt="" aria-hidden="true" style={{ gridArea: "1 / 1 / 2 / 3", pointerEvents: "none" }} />
    </div>
  );
}

function findEvent(data: KitoWeekData, id: string | undefined): CalendarEvent | undefined {
  for (const items of data.events.values()) {
    const found = items.find((item) => item.event.id === id);
    if (found) return found.event;
  }
  return undefined;
}

/** One day of the hours. */
const KitoCalColumn = memo(function KitoCalColumn({ day: key, narrow, data, weekStartsOn, hours, hourHeight, onReveal }: {
  day: string;
  narrow: boolean;
  data: KitoWeekData;
  weekStartsOn: WeekStart;
  hours: DisplayHours;
  hourHeight: number;
  onReveal: (minutes: number) => void;
}) {
  const t = useTranslations("calendar");
  const tAgenda = useTranslations("ux_p3_pim_cal");
  const clock = useKitoCalClock();
  const look = useKitoEventLook(data.calendars, data.emails);
  const { day, blocks, hidden } = useMemo(() => {
    const [year, month, date] = key.split("-").map(Number);
    const at = new Date(year, month - 1, date);
    const timed = itemsAround(data, at, weekStartsOn)
      .filter((item) => !item.allDay && item.startDay <= at && item.endDay >= at && !isTimedEventFullDayOnDate(item.event, at))
      .map((item) => item.event);
    const split = partitionByDisplayHours(timed, at, hours);
    return { day: at, blocks: blocksOfDay(layoutOverlappingEvents(split.visible, at), narrow), hidden: split };
  }, [key, data, weekStartsOn, hours, narrow]);
  const timeOf = (event: CalendarEvent, short: boolean): string => {
    const { kind } = agendaDayPart(event, day);
    if (kind === "until") return tAgenda("agenda_until", { time: clock(getEventEndDate(event)) });
    const start = clock(getEventStartDate(event));
    return short ? start : `${start} – ${clock(getEventEndDate(event))}`;
  };

  return (
    <div data-kito-kal-spalte={key}>
      {hidden.before > 0 && (
        <HiddenEventsIndicator count={hidden.before} direction="before" onReveal={() => onReveal(hidden.firstBeforeMinutes ?? 0)} />
      )}
      {hidden.after > 0 && (
        <HiddenEventsIndicator count={hidden.after} direction="after" onReveal={() => onReveal(hidden.firstAfterMinutes ?? hours.endMinutes)} />
      )}
      {blocks.map((block) => {
        const clip = clipToDisplayHours(block.startMinutes, block.endMinutes, hours);
        const length = Math.max(15, clip.endMinutes - clip.startMinutes);
        const height = Math.max(LEAST_HEIGHT, (length / 60) * hourHeight - 2);
        const place = {
          "--o": `${Math.max(0, ((clip.startMinutes - hours.startMinutes) / 60) * hourHeight) + 1}px`,
          "--h": `${height}px`,
          "--l": block.left,
          "--w": block.width,
        } as CSSProperties;
        const names = block.events.map(({ event }) => event.title || t("events.no_title"));
        const { event } = block.events[0];
        if (block.events.length > 1) {
          return (
            <button
              key={`mehr-${event.id}`}
              type="button"
              data-kito-kal-termin=""
              data-mehr=""
              data-ab={block.startMinutes}
              aria-label={names.join(", ")}
              style={place}
            >
              <b>+{block.events.length}</b>
            </button>
          );
        }
        const { color, off, open } = look.event(event);
        const withTime = !narrow && length >= WITH_TIME;
        return (
          <button
            key={event.id}
            type="button"
            data-kito-kal-termin={event.id}
            data-ab={clip.startMinutes}
            data-aus={off ? "" : undefined}
            data-offen={open ?? undefined}
            data-lang={length >= LONG ? "" : undefined}
            data-knapp={height < 26 ? "" : undefined}
            aria-label={`${names[0]}, ${timeOf(event, false)}`}
            style={{ ...place, "--f": color } as CSSProperties}
          >
            <span>
              <b dir="auto">{names[0]}</b>
              {withTime && <small>{timeOf(event, block.width < 0.34)}</small>}
            </span>
          </button>
        );
      })}
      {key === data.today && <KitoCalNow hours={hours} hourHeight={hourHeight} />}
    </div>
  );
});

/** The line at the time it is now. Alone in minding the clock, so that nothing else is drawn anew with it. */
function KitoCalNow({ hours, hourHeight }: { hours: DisplayHours; hourHeight: number }) {
  const read = () => {
    const now = displayNow();
    return now.getHours() * 60 + now.getMinutes();
  };
  const [minutes, setMinutes] = useState(read);
  useEffect(() => {
    const tick = () => setMinutes(read());
    const timer = setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  if (minutes < hours.startMinutes || minutes > hours.endMinutes) return null;
  return <i data-kito-kal-jetzt="" aria-hidden="true" style={{ top: ((minutes - hours.startMinutes) / 60) * hourHeight }} />;
}

/** The days of a page: a week, or one day. */
export function pageOfDays(first: Date, count: number): KitoHoursPage {
  return { key: dayKey(first), days: Array.from({ length: count }, (_, i) => addDays(first, i)) };
}
