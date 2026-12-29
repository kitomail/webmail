import type { useTranslations } from "next-intl";
import { formatAlertRowLabel } from "@/components/calendar/alert-list-editor";
import type { AlertRow } from "@/lib/calendar-alerts";
import { kitoChoiceKey, kitoReminderChoices, kitoReminderValue } from "@/lib/kito-reminders";

type T = ReturnType<typeof useTranslations>;

/** kitomail: a list of reminders in one line, e.g. „15 Minuten vorher“ or „Keine Erinnerung“. `t`: the calendar's texts. */
export function kitoReminderText(rows: Omit<AlertRow, "id">[], keptCount: number, t: T): string {
  const parts = rows.map((row) => formatAlertRowLabel(row, t));
  if (keptCount > 0) parts.push(t("alerts.other", { count: keptCount }));
  return parts.length > 0 ? parts.join(", ") : t("alerts.none");
}

/**
 * kitomail (29.12.2026, r8w, variant A): the menu of a reminder row - no reminder, the usual
 * times, „Anpassen“ last. A reminder that is none of these stands first, as it is.
 */
export function kitoReminderMenu(rows: Omit<AlertRow, "id">[], keptCount: number, allDay: boolean, t: T) {
  const value = kitoReminderValue(rows, keptCount, allDay);
  return {
    value,
    options: [
      ...(value === "current" ? [{ value, label: kitoReminderText(rows, keptCount, t) }] : []),
      { value: "none", label: t("alerts.none") },
      ...kitoReminderChoices(allDay).map((c) => ({ value: kitoChoiceKey(c), label: formatAlertRowLabel({ ...c, action: "display" }, t) })),
      { value: "custom", label: t("alerts.customize") },
    ],
  };
}
