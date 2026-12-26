/**
 * kitomail (r7z, 26.12.2026): the phone's calendar in Mizu is a block of its own in this folder.
 * This file is its only way to Bulwark: every component, hook, function and type of Bulwark's the
 * block uses comes through here, so an update of Bulwark is checked and followed in one place.
 *
 * Bulwark's calendar in turn knows the block by one import line per part: calendar-app.tsx takes
 * CalendarToolbar from kito-cal-toolbar.tsx, which draws Bulwark's own bar everywhere but there.
 * How to follow an update: kitomail/docs/kalender-block.md.
 */
import type { ComponentProps } from "react";
import { CalendarToolbar } from "@/components/calendar/calendar-toolbar";

export { CalendarToolbar as BulwarkCalendarToolbar } from "@/components/calendar/calendar-toolbar";
export { KitoMyCalendarsSheet } from "@/components/calendar/kito-my-calendars-sheet";
export { MobileHeader } from "@/components/layout/mobile-header";
export { ContextMenuItem } from "@/components/ui/context-menu";
export { CalendarDays, ChevronDown, ChevronLeft, Globe, Printer, RefreshCw, Upload } from "@/components/icons";
export { kitoHeadRest } from "@/components/providers/kito-head-auto-hide";
export { KITO_DESIGN_MIZU, useKitoDesign } from "@/hooks/use-kito-design";
export { useKitoPhone } from "@/hooks/use-kito-phone";
export type { CalendarViewMode } from "@/stores/calendar-store";

/** What Bulwark's calendar hands its toolbar; the block's head gets the same. */
export type CalendarToolbarProps = ComponentProps<typeof CalendarToolbar>;
