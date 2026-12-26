"use client";

import {
  BulwarkCalendarToolbar,
  KITO_DESIGN_MIZU,
  useKitoDesign,
  useKitoPhone,
  type CalendarToolbarProps,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { KitoCalHead } from "@/components/kitomail/calendar/kito-cal-head";

/**
 * kitomail (r7z, 26.12.2026): the calendar's bar. On the phone in Mizu the block's own head,
 * anywhere else Bulwark's toolbar as it is. calendar-app.tsx imports it as CalendarToolbar.
 */
export function KitoCalToolbar(props: CalendarToolbarProps) {
  const phone = useKitoPhone();
  const mizu = useKitoDesign() === KITO_DESIGN_MIZU;
  if (props.isMobile && phone && mizu) return <KitoCalHead {...props} />;
  return <BulwarkCalendarToolbar {...props} />;
}
