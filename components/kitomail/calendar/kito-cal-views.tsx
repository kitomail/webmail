"use client";

import type { ComponentProps } from "react";
import {
  BulwarkCalendarAgendaView,
  BulwarkCalendarDayView,
  BulwarkCalendarViewSkeleton,
  BulwarkCalendarWeekView,
  KitoCalBootView,
  type CalendarAgendaViewProps,
  type CalendarDayViewProps,
  type CalendarWeekViewProps,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { KitoCalAgenda } from "@/components/kitomail/calendar/kito-cal-agenda";
import { KitoCalDayView } from "@/components/kitomail/calendar/kito-cal-day-view";
import { KitoCalWeekView } from "@/components/kitomail/calendar/kito-cal-week-view";
import { useKitoCalHeadOwn, useKitoCalOwn } from "@/components/kitomail/calendar/use-kito-cal-own";

/**
 * kitomail (r8c, 26.12.2026): the calendar's week, day and agenda. On the phone in Mizu the block's
 * own, anywhere else Bulwark's as they are. calendar-app.tsx imports them under Bulwark's names.
 */
export function KitoCalWeekOf({ onJump, ...props }: CalendarWeekViewProps & { onJump?: (date: Date) => void }) {
  const own = useKitoCalOwn();
  if (props.isMobile && own) return <KitoCalWeekView {...props} onJump={onJump} />;
  return <BulwarkCalendarWeekView {...props} />;
}

export function KitoCalDayOf({ onJump, ...props }: CalendarDayViewProps & { onJump?: (date: Date) => void }) {
  const own = useKitoCalOwn();
  if (props.isMobile && own) return <KitoCalDayView {...props} onJump={onJump} />;
  return <BulwarkCalendarDayView {...props} />;
}

export function KitoCalAgendaOf({ isMobile, selectedDate, onJump, onCreateAtTime, ...props }: CalendarAgendaViewProps & {
  isMobile?: boolean;
  selectedDate: Date;
  onJump?: (date: Date) => void;
  onCreateAtTime?: (start: Date) => void;
}) {
  const own = useKitoCalOwn();
  if (isMobile && own) return <KitoCalAgenda {...props} selectedDate={selectedDate} onJump={onJump} onCreateAtTime={onCreateAtTime} />;
  return <BulwarkCalendarAgendaView {...props} />;
}

/** r8d: a view while its calendars load, under the head that is there already. */
export function KitoCalViewSkeletonOf({ isMobile, ...props }: ComponentProps<typeof BulwarkCalendarViewSkeleton> & { isMobile?: boolean }) {
  const headOwn = useKitoCalHeadOwn();
  const own = useKitoCalOwn();
  if (!isMobile || !props.view || !(own || (headOwn && props.view === "tasks"))) return <BulwarkCalendarViewSkeleton {...props} />;
  return (
    <div data-kito-kal-laedt="" aria-busy="true" className="min-h-0 flex-1 overflow-hidden">
      {props.label && <span role="status" className="sr-only">{props.label}</span>}
      <KitoCalBootView view={props.view} text={props.text} inPage />
    </div>
  );
}
