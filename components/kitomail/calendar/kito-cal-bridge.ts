/**
 * kitomail (r7z, 26.12.2026): the phone's calendar in Mizu is a block of its own in this folder.
 * This file is its only way to Bulwark: every component, hook, function and type of Bulwark's the
 * block uses comes through here, so an update of Bulwark is checked and followed in one place.
 *
 * Bulwark's calendar in turn knows the block by one import line per part: calendar-app.tsx takes
 * CalendarToolbar from kito-cal-toolbar.tsx, CalendarMonthView from kito-cal-month.tsx, (r8c) the
 * week, the day and the agenda from kito-cal-views.tsx and (r8d) the tasks from kito-cal-tasks.tsx,
 * which draw Bulwark's own everywhere but there. How to follow an update: kitomail/docs/kalender-block.md.
 */
import type { ComponentProps } from "react";
import { CalendarAgendaView } from "@/components/calendar/calendar-agenda-view";
import { CalendarDayView } from "@/components/calendar/calendar-day-view";
import { CalendarMonthView } from "@/components/calendar/calendar-month-view";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";
import { CalendarWeekView } from "@/components/calendar/calendar-week-view";
import { TaskListView } from "@/components/calendar/task-list-view";
import { TaskToolbar } from "@/components/calendar/task-toolbar";

export { CalendarViewSkeleton as BulwarkCalendarViewSkeleton } from "@/components/boot-skeleton/calendar-skeleton";
export { KitoCalBootView } from "@/components/kitomail/calendar-boot/kito-cal-boot";
export { KitoTodayIcon } from "@/components/kitomail/kito-today-icon";
export { CalendarMonthView as BulwarkCalendarMonthView } from "@/components/calendar/calendar-month-view";
export { fitMonthWeek } from "@/components/kitomail/calendar/kito-cal-fit";
export { CalendarToolbar as BulwarkCalendarToolbar } from "@/components/calendar/calendar-toolbar";
export { CalendarAgendaView as BulwarkCalendarAgendaView, agendaDayPart } from "@/components/calendar/calendar-agenda-view";
export { CalendarDayView as BulwarkCalendarDayView } from "@/components/calendar/calendar-day-view";
export { CalendarWeekView as BulwarkCalendarWeekView } from "@/components/calendar/calendar-week-view";
export { AllHoursToggle, HiddenEventsIndicator } from "@/components/calendar/display-hours-controls";
export { TaskContextMenu } from "@/components/calendar/task-context-menu";
export { TaskListView as BulwarkTaskListView, filterTasksForList, isTaskOverdue } from "@/components/calendar/task-list-view";
export { TaskToolbar as BulwarkTaskToolbar } from "@/components/calendar/task-toolbar";
export { KitoMyCalendarsSheet } from "@/components/calendar/kito-my-calendars-sheet";
export { MobileHeader } from "@/components/layout/mobile-header";
export { PluginActions } from "@/components/plugins/plugin-actions";
export { ContextMenuItem } from "@/components/ui/context-menu";
export { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Flag, Globe, Plus, Printer, RefreshCw, Upload, X } from "@/components/icons";
export { KITO_FOOT_AWAY, kitoHeadAway, kitoHeadRest } from "@/components/providers/kito-head-auto-hide";
export { useCalendarLocale } from "@/hooks/use-calendar-locale";
export { useCollectionNames } from "@/hooks/use-collection-names";
export { useContextMenu } from "@/hooks/use-context-menu";
export { useCvdColor } from "@/hooks/use-cvd-color";
export { useDisplayDateFormatter } from "@/hooks/use-display-date-formatter";
export { useDisplayHours } from "@/hooks/use-display-hours";
export { useEventUserEmails } from "@/hooks/use-event-user-emails";
export { KITO_DESIGN_MIZU, useKitoDesign } from "@/hooks/use-kito-design";
export { useKitoPhone } from "@/hooks/use-kito-phone";
export { useKitoStep } from "@/hooks/use-kito-step";
export { useReplyEmailsFor } from "@/hooks/use-reply-emails";
export { FONT_SIZE_SCALE } from "@/lib/accessibility-settings";
export { clipToDisplayHours, partitionByDisplayHours, type DisplayHours } from "@/lib/calendar-display-range";
export { endAfterEventLength } from "@/lib/calendar-event-length";
export { isDeclinedByUser, movedEventUpdates } from "@/lib/calendar-participants";
export { gridReplyState } from "@/lib/calendar-reply-state";
export { groupTasksByDueDay } from "@/lib/calendar-tasks";
export {
  formatIsoInTimeZone,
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
export { KITO_BASE, kitoPageName, kitoPageState, kitoStepBack, kitoStepsBusy, kitoStepsSettled, pushKitoPage } from "@/lib/kito-steps";
export { prefersReducedMotion } from "@/lib/reduced-motion";
export { parseTaskDue } from "@/lib/task-due-parser";
export { nestTasks, type NestedTaskRow } from "@/lib/task-subtasks";
export { displayNow, fromDisplayDate, getEffectiveTimeZone, isDisplayToday, isDisplayTomorrow } from "@/lib/timezone";
export { useAuthStore } from "@/stores/auth-store";
export { useCalendarStore } from "@/stores/calendar-store";
export { useSettingsStore } from "@/stores/settings-store";
export type { Calendar, CalendarEvent, CalendarTask } from "@/lib/jmap/types";
export type { CalendarViewMode } from "@/stores/calendar/types";
export type { MoveEventHandler } from "@/hooks/use-time-grid-interactions";
export type { TaskViewFilter } from "@/stores/task-store";

/** What Bulwark's calendar hands its toolbar; the block's head gets the same. */
export type CalendarToolbarProps = ComponentProps<typeof CalendarToolbar>;
/** What Bulwark's calendar hands its views; the block's get the same. */
export type CalendarMonthViewProps = ComponentProps<typeof CalendarMonthView>;
export type CalendarWeekViewProps = ComponentProps<typeof CalendarWeekView>;
export type CalendarDayViewProps = ComponentProps<typeof CalendarDayView>;
export type CalendarAgendaViewProps = ComponentProps<typeof CalendarAgendaView>;
export type TaskToolbarProps = ComponentProps<typeof TaskToolbar>;
export type TaskListViewProps = ComponentProps<typeof TaskListView>;
