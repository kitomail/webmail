"use client";

import { useMemo, useRef, type CSSProperties } from "react";
import { addDays, startOfWeek } from "date-fns";
import { useCalendarLocale, type CalendarWeekViewProps } from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoCalViewData } from "@/components/kitomail/calendar/kito-cal-data";
import { keepKitoCalHour } from "@/components/kitomail/calendar/kito-cal-hour-kept";
import { pageOfDays } from "@/components/kitomail/calendar/kito-cal-hours";
import { dayKey, parseDay } from "@/components/kitomail/calendar/kito-cal-months";
import { KITO_STRIP_HEIGHT, KitoCalStrip } from "@/components/kitomail/calendar/kito-cal-strip";
import { KitoCalTimeView, useKitoCalDay } from "@/components/kitomail/calendar/kito-cal-time-view";
import { KitoCalWholeWeek, wholeWeek } from "@/components/kitomail/calendar/kito-cal-whole";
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
            onPress={onCreateAllDay && ((target, point) => {
              const row = target.closest("[data-kito-kal-ganz]");
              if (!row || target.closest("button")) return;
              const box = row.getBoundingClientRect();
              const across = (point.x - box.left) / Math.max(1, box.width);
              const index = getComputedStyle(row).direction === "rtl" ? 1 - across : across;
              onCreateAllDay(addDays(weeks[1], Math.max(0, Math.min(6, Math.floor(index * 7)))));
            })}
            below={(first) => <KitoCalWholeWeek first={first} data={data} weekStartsOn={weekStartsOn} />}
          />
        </div>
      )}
    />
  );
}
