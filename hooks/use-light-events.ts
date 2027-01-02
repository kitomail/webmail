"use client";

import { useSettingsStore } from "@/stores/settings-store";
import { useKitoPhone } from "@/hooks/use-kito-phone";
import { KITOMAIL_FEATURES } from "@/lib/kitomail-features";

/**
 * kitomail (02.01.2027, r9k): whether an event is drawn light, a tint of its calendar's colour with a
 * bar at its start: always on a desktop, on the phone as the setting says.
 */
export function useLightEvents(): boolean {
  const chosen = useSettingsStore((state) => state.calendarTintedEvents);
  const phone = useKitoPhone();
  return chosen || (KITOMAIL_FEATURES.lightEvents && !phone);
}
