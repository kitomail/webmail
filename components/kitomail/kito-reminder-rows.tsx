"use client";

import { useTranslations } from "next-intl";
import { Selector } from "@/components/icons";
import { KitoHint, KitoRowButton } from "@/components/kitomail/kito-rows";
import { formatAlertUnitLabel, kitoNewRow } from "@/components/calendar/alert-list-editor";
import type { AlertAction, AlertRow } from "@/lib/calendar-alerts";
import { kitoUnitChoices, kitoUnitValue, kitoWithUnit } from "@/lib/kito-reminders";

/**
 * kitomail (11.12.2026, shared since r8w): reminders in a card, two lines each: the amount on
 * the left and the unit on the right, the kind under it on the right; "None" first among the
 * units takes the reminder away. „+ Add reminder“ last. In the event form and for the default
 * reminder. All-day events: days and weeks before at nine, or nine on the day.
 */
export function KitoReminderRows({ rows, onChange, keptCount = 0, allDay }: {
  rows: AlertRow[];
  onChange: (rows: AlertRow[]) => void;
  /** Reminders the rows can't show; they stay as they are. */
  keptCount?: number;
  allDay: boolean;
}) {
  const t = useTranslations("calendar");
  const update = (row: AlertRow) => onChange(rows.map((r) => (r.id === row.id ? row : r)));
  return (
    <>
      {rows.length === 0 && keptCount === 0 && (
        <div data-kito-row="" data-kito-row-static="" data-kito-alert-none=""><span data-kito-row-label="">{t("alerts.none")}</span></div>
      )}
      {rows.map((row) => (
        <div key={row.id} data-kito-alert-row="" data-testid="kito-alert-row">
          <div data-kito-alert-line="">
            {row.unit !== "at_time" && (
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={999}
                value={row.value}
                onChange={(e) => { const n = parseInt(e.target.value, 10); update({ ...row, value: Number.isFinite(n) ? Math.max(1, n) : 1 }); }}
                aria-label={t("alerts.amount")}
                data-kito-alert-num=""
              />
            )}
            <label data-kito-alert-pick="">
              <span>{formatAlertUnitLabel(row, t)}</span>
              <Selector aria-hidden="true" />
              <select
                value={kitoUnitValue(row)}
                aria-label={t("alerts.unit")}
                data-title={t("alerts.title")}
                data-testid="kito-alert-unit"
                onChange={(e) => {
                  if (e.target.value === "none") onChange(rows.filter((r) => r.id !== row.id));
                  else update(kitoWithUnit(row, e.target.value));
                }}
              >
                <option value="none">{t("tasks.alert_none")}</option>
                {kitoUnitChoices(row, allDay).map((u) => <option key={u.value} value={u.value}>{formatAlertUnitLabel(u, t)}</option>)}
              </select>
            </label>
          </div>
          <div data-kito-alert-line="" data-kito-alert-kind="">
            <label data-kito-alert-pick="">
              <span>{row.action === "email" ? t("alerts.action_email") : t("alerts.action_display")}</span>
              <Selector aria-hidden="true" />
              <select value={row.action} aria-label={t("alerts.action")} data-title={t("alerts.title")} data-testid="kito-alert-action" onChange={(e) => update({ ...row, action: e.target.value as AlertAction })}>
                <option value="display">{t("alerts.action_display")}</option>
                <option value="email">{t("alerts.action_email")}</option>
              </select>
            </label>
          </div>
        </div>
      ))}
      {keptCount > 0 && (
        <KitoHint>{t("alerts.kept", { count: keptCount })}</KitoHint>
      )}
      <KitoRowButton label={<>+ {t("alerts.add")}</>} tone="action" onClick={() => onChange([...rows, kitoNewRow(allDay)])} testId="kito-event-add-reminder" />
    </>
  );
}
