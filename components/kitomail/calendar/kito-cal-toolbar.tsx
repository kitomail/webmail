"use client";

import { BulwarkCalendarToolbar, type CalendarToolbarProps } from "@/components/kitomail/calendar/kito-cal-bridge";
import { KitoCalHead } from "@/components/kitomail/calendar/kito-cal-head";
import { useKitoCalHeadOwn } from "@/components/kitomail/calendar/use-kito-cal-own";

/**
 * kitomail (r7z, 26.12.2026): the calendar's bar. On the phone in Mizu the block's own head,
 * anywhere else Bulwark's toolbar as it is. calendar-app.tsx imports it as CalendarToolbar.
 *
 * r8b: `found` says that a search has taken the view's place on the page.
 */
export function KitoCalToolbar({ found, ...props }: CalendarToolbarProps & { found?: boolean }) {
  const own = useKitoCalHeadOwn();
  if (props.isMobile && own) return <KitoCalHead {...props} found={found} />;
  return <BulwarkCalendarToolbar {...props} />;
}
