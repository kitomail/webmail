import { useCalendarStore } from "@/stores/calendar-store";

/**
 * kitomail (r8a, 26.12.2026): an event saved into a calendar that is not ticked under "My calendars"
 * was reported as saved and nowhere to be seen. Its calendar is ticked again, on the phone and on
 * the desktop, as if the user had done it there (kept with the synced settings).
 */
export function kitoShowSavedCalendar(calendarIds: Record<string, boolean> | null | undefined): void {
  const { calendars, selectedCalendarIds, toggleCalendarVisibility } = useCalendarStore.getState();
  for (const [id, holds] of Object.entries(calendarIds ?? {})) {
    if (!holds || selectedCalendarIds.includes(id)) continue;
    const calendar = calendars.find((c) => c.id === id);
    if (calendar && !calendar.isTasksOnly) toggleCalendarVisibility(id);
  }
}
