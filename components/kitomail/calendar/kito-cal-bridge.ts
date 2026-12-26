/**
 * kitomail (r7z, 26.12.2026): the phone's calendar in Mizu is a block of its own in this folder.
 * This file is its only way to Bulwark: every component, hook, function and type of Bulwark's the
 * block uses comes through here, so an update of Bulwark is checked and followed in one place.
 *
 * Bulwark's calendar in turn knows the block by one import line per part: calendar-app.tsx takes
 * CalendarToolbar from kito-cal-toolbar.tsx and CalendarMonthView from kito-cal-month.tsx, which
 * draw Bulwark's own everywhere but there. How to follow an update: kitomail/docs/kalender-block.md.
 */
import type { ComponentProps } from "react";
import { CalendarMonthView } from "@/components/calendar/calendar-month-view";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";

export { CalendarMonthView as BulwarkCalendarMonthView, fitMonthWeek } from "@/components/calendar/calendar-month-view";
export { CalendarToolbar as BulwarkCalendarToolbar } from "@/components/calendar/calendar-toolbar";
export { agendaDayPart } from "@/components/calendar/calendar-agenda-view";
export { KitoMyCalendarsSheet } from "@/components/calendar/kito-my-calendars-sheet";
export { MobileHeader } from "@/components/layout/mobile-header";
export { ContextMenuItem } from "@/components/ui/context-menu";
export { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Globe, Printer, RefreshCw, Upload } from "@/components/icons";
export { KITO_FOOT_AWAY, kitoHeadAway, kitoHeadRest } from "@/components/providers/kito-head-auto-hide";
export { useCalendarLocale } from "@/hooks/use-calendar-locale";
export { useCollectionNames } from "@/hooks/use-collection-names";
export { useCvdColor } from "@/hooks/use-cvd-color";
export { useDisplayDateFormatter } from "@/hooks/use-display-date-formatter";
export { KITO_DESIGN_MIZU, useKitoDesign } from "@/hooks/use-kito-design";
export { useKitoPhone } from "@/hooks/use-kito-phone";
export { useReplyEmailsFor } from "@/hooks/use-reply-emails";
export { FONT_SIZE_SCALE } from "@/lib/accessibility-settings";
export { isDeclinedByUser } from "@/lib/calendar-participants";
export { groupTasksByDueDay } from "@/lib/calendar-tasks";
export { getEventDayBounds, getEventEndDate, getEventStartDate, getPrimaryCalendarId } from "@/lib/calendar-utils";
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
/** What Bulwark's calendar hands its month; the block's month gets the same. */
export type CalendarMonthViewProps = ComponentProps<typeof CalendarMonthView>;
