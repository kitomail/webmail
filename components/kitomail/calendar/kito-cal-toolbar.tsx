"use client";

import { BulwarkCalendarToolbar, type CalendarToolbarProps } from "@/components/kitomail/calendar/kito-cal-bridge";
import { KitoCalHead } from "@/components/kitomail/calendar/kito-cal-head";
import { useKitoCalHeadOwn } from "@/components/kitomail/calendar/use-kito-cal-own";

/**
 * kitomail (r7z, 26.12.2026): the calendar's bar. On the phone in Mizu the block's own head,
 * anywhere else Bulwark's toolbar as it is. calendar-app.tsx imports it as CalendarToolbar.
 */
export function KitoCalToolbar(props: CalendarToolbarProps) {
  const own = useKitoCalHeadOwn();
  if (props.isMobile && own) return <KitoCalHead {...props} />;
  return <BulwarkCalendarToolbar {...props} />;
}
