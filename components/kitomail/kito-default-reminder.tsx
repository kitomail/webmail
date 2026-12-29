"use client";

import { Fragment, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { AlertListEditor } from "@/components/calendar/alert-list-editor";
import { KitoCard, KitoGroupLabel, KitoHint } from "@/components/kitomail/kito-rows";
import { KitoSelectRow } from "@/components/kitomail/kito-choice";
import { KitoReminderRows } from "@/components/kitomail/kito-reminder-rows";
import { kitoReminderMenu, kitoReminderText } from "@/components/kitomail/kito-reminder-menu";
import { Select, SettingItem } from "@/components/settings/settings-section";
import { useAccountStore } from "@/stores/account-store";
import { useAuthStore } from "@/stores/auth-store";
import { useCalendarStore } from "@/stores/calendar-store";
import { toast } from "@/stores/toast-store";
import { alertsToRows, newAlertRow, rowsToAlerts, type AlertRow } from "@/lib/calendar-alerts";
import { kitoChoiceOf, kitoFreshAlerts, kitoLeadCalendar, kitoReminderCalendars, type KitoDefaultAlerts } from "@/lib/kito-reminders";

type Lists = { timed: AlertRow[]; allDay: AlertRow[] };

/**
 * kitomail (29.12.2026, r8w, variant A): Settings › Calendar › Default reminder, one for events
 * with a time and one for all-day events, for all the user's calendars at once. The mail server
 * keeps default reminders per calendar; a choice here is written to each of them, so events made
 * anywhere on the server follow it. „Anpassen“ opens a form for several reminders or e-mail.
 */
export function KitoDefaultReminder({ phone }: { phone: boolean }) {
  const t = useTranslations("calendar");
  const client = useAuthStore((s) => s.client);
  const calendars = useCalendarStore((s) => s.calendars);
  const isSubscription = useCalendarStore((s) => s.isSubscriptionCalendar);
  const updateCalendar = useCalendarStore((s) => s.updateCalendar);
  const accountId = useAccountStore((s) => s.activeAccountId);
  // Shown at once; the calendars follow one after the other.
  const [pending, setPending] = useState<KitoDefaultAlerts>({});
  const [form, setForm] = useState<Lists | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const own = kitoReminderCalendars(calendars, isSubscription);
  const lead = kitoLeadCalendar(own, accountId);
  if (!client || !lead) return null;

  const shown = { ...lead, ...pending };
  const lists = { timed: alertsToRows(shown.defaultAlertsWithTime), allDay: alertsToRows(shown.defaultAlertsWithoutTime, true) };

  const save = (next: Partial<Lists>) => {
    const alerts = {
      timed: next.timed && Object.values(rowsToAlerts(next.timed, lists.timed.preserved)),
      allDay: next.allDay && Object.values(rowsToAlerts(next.allDay, lists.allDay.preserved)),
    };
    const update = (): KitoDefaultAlerts => ({
      ...(alerts.timed ? { defaultAlertsWithTime: kitoFreshAlerts(alerts.timed, "timed") } : {}),
      ...(alerts.allDay ? { defaultAlertsWithoutTime: kitoFreshAlerts(alerts.allDay, "allday") } : {}),
    });
    const now = update();
    setPending((p) => ({ ...p, ...now }));
    // The shown calendar last: should one fail, the old choice is back on screen.
    const order = [...own.filter((c) => c.id !== lead.id), lead];
    queue.current = queue.current.then(async () => {
      try {
        for (const cal of order) await updateCalendar(client, cal.id, update());
      } catch {
        toast.error(t("management.error_update"));
      } finally {
        setPending((p) => Object.fromEntries(Object.entries(p).filter(([key, value]) => now[key as keyof KitoDefaultAlerts] !== value)));
      }
    });
  };

  const pick = (allDay: boolean) => (value: string) => {
    if (value === "current") return;
    if (value === "custom") { setForm({ timed: lists.timed.rows, allDay: lists.allDay.rows }); return; }
    const choice = kitoChoiceOf(value, allDay);
    const rows = choice ? [{ ...newAlertRow(choice.value, choice.unit), nine: choice.nine }] : [];
    // A choice from the menu is the only reminder: what the menu can't show goes too.
    lists[allDay ? "allDay" : "timed"].preserved = {};
    save(allDay ? { allDay: rows } : { timed: rows });
  };
  const saveForm = () => { if (form) save(form); setForm(null); };

  const fields = [false, true].map((allDay) => {
    const list = lists[allDay ? "allDay" : "timed"];
    const kept = Object.keys(list.preserved).length;
    return {
      allDay, kept,
      label: t(allDay ? "management.default_alerts_all_day" : "management.default_alerts_timed"),
      text: kitoReminderText(list.rows, kept, t),
      ...kitoReminderMenu(list.rows, kept, allDay, t),
      testId: allDay ? "kito-reminder-allday" : "kito-reminder-timed",
    };
  });

  return (
    <>
      {phone ? (
        <>
          <KitoGroupLabel>{t("settings.default_reminder")}</KitoGroupLabel>
          <KitoCard testId="kito-default-reminder">
            {fields.map((f) => <KitoSelectRow key={f.testId} label={f.label} value={f.value} shownLabel={f.text} options={f.options} onChange={pick(f.allDay)} testId={f.testId} />)}
          </KitoCard>
          <KitoHint>{t("alerts.kito_default_hint")}</KitoHint>
        </>
      ) : fields.map((f) => (
        <SettingItem key={f.testId} label={t("settings.default_reminder")} description={f.label}>
          <Select value={f.value} options={f.options} onChange={pick(f.allDay)} ariaLabel={`${t("settings.default_reminder")}, ${f.label}`} />
        </SettingItem>
      ))}

      <Dialog
        isOpen={!!form}
        onClose={() => setForm(null)}
        title={t("settings.default_reminder")}
        dirty
        // Bulwark's reminder rows are wider than the usual dialog.
        size={phone ? undefined : "lg"}
        sheetSave={{ onSave: saveForm, label: t("management.save") }}
        footer={<><Button variant="outline" onClick={() => setForm(null)}>{t("management.cancel")}</Button><Button onClick={saveForm}>{t("management.save")}</Button></>}
      >
        <div data-kito-page="" data-testid="kito-default-reminder-form" className={phone ? undefined : "space-y-4"}>
          {form && fields.map((f) => {
            const key = f.allDay ? "allDay" as const : "timed" as const;
            const change = (rows: AlertRow[]) => setForm((old) => old && { ...old, [key]: rows });
            return phone ? (
              <Fragment key={key}>
                <KitoGroupLabel>{f.label}</KitoGroupLabel>
                <KitoCard><KitoReminderRows rows={form[key]} onChange={change} keptCount={f.kept} allDay={f.allDay} /></KitoCard>
              </Fragment>
            ) : (
              <div key={key}>
                <p className="text-sm font-medium mb-1">{f.label}</p>
                <AlertListEditor rows={form[key]} onChange={change} keptCount={f.kept} allDay={f.allDay} />
              </div>
            );
          })}
          {phone ? <KitoHint>{t("alerts.kito_default_hint")}</KitoHint> : <p className="text-sm text-muted-foreground">{t("alerts.kito_default_hint")}</p>}
        </div>
      </Dialog>
    </>
  );
}
