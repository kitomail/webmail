"use client";

import { useMemo, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { addDays, startOfWeek } from "date-fns";
import {
  getEventStartDate,
  isTimedEventFullDayOnDate,
  useCalendarLocale,
  type CalendarDayViewProps,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { itemsAround, useKitoCalViewData } from "@/components/kitomail/calendar/kito-cal-data";
import { pageOfDays } from "@/components/kitomail/calendar/kito-cal-hours";
import { dayKey } from "@/components/kitomail/calendar/kito-cal-months";
import { KITO_STRIP_HEIGHT, KitoCalStrip } from "@/components/kitomail/calendar/kito-cal-strip";
import { wholeDayItems } from "@/components/kitomail/calendar/kito-cal-time";
import { KitoCalTimeView, useKitoCalDay } from "@/components/kitomail/calendar/kito-cal-time-view";
import { KitoCalWholeDay } from "@/components/kitomail/calendar/kito-cal-whole";
import { useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { useKitoCalMove } from "@/components/kitomail/calendar/use-kito-cal-move";
import { useKitoCalPager } from "@/components/kitomail/calendar/use-kito-cal-pager";
import { KITO_CAL_OWN_TOUCH } from "@/components/kitomail/calendar/use-kito-cal-press";
import { useKitoCalWindow } from "@/components/kitomail/calendar/use-kito-cal-window";

/** The line with the date, a whole-day line and the room around them (px, at the normal font size). */
const DATE_LINE = 40;
const WHOLE_LINE = 28;
const WHOLE_ROOM = 5;
/** Lines of whole-day entries before they scroll; the next one is cut to show that there is more. */
const WHOLE_LINES = 4;

/**
 * kitomail (r8c, 26.12.2026): one day on the phone. The head has the week to pick from, the date
 * and what the day has as a whole; the hours scroll under it. A swipe over any of them goes to the
 * next day, one over the week to the next week.
 */
export function KitoCalDayView(props: CalendarDayViewProps & { onJump?: (date: Date) => void }) {
  const { selectedDate, events, calendars, tasks, isLoading = false, currentUserEmails, focus, revealAt, timeFormat, onJump, onSelectEvent, onSelectTask, onToggleTaskComplete, onCreateAtTime } = props;
  const { weekStartsOn } = useCalendarLocale();
  const scale = useKitoCalTextScale();
  const selected = dayKey(selectedDate);
  const day = useKitoCalDay(selected);
  const firstOfWeek = startOfWeek(day, { weekStartsOn }).getTime();
  const weeks = useMemo(() => [-7, 0, 7].map((days) => addDays(new Date(firstOfWeek), days)), [firstOfWeek]);
  const pages = useMemo(() => [-1, 0, 1].map((step) => pageOfDays(addDays(day, step), 1)), [day]);
  const from = dayKey(weeks[0]);
  const to = dayKey(addDays(weeks[2], 6));
  useKitoCalWindow(props, { selected, from, to, weekStartsOn });
  const { data } = useKitoCalViewData({ form: "list", events, tasks, calendars, isLoading, from, to, weekStartsOn, currentUserEmails });

  const move = useKitoCalMove(props);
  const hoursTrack = useRef<HTMLDivElement>(null);
  const { whole, firstMinutes } = useMemo(() => {
    const items = itemsAround(data, day, weekStartsOn);
    const starts = items
      .filter((item) => !item.allDay && dayKey(item.startDay) === selected)
      .map((item) => getEventStartDate(item.event))
      .map((start) => start.getHours() * 60 + start.getMinutes());
    return {
      whole: wholeDayItems(items, day, day, isTimedEventFullDayOnDate).map((item) => item.event),
      firstMinutes: starts.length > 0 ? Math.min(...starts) : null,
    };
  }, [data, day, selected, weekStartsOn]);
  const due = data.tasks.get(selected) ?? [];
  const count = whole.length + due.length;
  const stripHeight = Math.round(KITO_STRIP_HEIGHT.list * scale);
  const dateHeight = Math.round(DATE_LINE * scale);
  const line = Math.round(WHOLE_LINE * scale);
  const wholeHeight = count === 0 ? 0 : Math.round((count > WHOLE_LINES ? WHOLE_LINES + 0.5 : count) * line) + WHOLE_ROOM;
  const go = (date: Date) => onJump?.(date);

  return (
    <KitoCalTimeView
      kind="day"
      label={data.fullDate(day)}
      scale={scale}
      pages={pages}
      data={data}
      weekStartsOn={weekStartsOn}
      headHeight={stripHeight + dateHeight + wholeHeight}
      track={hoursTrack}
      selected={selected}
      firstMinutes={firstMinutes}
      focus={focus}
      revealAt={revealAt}
      timeFormat={timeFormat}
      onTurn={(step) => go(addDays(day, step))}
      onSelectEvent={onSelectEvent}
      onMore={() => {}}
      onCreateAtTime={onCreateAtTime}
      move={move}
      head={(allHours) => (
        <div data-kito-kal-tageskopf="" style={{ "--kal-t": scale, "--kal-zl": `${line}px` } as CSSProperties}>
          <KitoCalStrip
            weeks={weeks}
            height={stripHeight}
            week={stripHeight}
            scale={scale}
            data={data}
            selected={selected}
            onPick={go}
            onTurn={(step) => go(addDays(day, step * 7))}
            onCreate={onCreateAtTime}
          />
          <KitoCalDayInfo track={hoursTrack} page={selected} onTurn={(step) => go(addDays(day, step))}>
            <div data-kito-kal-datum="" style={{ height: dateHeight }}>
              {allHours}
              <span>{data.fullDate(day)}</span>
            </div>
            {count > 0 && (
              <KitoCalWholeDay
                events={whole}
                tasks={due}
                data={data}
                height={wholeHeight}
                onSelectEvent={onSelectEvent}
                onSelectTask={onSelectTask}
                onToggleTask={onToggleTaskComplete}
              />
            )}
          </KitoCalDayInfo>
        </div>
      )}
    />
  );
}

/** The date and the whole-day entries: a finger going sideways here takes the hours along. */
function KitoCalDayInfo({ track, page, onTurn, children }: {
  track: RefObject<HTMLDivElement | null>;
  page: string;
  onTurn: (step: -1 | 1) => void;
  children: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  useKitoCalPager(frame, track, page, onTurn);
  return <div ref={frame} data-kito-kal-info="" {...KITO_CAL_OWN_TOUCH}>{children}</div>;
}
