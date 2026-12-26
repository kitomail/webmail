"use client";

import {
  BulwarkCalendarAgendaView,
  BulwarkCalendarDayView,
  BulwarkCalendarWeekView,
  type CalendarAgendaViewProps,
  type CalendarDayViewProps,
  type CalendarWeekViewProps,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { KitoCalAgenda } from "@/components/kitomail/calendar/kito-cal-agenda";
import { KitoCalDayView } from "@/components/kitomail/calendar/kito-cal-day-view";
import { KitoCalWeekView } from "@/components/kitomail/calendar/kito-cal-week-view";
import { useKitoCalOwn } from "@/components/kitomail/calendar/use-kito-cal-own";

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
