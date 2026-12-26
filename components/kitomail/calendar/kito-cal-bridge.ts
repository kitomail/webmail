/**
 * kitomail (r7z, 26.12.2026): the phone's calendar in Mizu is a block of its own in this folder.
 * This file is its only way to Bulwark: every component, hook, function and type of Bulwark's the
 * block uses comes through here, so an update of Bulwark is checked and followed in one place.
 *
 * Bulwark's calendar in turn knows the block by one import line per part: calendar-app.tsx takes
 * CalendarToolbar from kito-cal-toolbar.tsx, CalendarMonthView from kito-cal-month.tsx and (r8c)
 * the week, the day and the agenda from kito-cal-views.tsx, which draw Bulwark's own everywhere
 * but there. How to follow an update: kitomail/docs/kalender-block.md.
 */
import type { ComponentProps } from "react";
import { CalendarAgendaView } from "@/components/calendar/calendar-agenda-view";
import { CalendarDayView } from "@/components/calendar/calendar-day-view";
import { CalendarMonthView } from "@/components/calendar/calendar-month-view";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";
import { CalendarWeekView } from "@/components/calendar/calendar-week-view";

export { CalendarMonthView as BulwarkCalendarMonthView, fitMonthWeek } from "@/components/calendar/calendar-month-view";
export { CalendarToolbar as BulwarkCalendarToolbar } from "@/components/calendar/calendar-toolbar";
export { CalendarAgendaView as BulwarkCalendarAgendaView, agendaDayPart } from "@/components/calendar/calendar-agenda-view";
export { CalendarDayView as BulwarkCalendarDayView } from "@/components/calendar/calendar-day-view";
export { CalendarWeekView as BulwarkCalendarWeekView } from "@/components/calendar/calendar-week-view";
export { AllHoursToggle, HiddenEventsIndicator } from "@/components/calendar/display-hours-controls";
export { KitoMyCalendarsSheet } from "@/components/calendar/kito-my-calendars-sheet";
export { MobileHeader } from "@/components/layout/mobile-header";
export { ContextMenuItem } from "@/components/ui/context-menu";
export { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Globe, Printer, RefreshCw, Upload } from "@/components/icons";
export { KITO_FOOT_AWAY, kitoHeadAway, kitoHeadRest } from "@/components/providers/kito-head-auto-hide";
export { useCalendarLocale } from "@/hooks/use-calendar-locale";
export { useCollectionNames } from "@/hooks/use-collection-names";
export { useCvdColor } from "@/hooks/use-cvd-color";
export { useDisplayDateFormatter } from "@/hooks/use-display-date-formatter";
export { useDisplayHours } from "@/hooks/use-display-hours";
export { KITO_DESIGN_MIZU, useKitoDesign } from "@/hooks/use-kito-design";
export { useKitoPhone } from "@/hooks/use-kito-phone";
export { useReplyEmailsFor } from "@/hooks/use-reply-emails";
export { FONT_SIZE_SCALE } from "@/lib/accessibility-settings";
export { clipToDisplayHours, partitionByDisplayHours, type DisplayHours } from "@/lib/calendar-display-range";
export { endAfterEventLength } from "@/lib/calendar-event-length";
export { isDeclinedByUser } from "@/lib/calendar-participants";
export { gridReplyState } from "@/lib/calendar-reply-state";
export { groupTasksByDueDay } from "@/lib/calendar-tasks";
export {
  getEventDayBounds,
  getEventEndDate,
  getEventStartDate,
  getPrimaryCalendarId,
  isTimedEventFullDayOnDate,
  layoutOverlappingEvents,
} from "@/lib/calendar-utils";
export { primaryLocationName } from "@/lib/event-links";
export { shouldUseJalaliCalendar } from "@/lib/jalali-utils";
export { isKitoSideways } from "@/lib/kito-phone-swipe";
export { prefersReducedMotion } from "@/lib/reduced-motion";
export { displayNow } from "@/lib/timezone";
export { useAuthStore } from "@/stores/auth-store";
export { useCalendarStore } from "@/stores/calendar-store";
export { useSettingsStore } from "@/stores/settings-store";
export type { Calendar, CalendarEvent, CalendarTask } from "@/lib/jmap/types";
export type { CalendarViewMode } from "@/stores/calendar-store";

/** What Bulwark's calendar hands its toolbar; the block's head gets the same. */
export type CalendarToolbarProps = ComponentProps<typeof CalendarToolbar>;
/** What Bulwark's calendar hands its views; the block's get the same. */
export type CalendarMonthViewProps = ComponentProps<typeof CalendarMonthView>;
export type CalendarWeekViewProps = ComponentProps<typeof CalendarWeekView>;
export type CalendarDayViewProps = ComponentProps<typeof CalendarDayView>;
export type CalendarAgendaViewProps = ComponentProps<typeof CalendarAgendaView>;
