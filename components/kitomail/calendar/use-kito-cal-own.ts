"use client";

import { useLocale } from "next-intl";
import {
  FONT_SIZE_SCALE,
  KITO_DESIGN_MIZU,
  shouldUseJalaliCalendar,
  useKitoDesign,
  useKitoPhone,
  useSettingsStore,
  type CalendarViewMode,
} from "@/components/kitomail/calendar/kito-cal-bridge";

/** Whether the calendar's head is the block's own: on the phone, in Mizu. */
export function useKitoCalHeadOwn(): boolean {
  const phone = useKitoPhone();
  const mizu = useKitoDesign() === KITO_DESIGN_MIZU;
  return phone && mizu;
}

/** Whether the views are the block's own as well. A calendar that counts other months (Persian) keeps Bulwark's. */
export function useKitoCalOwn(): boolean {
  const locale = useLocale();
  return useKitoCalHeadOwn() && !shouldUseJalaliCalendar(locale);
}

/**
 * Bulwark's "free scrolling" setting as the calendar has to see it (calendar-app.tsx): on in the
 * block's views, which load the page before and the next, or more as they scroll, whatever the
 * setting says for Bulwark's own.
 */
export function useKitoCalFreeScroll(setting: boolean, view: CalendarViewMode): boolean {
  const own = useKitoCalOwn();
  return setting || (own && view !== "tasks");
}

/** Settings > Accessibility > Font size, as a factor; the rows are positioned in pixels and grow with it. */
export function useKitoCalTextScale(): number {
  const size = useSettingsStore((state) => state.fontSize);
  return Math.max(1, FONT_SIZE_SCALE[size] ?? 1);
}
