"use client";

import { useMemo, useRef, type CSSProperties } from "react";
import { addDays, startOfWeek } from "date-fns";
import { useCalendarLocale, type CalendarWeekViewProps } from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoCalViewData } from "@/components/kitomail/calendar/kito-cal-data";
import { keepKitoCalHour } from "@/components/kitomail/calendar/kito-cal-hour-kept";
import { pageOfDays } from "@/components/kitomail/calendar/kito-cal-hours";
import { dayKey, parseDay } from "@/components/kitomail/calendar/kito-cal-months";
import { daysBetween, liftBar } from "@/components/kitomail/calendar/kito-cal-lift";
import { KITO_STRIP_HEIGHT, KitoCalStrip } from "@/components/kitomail/calendar/kito-cal-strip";
import { KitoCalTimeView, useKitoCalDay } from "@/components/kitomail/calendar/kito-cal-time-view";
import { KitoCalWholeWeek, wholeWeek } from "@/components/kitomail/calendar/kito-cal-whole";
import { daysOf } from "@/components/kitomail/calendar/use-kito-cal-events";
import { useKitoCalMove } from "@/components/kitomail/calendar/use-kito-cal-move";
import { useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { useKitoCalWindow } from "@/components/kitomail/calendar/use-kito-cal-window";

/** A line of whole-day entries and the room around them (px, at the normal font size). */
const WHOLE_LINE = 20;
const WHOLE_ROOM = 5;

/**
 * kitomail (r8c, 26.12.2026): the week on the phone, all seven days. Its days and what they have
 * for whole days stand in the head, the hours scroll under it, and a swipe takes both to the next
 * week. A tap on a day opens it.
 */
export function KitoCalWeekView(props: CalendarWeekViewProps & { onJump?: (date: Date) => void }) {
  const { selectedDate, events, calendars, tasks, isLoading = false, currentUserEmails, focus, revealAt, timeFormat, onJump, onOpenDay, onSelectDate, onSelectEvent, onSelectTask, onCreateAtTime, onCreateAllDay } = props;
  const { weekStartsOn } = useCalendarLocale();
  const scale = useKitoCalTextScale();
  const selected = dayKey(selectedDate);
  const day = useKitoCalDay(selected);
  const weeks = useMemo(() => {
    const first = startOfWeek(day, { weekStartsOn });
    return [addDays(first, -7), first, addDays(first, 7)];
  }, [day, weekStartsOn]);
  const pages = useMemo(() => weeks.map((first) => pageOfDays(first, 7)), [weeks]);
  const from = dayKey(weeks[0]);
  const to = dayKey(addDays(weeks[2], 6));
  useKitoCalWindow(props, { selected, from, to, weekStartsOn });
  const { data } = useKitoCalViewData({ form: "days", events, tasks, calendars, isLoading, from, to, weekStartsOn, currentUserEmails });

  const move = useKitoCalMove(props);
  const stripTrack = useRef<HTMLDivElement>(null);
  const hoursTrack = useRef<HTMLDivElement>(null);
  const line = Math.round(WHOLE_LINE * scale);
  const lines = useMemo(() => wholeWeek(data, weeks[1], weekStartsOn).lines, [data, weeks, weekStartsOn]);
  const daysHeight = Math.round(KITO_STRIP_HEIGHT.days * scale);
  const height = daysHeight + (lines > 0 ? lines * line + WHOLE_ROOM : 0);
  const turn = (step: -1 | 1) => onJump?.(addDays(day, step * 7));
  const open = (date: Date) => (onOpenDay ?? onSelectDate)(date);

  return (
    <KitoCalTimeView
      kind="week"
      label={`${data.fullDate(weeks[1])} – ${data.fullDate(addDays(weeks[1], 6))}`}
      scale={scale}
      pages={pages}
      data={data}
      weekStartsOn={weekStartsOn}
      headHeight={height}
      track={hoursTrack}
      along={stripTrack}
      selected={selected}
      focus={focus}
      revealAt={revealAt}
      timeFormat={timeFormat}
      onTurn={turn}
      onSelectEvent={onSelectEvent}
      onMore={(date, minutes) => {
        keepKitoCalHour(minutes);
        open(parseDay(date));
      }}
      onCreateAtTime={onCreateAtTime}
      move={move}
      head={(allHours) => (
        <div data-kito-kal-wochenkopf="" style={{ "--kal-zl": `${line}px` } as CSSProperties}>
          <div data-kito-kal-alle="" style={{ height: daysHeight }}>{allHours}</div>
          <KitoCalStrip
            weeks={weeks}
            height={height}
            week={daysHeight}
            scale={scale}
            data={data}
            selected={selected}
            track={stripTrack}
            along={hoursTrack}
            onPick={open}
            onTurn={turn}
            onCreate={onCreateAtTime}
            onTap={(target) => {
              const entry = target.closest<HTMLElement>("[data-termin],[data-aufgabe],[data-mehr]");
              if (entry?.dataset.termin !== undefined) {
                const event = events.find(({ id }) => id === entry.dataset.termin);
                if (event) onSelectEvent(event, entry.getBoundingClientRect());
              } else if (entry?.dataset.aufgabe !== undefined) {
                const task = tasks?.find(({ id }) => id === entry.dataset.aufgabe);
                if (task) onSelectTask?.(task);
              } else if (entry?.dataset.mehr) {
                open(parseDay(entry.dataset.mehr));
              }
            }}
            lifts={!!move}
            onPress={(onCreateAllDay || move) && ((target, point, turnPage) => {
              const row = target.closest<HTMLElement>("[data-kito-kal-ganz]");
              if (!row) return;
              const box = row.getBoundingClientRect();
              const rtl = getComputedStyle(row).direction === "rtl";
              const indexAt = (x: number) => {
                const across = (x - box.left) / Math.max(1, box.width);
                return Math.max(0, Math.min(6, Math.floor((rtl ? 1 - across : across) * 7)));
              };
              const bar = target.closest<HTMLElement>("[data-termin]");
              const strip = row.closest<HTMLElement>("[data-kito-kal-fenster]");
              if (bar && strip) {
                // r8i: what is there for a whole day goes to another day; the hours have no place for it.
                const event = events.find(({ id }) => id === bar.dataset.termin);
                const days = event && daysOf(event);
                if (!move || !event || !days || !event.showWithoutTime || !move.canMove(event)) return;
                const day = dayKey(addDays(weeks[1], indexAt(point.x)));
                return liftBar({
                  view: strip,
                  bar,
                  id: event.id,
                  title: bar.textContent ?? "",
                  day,
                  dayAt: ({ x }) => strip.querySelectorAll<HTMLElement>("[data-kito-kal-bahn] > :not([inert]) [data-kito-kal-tag]")[indexAt(x)]?.dataset.kitoKalTag,
                  lastsDays: { before: daysBetween(dayKey(days.startDay), day), after: daysBetween(day, dayKey(days.endDay)) },
                  sides: () => ({ left: box.left + 6, right: box.right - 12 }),
                  turn: turnPage,
                  onDrop: (count) => move.move(event, count, 0),
                }, point);
              }
              if (onCreateAllDay && !target.closest("button")) onCreateAllDay(addDays(weeks[1], indexAt(point.x)));
            })}
            below={(first) => <KitoCalWholeWeek first={first} data={data} weekStartsOn={weekStartsOn} />}
          />
        </div>
      )}
    />
  );
}
