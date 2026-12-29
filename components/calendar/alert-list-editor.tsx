"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Trash2, Plus } from "@/components/icons";
import type { Calendar, CalendarEvent, CalendarEventAlert } from "@/lib/jmap/types";
import {
  describeAlert,
  getEffectiveAlerts,
  newAlertRow,
  type AlertAction,
  type AlertRow,
} from "@/lib/calendar-alerts";
import { kitoUnitChoices, kitoUnitValue, kitoWithUnit } from "@/lib/kito-reminders";

type CalendarT = ReturnType<typeof useTranslations>;

/** The reminder "+ Add reminder" starts with: 10 minutes before, or the day before at nine. */
export const kitoNewRow = (allDay: boolean): AlertRow => (allDay ? { ...newAlertRow(1, "days"), nine: true, allDay } : newAlertRow(10, "minutes"));

const selectClass =
  "rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-hidden";

/** kitomail: a reminder's unit in its menu; "Days before, 9:00" for all-day events. */
export function formatAlertUnitLabel({ unit, nine }: Pick<AlertRow, "unit" | "nine">, t: CalendarT): string {
  const label = {
    at_time: nine ? "alerts.kito_on_day" : "alerts.at_time",
    minutes: "alerts.unit_minutes_before",
    hours: "alerts.unit_hours_before",
    days: "alerts.unit_days_before",
    weeks: "alerts.unit_weeks_before",
  }[unit];
  return nine ? t("alerts.kito_at_nine", { label: t(label) }) : t(label);
}

/** "15 minutes before", plus "by email" for email alerts. */
export function formatAlertRowLabel(row: Omit<AlertRow, "id">, t: CalendarT): string {
  let label: string;
  switch (row.unit) {
    case "at_time": label = t(row.nine ? "alerts.kito_on_day" : "alerts.at_time"); break;
    case "minutes": label = t("alerts.minutes_before", { count: row.value }); break;
    case "hours": label = t("alerts.hours_before", { count: row.value }); break;
    case "days": label = t("alerts.days_before", { count: row.value }); break;
    case "weeks": label = t("alerts.weeks_before", { count: row.value }); break;
  }
  if (row.nine) label = t("alerts.kito_at_nine", { label });
  return row.action === "email" ? t("alerts.by_email", { label }) : label;
}

/** One line for an event's effective alerts, calendar defaults included. */
export function formatEventAlertsLabel(event: CalendarEvent, calendars: Calendar[], t: CalendarT): string | null {
  const alerts = getEffectiveAlerts(event, calendars);
  if (!alerts) return null;
  const labels: string[] = [];
  for (const alert of Object.values(alerts)) {
    const row = describeAlert(alert, !!event.showWithoutTime);
    if (row) labels.push(formatAlertRowLabel(row, t));
  }
  return labels.length > 0 ? labels.join(", ") : null;
}

/** Read-only list of an alert map, for alerts that come from calendar defaults. */
export function AlertSummary({ alerts, allDay = false }: { alerts: Record<string, CalendarEventAlert> | null; allDay?: boolean }) {
  const t = useTranslations("calendar");
  const labels: string[] = [];
  let other = 0;
  for (const alert of Object.values(alerts ?? {})) {
    const row = describeAlert(alert, allDay);
    if (row) labels.push(formatAlertRowLabel(row, t));
    else other += 1;
  }
  if (labels.length === 0 && other === 0) {
    return <p className="text-sm text-muted-foreground">{t("alerts.none")}</p>;
  }
  return (
    <ul className="text-sm space-y-0.5">
      {labels.map((label, i) => <li key={i}>{label}</li>)}
      {other > 0 && <li className="text-muted-foreground">{t("alerts.other", { count: other })}</li>}
    </ul>
  );
}

interface AlertListEditorProps {
  rows: AlertRow[];
  onChange: (rows: AlertRow[]) => void;
  /** Alerts the rows can't show (absolute, after the start); saved unchanged. */
  keptCount?: number;
  disabled?: boolean;
  /** kitomail: for all-day events, whose reminders come at nine. */
  allDay?: boolean;
  /** Shown next to "Add reminder". */
  extraAction?: ReactNode;
}

/**
 * Edits reminders as rows of amount, unit and action (notification or email).
 * Each row is an offset before the start; alerts that don't fit stay with the
 * caller and are only counted here.
 */
export function AlertListEditor({ rows, onChange, keptCount = 0, disabled = false, allDay = false, extraAction }: AlertListEditorProps) {
  const t = useTranslations("calendar");

  const update = (id: string, patch: Partial<Omit<AlertRow, "id">>) => {
    onChange(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  return (
    <div>
      {rows.length === 0 && keptCount === 0 ? (
        <p className="text-sm text-muted-foreground">{t("alerts.none")}</p>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            // kitomail (r8w): wraps, or the kind and the bin end up outside the event form's panel.
            <div key={row.id} className="flex flex-wrap items-center gap-2">
              {row.unit !== "at_time" && (
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={row.value}
                  disabled={disabled}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    update(row.id, { value: Number.isFinite(n) ? Math.max(1, n) : 1 });
                  }}
                  className="w-20"
                  aria-label={t("alerts.amount")}
                />
              )}
              <select
                value={kitoUnitValue(row)}
                disabled={disabled}
                onChange={(e) => update(row.id, kitoWithUnit(row, e.target.value))}
                className={`flex-1 min-w-0 ${selectClass}`}
                aria-label={t("alerts.unit")}
              >
                {kitoUnitChoices(row, allDay).map((u) => <option key={u.value} value={u.value}>{formatAlertUnitLabel(u, t)}</option>)}
              </select>
              <select
                value={row.action}
                disabled={disabled}
                onChange={(e) => update(row.id, { action: e.target.value as AlertAction })}
                className={selectClass}
                aria-label={t("alerts.action")}
              >
                <option value="display">{t("alerts.action_display")}</option>
                <option value="email">{t("alerts.action_email")}</option>
              </select>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
                className="p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
                aria-label={t("alerts.remove")}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {keptCount > 0 && (
            <p className="text-xs text-muted-foreground">{t("alerts.kept", { count: keptCount })}</p>
          )}
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onChange([...rows, kitoNewRow(allDay)])}
          className="inline-flex items-center gap-1 text-sm text-primary hover:underline disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          {t("alerts.add")}
        </button>
        {extraAction}
      </div>
    </div>
  );
}
