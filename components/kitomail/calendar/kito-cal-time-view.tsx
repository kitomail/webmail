"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  AllHoursToggle,
  displayNow,
  kitoHeadRest,
  useDisplayHours,
  type CalendarEvent,
  type CalendarWeekViewProps,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoCalSlotHeight } from "@/components/kitomail/calendar/kito-cal-data";
import { KITO_HOUR_HEIGHT, KitoCalHours, type KitoHoursPage } from "@/components/kitomail/calendar/kito-cal-hours";
import { leaveKitoCalHour, takeKitoCalHour } from "@/components/kitomail/calendar/kito-cal-hour-kept";
import { dayKey, parseDay, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { useKitoCalSlot } from "@/components/kitomail/calendar/kito-cal-slot";
import type { KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import type { KitoCalMove } from "@/components/kitomail/calendar/use-kito-cal-move";
import { KITO_CAL_OWN_TOUCH } from "@/components/kitomail/calendar/use-kito-cal-press";

/** Where a day without a time of its own opens (minutes from midnight). */
const MORNING = 9 * 60;
/** How much of an hour is in sight above the time a view was brought to. */
const ABOVE = 0.8;

/**
 * kitomail (r8c, 26.12.2026): what the week and the day have in common: the hours that scroll under
 * the head, and the head's part of the view (`head`, `headHeight` px tall). Bulwark's hook keeps
 * the hours to show and the place in them (useDisplayHours).
 */
export function KitoCalTimeView({ kind, label, scale, pages, data, weekStartsOn, headHeight, head, track, along, selected, firstMinutes, focus, revealAt, timeFormat = "24h", onTurn, onSelectEvent, onMore, onCreateAtTime, move }: {
  kind: "week" | "day";
  label: string;
  scale: number;
  pages: KitoHoursPage[];
  data: KitoWeekData;
  weekStartsOn: WeekStart;
  headHeight: number;
  head: (allHours: ReactNode) => ReactNode;
  track: RefObject<HTMLDivElement | null>;
  along?: RefObject<HTMLElement | null>;
  selected: string;
  /** Where the day on screen has its first event (minutes from midnight). */
  firstMinutes?: number | null;
  focus: { date: Date; nonce: number };
  revealAt?: CalendarWeekViewProps["revealAt"];
  timeFormat?: "12h" | "24h";
  onTurn: (step: -1 | 1) => void;
  onSelectEvent: (event: CalendarEvent, rect: DOMRect) => void;
  onMore: (day: string, minutes: number) => void;
  onCreateAtTime?: (start: Date, end?: Date) => void;
  move?: KitoCalMove;
}) {
  const root = useRef<HTMLDivElement>(null);
  // As tall as what lies over the hours at the top and the bottom: they fill what is left.
  const covered = useRef<HTMLDivElement>(null);
  const slot = useKitoCalSlot();
  const { hours, hourHeight, canToggle, configured, showAllHours, toggleAllHours, revealMinutes } = useDisplayHours({
    scrollRef: root,
    headerRef: covered,
    minHourHeight: Math.round(KITO_HOUR_HEIGHT * scale),
    revealAt,
  });
  useKitoCalSlotHeight(root, headHeight);

  const latest = useRef({ hours, hourHeight, revealMinutes, selected, firstMinutes, today: data.today });
  useEffect(() => {
    latest.current = { hours, hourHeight, revealMinutes, selected, firstMinutes, today: data.today };
  });
  /** Brings `minutes` near the top, the line before it in sight. */
  const goTo = (minutes: number) => {
    const { hours: shown, hourHeight: height, revealMinutes: reveal } = latest.current;
    if (minutes < shown.startMinutes || minutes >= shown.endMinutes) return reveal(minutes);
    if (root.current) root.current.scrollTop = Math.max(0, ((minutes - shown.startMinutes) / 60 - ABOVE) * height);
  };
  // Today opens an hour before now (useDisplayHours); another day with its first event.
  useEffect(() => {
    const asked = takeKitoCalHour();
    const { selected: day, today, firstMinutes: first, hours: shown } = latest.current;
    if (asked !== null) goTo(asked);
    else if (kind === "day" && day !== today) {
      goTo(Math.max(shown.startMinutes, Math.min(first ?? MORNING, shown.endMinutes - 60)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- where it opens
  }, []);
  // r8i: Back finds the view at the same time again. r8j: as it goes the room for the head's days
  // goes first, and near its end the view would say too little then.
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let top = el.scrollTop;
    const onScroll = () => { top = el.scrollTop; };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      const { hours: shown, hourHeight: height } = latest.current;
      if (height > 0) leaveKitoCalHour(shown.startMinutes + (top / height + ABOVE) * 60);
    };
  }, []);
  // "Today" also comes back to the time it is now; turning a page leaves the hours where they are.
  // A saved event is shown where it is (useDisplayHours, which does not know what the bars cover).
  // Both are the view's own way, not a finger's: the bars come back.
  const revealed = revealAt?.nonce;
  const seen = useRef({ focus: focus.nonce, revealed });
  useEffect(() => {
    const before = seen.current;
    seen.current = { focus: focus.nonce, revealed };
    const el = root.current;
    const { hours: shown, hourHeight: height, today } = latest.current;
    if (!el) return;
    if (revealed !== undefined && revealed !== before.revealed) {
      kitoHeadRest();
      const top = (((revealAt?.minutes ?? 0) - shown.startMinutes) / 60) * height;
      const room = el.clientHeight - (covered.current?.offsetHeight ?? 0);
      if (top < el.scrollTop || top > el.scrollTop + room - height) goTo(revealAt?.minutes ?? 0);
      return;
    }
    const now = displayNow();
    if (focus.nonce === before.focus || dayKey(focus.date) !== today || focus.date.getHours() + focus.date.getMinutes() === 0) return;
    const minutes = now.getHours() * 60;
    if (minutes < shown.startMinutes || minutes >= shown.endMinutes) el.scrollTop = 0;
    else goTo(minutes);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new nonce asks, nothing else
  }, [focus.nonce, revealed]);

  const allHours = canToggle && (
    <AllHoursToggle showAllHours={showAllHours} configured={configured} timeFormat={timeFormat} onToggle={toggleAllHours} />
  );
  return (
    <>
      {slot && createPortal(head(allHours), slot)}
      <div
        ref={root}
        data-kito-kal-zeit={kind}
        role="group"
        aria-label={label}
        className="min-h-0 flex-1 overflow-y-auto"
        style={{ "--kal-t": scale } as CSSProperties}
        {...KITO_CAL_OWN_TOUCH}
      >
        <div ref={covered} data-kito-kal-verdeckt="" aria-hidden="true" />
        <KitoCalHours
          pages={pages}
          narrow={kind === "week"}
          data={data}
          weekStartsOn={weekStartsOn}
          hours={hours}
          hourHeight={hourHeight}
          track={track}
          along={along}
          onTurn={onTurn}
          onSelectEvent={onSelectEvent}
          onMore={onMore}
          onCreate={onCreateAtTime}
          move={move}
          onReveal={revealMinutes}
        />
      </div>
    </>
  );
}

/** The day `selected` (yyyy-MM-dd) as a date. */
export function useKitoCalDay(selected: string): Date {
  return useMemo(() => parseDay(selected), [selected]);
}
