"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  AlertTriangle, AlignLeft, Bell, CalendarDays, Clock, FolderOpen, Lock, MapPin, MoreVertical, Paperclip, Pencil, Repeat, Trash2, Users, Video,
} from "@/components/icons";
import { AnswerBars } from "@/components/calendar/answer-bars";
import { formatEventAlertsLabel } from "@/components/calendar/alert-list-editor";
import { EventAttachmentList, EventAttachmentsRow } from "@/components/calendar/event-attachments";
import { EventDateTime } from "@/components/calendar/event-date-time";
import { getRecurrenceLabel } from "@/components/calendar/event-detail-popover";
import type { EventForm } from "@/components/calendar/event-modal";
import { KitoCalendarDot, KitoCalendarPage } from "@/components/calendar/kito-calendar-page";
import { useKitoEventFiles } from "@/components/calendar/kito-event-files";
import { ParticipantInput } from "@/components/calendar/participant-input";
import { RecurrenceEditor } from "@/components/calendar/recurrence-editor";
import { RecurrenceScopeDialog } from "@/components/calendar/recurrence-scope-dialog";
import type { RecurrenceOption } from "@/components/calendar/recurrence-field";
import { ParticipantStatusBadge } from "@/components/calendar/rsvp-buttons";
import { saveEvent } from "@/components/calendar/save-event";
import { SchedulingTimeline } from "@/components/calendar/scheduling-assistant";
import { FilePickerDialog } from "@/components/files/file-picker-dialog";
import { KitoSelectRow, KitoSwitchRow } from "@/components/kitomail/kito-choice";
import { KitoDateField } from "@/components/kitomail/kito-date-input";
import { KitoEventPlace } from "@/components/kitomail/kito-event-place";
import { kitoReminderMenu, kitoReminderText } from "@/components/kitomail/kito-reminder-menu";
import { KitoReminderRows } from "@/components/kitomail/kito-reminder-rows";
import { KitoCard, KitoHint, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoTimeField } from "@/components/kitomail/kito-time-field";
import { KitoWhen } from "@/components/kitomail/kito-wheel-button";
import { PluginSlot } from "@/components/plugins/plugin-slot";
import { TimeZonePicker } from "@/components/settings/time-zone-picker";
import { Dialog } from "@/components/ui/dialog";
import { LinkifiedText } from "@/components/ui/linkified-text";
import { useKitoDiscard } from "@/hooks/use-kito-discard";
import { alertsToRows, getCalendarDefaultAlerts, newAlertRow } from "@/lib/calendar-alerts";
import { getEventColor } from "@/lib/calendar-event-color";
import { getParticipantList } from "@/lib/calendar-participants";
import { findMeetingLink, locationAction, mapsUrl, primaryLocationName } from "@/lib/event-links";
import { hostOrText } from "@/lib/http-url";
import type { CalendarEvent } from "@/lib/jmap/types";
import { kitoChoiceOf } from "@/lib/kito-reminders";
import { gateLinkClick } from "@/lib/plugin-hook-result";
import { linkCallback } from "@/lib/plugin-sandbox/slot-callbacks";
import { timeZoneCity } from "@/lib/time-zone-choices";
import { displayNow } from "@/lib/timezone";
import { useSettingsStore } from "@/stores/settings-store";

/**
 * kitomail: an event on the phone, after the Style Guide - the view (Termin-Ansicht), its form
 * (Formular-Blatt, Termin erstellen) and the form's calendar page, each a sheet. What the fields
 * hold and what a save writes is the editor's own (event-modal.tsx), which draws wider screens.
 */
export function KitoEventSheet({ form }: { form: EventForm }) {
  const { event } = form.props;
  const { mode } = form.display;
  const { rsvpMode } = form.permissions;
  return (mode === "view" || rsvpMode) && event ? <KitoEventView form={form} event={event} /> : <KitoEventForm form={form} />;
}

/** One line of the view: its symbol, then what it says. */
function Line({ icon: Icon, children, testId }: { icon: typeof Clock; children: ReactNode; testId?: string }) {
  return (
    <div className="flex items-start gap-2.5" data-testid={testId}>
      <Icon className="w-4 h-4 text-muted-foreground mt-0.5 flex-shrink-0" />
      {children}
    </div>
  );
}

/**
 * X on the left, the title with its colour dot and the calendar under it, ⋮ and the
 * pencil on the right; everything about the event in one card (11.12.2026); no footer (Delete and
 * Duplicate are in ⋮).
 */
function KitoEventView({ form, event }: { form: EventForm; event: CalendarEvent }) {
  const { calendars, onClose, onMore, onRsvp } = form.props;
  const { t, paint, shownName, noThirdParty, locale, setMode } = form.display;
  const { canEditBody, rsvpMode, organizerInfo, resolveContactName } = form.permissions;
  const { eventDescription } = form.when;
  const { attachments, downloadAttachment } = form.files;
  const { eventDetailProps } = form.plugins;
  const { answerView, handleAnswer } = form.keyboard;
  const mapsProvider = useSettingsStore((s) => s.mapsProvider);
  const calendar = calendars.find((c) => event.calendarIds[c.id]);
  const color = paint(getEventColor(event, calendar));
  const place = primaryLocationName(event) ?? null;
  // Invitations (Teams above all) bury the join URL in the description; it counts as the meeting link.
  const meeting = findMeetingLink(event);
  // No maps link while third-party traffic is off, as on the card.
  const placeHref = place
    ? (() => { const action = locationAction(place, meeting); return action.kind === "url" ? action.uri : noThirdParty ? null : mapsUrl(action.query, mapsProvider); })()
    : null;
  const people = getParticipantList(event, { resolveName: resolveContactName });
  const repeats = getRecurrenceLabel(event, t, locale);
  const reminder = formatEventAlertsLabel(event, calendars, t);
  const isPrivate = !!event.privacy && event.privacy !== "public";

  return (
    <Dialog
      isOpen
      onClose={onClose}
      title={<><span data-kito-ev-view-dot="" style={{ backgroundColor: color }} aria-hidden="true" />{event.title || t("events.no_title")}</>}
      description={calendar ? shownName.calendar(calendar) : undefined}
      sheetView={{
        actions: (
          <>
            {onMore && (
              <button type="button" data-kito-sheet-more="" aria-label={t("toolbar.more")} aria-haspopup="menu" onClick={(e) => onMore(e.currentTarget)} data-testid="kito-event-more">
                <MoreVertical aria-hidden="true" />
              </button>
            )}
            {canEditBody && (
              <button type="button" data-kito-sheet-save="" aria-label={t("events.edit")} onClick={() => setMode("edit")} data-testid="kito-event-edit">
                <Pencil aria-hidden="true" />
              </button>
            )}
          </>
        ),
      }}
      testId="kito-event-view"
    >
      <div data-kito-page="" data-kito-event-view="">
        {rsvpMode && (
          <div data-kito-ev-extra="">
            <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
              <CalendarDays className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
              <div className="text-sm">
                <p className="font-medium text-foreground">
                  {t("participants.invited_by", { name: organizerInfo?.name || organizerInfo?.email || t("participants.organizer") })}
                </p>
                <p className="text-muted-foreground mt-0.5">{t("participants.respond_below")}</p>
              </div>
            </div>
          </div>
        )}
        <KitoCard>
          <div data-kito-ev-view-card="">
            <EventDateTime event={event} display={form.display} />
            {repeats && <Line icon={Repeat}><span className="text-sm text-foreground">{repeats}</span></Line>}
            {(event.freeBusyStatus === "free" || isPrivate) && (
              <Line icon={isPrivate ? Lock : Clock} testId="event-visibility">
                <span className="text-sm text-foreground">
                  {[
                    event.freeBusyStatus === "free" ? t("form.shown_free") : null,
                    event.privacy === "private" ? t("form.visibility_private") : null,
                    event.privacy === "secret" ? t("form.visibility_secret") : null,
                  ].filter(Boolean).join(" · ")}
                </span>
              </Line>
            )}
            {reminder && <Line icon={Bell}><span className="text-sm text-foreground">{reminder}</span></Line>}
            {place && (
              <Line icon={MapPin}>
                {placeHref ? (
                  <a href={placeHref} target="_blank" rel="noreferrer" onClick={gateLinkClick} onAuxClick={gateLinkClick} className="text-sm text-primary hover:underline min-w-0 break-words" title={place}>
                    {/^https?:\/\//i.test(place) ? hostOrText(place) : place}
                  </a>
                ) : (
                  <KitoEventPlace name={place} copyLabel={t("detail.copy_location")} />
                )}
              </Line>
            )}
            {meeting?.uri && (
              <Line icon={Video}>
                <a href={meeting.uri} target="_blank" rel="noreferrer" onClick={gateLinkClick} onAuxClick={gateLinkClick} className="text-sm text-primary hover:underline truncate" title={meeting.uri}>
                  {hostOrText(meeting.uri)}
                </a>
              </Line>
            )}
            {people.length > 0 && (
              <Line icon={Users}>
                <div className="text-sm min-w-0">
                  <span className="text-muted-foreground">{t("participants.count", { count: people.length })}</span>
                  <div className="mt-1 space-y-0.5">
                    {people.map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate text-foreground" title={p.email}>
                          {p.name || p.email}
                          {p.isOrganizer && <span className="text-muted-foreground ms-1">({t("participants.organizer_role")})</span>}
                          {p.optional && <span className="text-muted-foreground ms-1">({t("participants.optional_role")})</span>}
                        </span>
                        <ParticipantStatusBadge status={p.status} />
                      </div>
                    ))}
                  </div>
                </div>
              </Line>
            )}
            {eventDescription && (
              <Line icon={AlignLeft}>
                <p className="text-sm text-muted-foreground whitespace-pre-line break-words"><LinkifiedText text={eventDescription} /></p>
              </Line>
            )}
            {attachments.length > 0 && <EventAttachmentsRow attachments={attachments} onDownload={downloadAttachment} />}
          </div>
        </KitoCard>
        {eventDetailProps && <PluginSlot name="calendar-event-detail" className="w-full" extraProps={eventDetailProps} />}
        {onRsvp && <AnswerBars view={answerView} className="empty:hidden" onRespond={handleAnswer} />}
      </div>
    </Dialog>
  );
}

/**
 * The reminder as one row with a menu (r8w, r8x): the default reminder, none or the usual times.
 * Null while the reminders' own rows show: after „Anpassen“, with several or one by e-mail.
 */
function useKitoReminder({ props: { calendars }, display: { t }, when: { allDay }, calendar: { calendarId }, alerts }: EventForm) {
  const { useDefaultAlerts, setUseDefaultAlerts, preservedAlerts, setPreservedAlerts, alertRows, setAlertRows, setRefreshDefaults, defaultAlerts, customizeAlerts } = alerts;
  const [ownRows, setOwnRows] = useState(() => !useDefaultAlerts
    && (alertRows.length > 1 || alertRows.some((row) => row.action !== "display") || Object.keys(preservedAlerts).length > 0));
  const backToDefaults = useCallback(() => { setUseDefaultAlerts(true); setRefreshDefaults(true); setOwnRows(false); }, [setUseDefaultAlerts, setRefreshDefaults]);
  const row = useMemo(() => {
    if (!useDefaultAlerts && ownRows) return null;
    const current = alertsToRows(getCalendarDefaultAlerts(calendars.find((c) => c.id === calendarId), allDay), allDay);
    const textOf = (list: typeof current) => kitoReminderText(list.rows, Object.keys(list.preserved).length, t);
    const standard = { value: "default", label: `${t("settings.default_reminder")} (${textOf(current)})`, short: `${t("management.default")} (${textOf(current)})` };
    const own = useDefaultAlerts ? alertsToRows(defaultAlerts, allDay) : { rows: alertRows, preserved: preservedAlerts };
    const menu = kitoReminderMenu(own.rows, Object.keys(own.preserved).length, allDay, t);
    const shownLabel = textOf(own);
    // An event keeps the default it was made with: „default“ stands for the one of today.
    const isStandard = useDefaultAlerts && shownLabel === textOf(current);
    return {
      value: isStandard ? "default" : menu.value,
      shownLabel,
      options: [standard, ...menu.options.filter((o) => !isStandard || o.value !== "current")],
    };
  }, [useDefaultAlerts, ownRows, calendars, calendarId, allDay, defaultAlerts, alertRows, preservedAlerts, t]);
  const pick = useCallback((value: string) => {
    if (value === "current") return;
    if (value === "default") { backToDefaults(); return; }
    if (value === "custom") { if (useDefaultAlerts) customizeAlerts(); setOwnRows(true); return; }
    const choice = kitoChoiceOf(value, allDay);
    setAlertRows(choice ? [{ ...newAlertRow(choice.value, choice.unit), nine: choice.nine, allDay }] : []);
    setPreservedAlerts({});
    setUseDefaultAlerts(false);
  }, [allDay, backToDefaults, customizeAlerts, useDefaultAlerts, setAlertRows, setPreservedAlerts, setUseDefaultAlerts]);
  return { row, pick, backToDefaults };
}

function KitoEventForm({ form }: { form: EventForm }) {
  const { event, onClose, onDelete, startInEditMode } = form.props;
  const { t, isEdit } = form.display;
  const tShell = useTranslations("shell");
  const { isSaving } = form.guests;
  const { selectableCalendars, calendarId, setCalendarId } = form.calendar;
  const { isDirty, backToView, series } = form.discard;
  const { eventFormProps } = form.plugins;
  const { hasParticipants } = form.schedule;
  const { whenDiscarded, dialog } = useKitoDiscard(isDirty);
  const [page, setPage] = useState<"form" | "calendar">("form");
  const files = useKitoEventFiles(form.display, form.files);
  // One of a series: a sheet asks which occurrences the changes are for.
  const [askScope, setAskScope] = useState(false);
  const save = () => { if (series.scoped) setAskScope(true); else void form.save.handleSave(); };
  // Leaving the form of an existing event goes back to its view, else to the grid.
  const cancel = () => whenDiscarded(isEdit ? backToView : onClose);

  return (
    <>
      <Dialog
        isOpen={page === "form"}
        onClose={cancel}
        title={isEdit ? t("events.edit") : t("events.create")}
        sheetSave={{ onSave: save, disabled: isSaving, label: t("form.save") }}
        // From the event sheet the form is one level down: ← goes back to it (Style Guide).
        sheetBack={isEdit && !startInEditMode ? { onBack: cancel, label: tShell("back") } : undefined}
        testId="kito-event-form"
      >
        <div
          data-kito-page=""
          data-kito-event-form=""
          onKeyDown={(e) => {
            if (!(e.ctrlKey || e.metaKey) || e.key !== "Enter") return;
            e.preventDefault();
            if (!isSaving) save();
          }}
        >
          <WhenFields form={form} />
          <CalendarFields form={form} onPickCalendar={() => setPage("calendar")} />
          <PlaceAndPeople form={form} />
          <Description form={form} />
          <Attachments form={form} files={files} />
          <PluginSlot name="calendar-event-form" className="w-full empty:hidden" extraProps={eventFormProps} />
          {isEdit && onDelete && (
            <KitoCard>
              <KitoRowButton icon={<Trash2 />} label={t("events.delete")} tone="danger" onClick={() => onDelete(event!.id, hasParticipants || undefined)} testId="kito-event-delete" />
            </KitoCard>
          )}
        </div>
      </Dialog>

      <KitoCalendarPage
        isOpen={page === "calendar"}
        title={t("form.calendar_select")}
        calendars={selectableCalendars}
        value={calendarId}
        onSelect={(id) => { setCalendarId(id); setPage("form"); }}
        onBack={() => setPage("form")}
        onCloseAll={() => { setPage("form"); cancel(); }}
      />

      {files.open && files.client && <FilePickerDialog client={files.client} onClose={() => files.setOpen(false)} onPick={files.pick} />}
      <RecurrenceScopeDialog
        isOpen={askScope}
        actionType="edit"
        onSelect={(scope) => { setAskScope(false); void saveEvent({ ...form, discard: { ...form.discard, series: { ...series, scope } } }); }}
        onClose={() => setAskScope(false)}
      />
      {dialog}
    </>
  );
}

function WhenFields({ form }: { form: EventForm }) {
  const { t, tEvent } = form.display;
  const {
    title, setTitle, allDay, handleAllDayChange, startDate, startTime, endDate, endTime, setEndDate, setEndTime, fieldZone, setTimeZone,
    showZonePicker, setShowZonePicker, handleStartDateChange, handleStartTimeChange,
  } = form.when;
  const {
    recurrence, customRule, customRuleSummary, chooseRecurrence, showRecurrenceEditor, setShowRecurrenceEditor, handleRecurrenceEditorSave, handleRecurrenceEditorCancel,
  } = form.repeat;
  const { alertRows, setAlertRows, preservedAlerts } = form.alerts;
  const { conflictWarnings } = form.availability;
  const { titleRef } = form.keyboard;
  const reminder = useKitoReminder(form);
  return (
    <>
      <KitoCard>
        <div data-kito-row="" data-kito-row-static="">
          <input
            data-kito-input=""
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("form.title")}
            aria-label={t("form.title")}
            maxLength={500}
          />
        </div>
        <KitoSwitchRow label={t("form.all_day_event")} checked={allDay} onChange={handleAllDayChange} testId="kito-event-allday" />
        <div data-kito-row="" data-kito-row-static="" data-kito-ev-when="">
          <span data-kito-row-label="">{t("form.start_date")}</span>
          <KitoWhen>
            <KitoDateField value={startDate} onChange={handleStartDateChange} label={t("form.start_date")} />
            {!allDay && <KitoTimeField value={startTime} onChange={handleStartTimeChange} label={t("form.start_time")} />}
          </KitoWhen>
        </div>
        <div data-kito-row="" data-kito-row-static="" data-kito-ev-when="">
          <span data-kito-row-label="">{t("form.end_date")}</span>
          <KitoWhen>
            <KitoDateField value={endDate} onChange={setEndDate} label={t("form.end_date")} />
            {!allDay && <KitoTimeField value={endTime} onChange={setEndTime} label={t("form.end_time")} />}
          </KitoWhen>
        </div>
        {/* r8x: the reminder under the end. */}
        {reminder.row ? (
          <KitoSelectRow label={t("alerts.title")} {...reminder.row} onChange={reminder.pick} wide testId="kito-event-reminder" />
        ) : (
          <>
            <div data-kito-row="" data-kito-row-static=""><span data-kito-row-label="">{t("alerts.title")}</span></div>
            <KitoReminderRows rows={alertRows} onChange={setAlertRows} keptCount={Object.keys(preservedAlerts).length} allDay={allDay} />
            <KitoRowButton label={t("alerts.use_defaults")} tone="action" onClick={reminder.backToDefaults} testId="kito-event-use-defaults" />
          </>
        )}
        {fieldZone && (
          <KitoRowButton label={tEvent("time_zone")} value={timeZoneCity(fieldZone)} onClick={() => setShowZonePicker((v) => !v)} testId="kito-event-zone" />
        )}
        <KitoSelectRow
          label={t("recurrence.title")}
          value={recurrence}
          options={[
            { value: "none", label: t("recurrence.none") },
            { value: "daily", label: t("recurrence.daily") },
            { value: "weekly", label: t("recurrence.weekly") },
            { value: "monthly", label: t("recurrence.monthly") },
            { value: "yearly", label: t("recurrence.yearly") },
            { value: "custom", label: customRuleSummary || t("recurrence.custom") },
          ]}
          wide
          onChange={(value) => chooseRecurrence(value as RecurrenceOption)}
          testId="kito-event-recurrence"
        />
        {recurrence === "custom" && !showRecurrenceEditor && (
          <KitoRowButton label={t("recurrence.edit_custom")} tone="action" onClick={() => setShowRecurrenceEditor(true)} />
        )}
      </KitoCard>
      {fieldZone && showZonePicker && (
        <div data-kito-ev-extra="" data-testid="event-time-zone">
          <TimeZonePicker value={fieldZone} onChange={setTimeZone} withAuto={false} label={tEvent("time_zone")} className="w-full" fullWidthMenu defaultOpen />
        </div>
      )}
      {showRecurrenceEditor && (
        <div data-kito-ev-extra="">
          <RecurrenceEditor
            rule={customRule}
            eventStart={(() => {
              const d = new Date(`${startDate}T${allDay ? "00:00" : (startTime || "00:00")}:00`);
              return isNaN(d.getTime()) ? displayNow() : d;
            })()}
            onSave={handleRecurrenceEditorSave}
            onCancel={handleRecurrenceEditorCancel}
          />
        </div>
      )}
      {conflictWarnings.length > 0 && (
        <div data-kito-ev-extra="" className="space-y-1.5" data-testid="event-conflict-warnings">
          {conflictWarnings.map((w) => (
            <div
              key={w.key}
              className={w.severity === "error"
                ? "text-sm rounded-md border border-destructive/50 bg-destructive/10 text-destructive px-3 py-2"
                : w.severity === "info"
                  ? "text-sm rounded-md border border-border bg-muted/40 text-muted-foreground px-3 py-2"
                  : "text-sm rounded-md border border-warning/50 bg-warning/10 text-amber-600 dark:text-amber-400 px-3 py-2"}
            >
              {w.message}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function CalendarFields({ form, onPickCalendar }: { form: EventForm; onPickCalendar: () => void }) {
  const { t, shownName } = form.display;
  const { calendarId, selectableCalendars, privacyEditable } = form.calendar;
  const { freeBusyStatus, setFreeBusyStatus, showAsPickedRef, privacy, setPrivacy, status, setStatus } = form.when;
  const { userIsOrganizer } = form.permissions;
  const chosen = selectableCalendars.find((c) => c.id === calendarId);
  return (
    <>
      <KitoCard>
        {selectableCalendars.length > 1 && (
          <KitoRowButton
            label={t("form.calendar_select")}
            value={(
              <span data-kito-cal-value="">
                <KitoCalendarDot calendar={chosen} />
                <span>{chosen ? shownName.calendar(chosen) : ""}</span>
              </span>
            )}
            onClick={onPickCalendar}
            testId="kito-event-calendar"
          />
        )}
        <KitoSelectRow
          label={t("form.show_as")}
          value={freeBusyStatus ?? "busy"}
          options={[{ value: "busy", label: t("form.show_as_busy") }, { value: "free", label: t("form.show_as_free") }]}
          onChange={(v) => { showAsPickedRef.current = true; setFreeBusyStatus(v as CalendarEvent["freeBusyStatus"]); }}
        />
        {privacyEditable && (
          <KitoSelectRow
            label={t("form.visibility")}
            value={privacy ?? "public"}
            options={[
              { value: "public", label: t("form.visibility_public") },
              { value: "private", label: t("form.visibility_private") },
              { value: "secret", label: t("form.visibility_secret") },
            ]}
            onChange={(v) => setPrivacy(v as CalendarEvent["privacy"])}
          />
        )}
        {userIsOrganizer && (
          <KitoSelectRow
            label={t("form.status")}
            value={status ?? "confirmed"}
            options={[
              { value: "confirmed", label: t("form.status_confirmed") },
              { value: "tentative", label: t("form.status_tentative") },
              { value: "cancelled", label: t("form.status_cancelled") },
            ]}
            onChange={(v) => setStatus(v as CalendarEvent["status"])}
          />
        )}
      </KitoCard>
      {privacyEditable && (
        <KitoHint>
          {privacy === "secret" ? t("form.visibility_hint_secret")
            : privacy === "private" ? t("form.visibility_hint_private")
            : t("form.visibility_hint_public")}
          {form.repeat.recurrence !== "none" && <> {t("form.visibility_series")}</>}
        </KitoHint>
      )}
    </>
  );
}

function PlaceAndPeople({ form }: { form: EventForm }) {
  const { event, maxParticipants } = form.props;
  const { t, tDelegate, tFind, labelFor, isEdit } = form.display;
  const { title, description, location, setLocation, virtualLocation, setVirtualLocation, startDate, startTime, endDate, endTime, allDay } = form.when;
  const { calendarId } = form.calendar;
  const { userIsOrganizer, existingParticipants } = form.permissions;
  const { attendees, participantInputRef, guestText, setGuestText, sendInvitations, setSendInvitations, ownerOrganizer, showOwnerOrganizer } = form.guests;
  const { statusCounts, handleAddAttendee, handleRemoveAttendee } = form.attendees;
  const { availabilityWindow, savedWindow, handlePickSlot } = form.availability;
  const { availability, participantStatus, timelineOffered } = form.schedule;
  const [timeline, setTimeline] = useState(false);
  return (
    <>
      <KitoCard>
        <div data-kito-row="" data-kito-row-static="" data-kito-row-with-icon="">
          <span data-kito-row-icon="" aria-hidden="true"><MapPin /></span>
          <input data-kito-input="" value={location} onChange={(e) => setLocation(e.target.value)} placeholder={t("form.location")} aria-label={t("form.location")} maxLength={500} />
        </div>
        <div data-kito-row="" data-kito-row-static="" data-kito-row-with-icon="">
          <span data-kito-row-icon="" aria-hidden="true"><Video /></span>
          <input data-kito-input="" type="url" value={virtualLocation} onChange={(e) => setVirtualLocation(e.target.value)} placeholder={t("form.meeting_link")} aria-label={t("form.meeting_link")} maxLength={2000} />
        </div>
        <div data-kito-row="" data-kito-row-static="" data-kito-row-with-icon="" data-kito-ev-people="">
          <span data-kito-row-icon="" aria-hidden="true"><Users /></span>
          <ParticipantInput
            id={labelFor("participants")}
            ref={participantInputRef}
            participants={attendees}
            onAdd={handleAddAttendee}
            onRemove={handleRemoveAttendee}
            // Without onToggleOptional: "Optional" is new in Bulwark 1.26, not offered on the phone (yet).
            disabled={!userIsOrganizer}
            statusOf={participantStatus}
            text={guestText}
            onTextChange={setGuestText}
            placeholder={t("participants.title")}
          />
        </div>
      </KitoCard>
      <div data-kito-ev-extra="">
        <PluginSlot
          name="calendar-event-actions"
          className="flex flex-wrap gap-2 empty:hidden"
          extraProps={{
            eventData: {
              title, description, start: startDate + "T" + startTime, end: endDate + "T" + endTime,
              isAllDay: allDay, location, virtualLocation, calendarId, uid: event?.uid,
              attendees: attendees.map((a) => a.email),
            },
            setVirtualLocation: linkCallback(setVirtualLocation, 2000),
          }}
        />
        {showOwnerOrganizer && ownerOrganizer && (
          <div className="mt-2">
            <div className="text-sm font-medium mb-1">{t("participants.organizer")}</div>
            <div className="text-sm text-muted-foreground">
              {ownerOrganizer.sentBy ? tDelegate("organizer_owner", { name: ownerOrganizer.name }) : ownerOrganizer.name}
            </div>
          </div>
        )}
        {maxParticipants != null && attendees.length > 0 && attendees.length + 1 > maxParticipants && (
          <p role="status" className="mt-1.5 flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <AlertTriangle className="mt-px h-3.5 w-3.5 flex-shrink-0" />
            {t("participants.limit_warning", { max: maxParticipants })}
          </p>
        )}
        {availability.kind === "unavailable" && (
          <p className="mt-1.5 text-xs text-muted-foreground" role="status" data-testid="participant-availability-unavailable">
            {t("participants.availability.unavailable_on_server")}
          </p>
        )}
        {availability.kind === "ok" && availability.notLookedUp && (
          <p className="mt-1 text-xs text-muted-foreground">{tFind("directory_off")}</p>
        )}
        {timelineOffered && !timeline && (
          <button type="button" onClick={() => setTimeline(true)} className="mt-1 min-h-11 text-sm text-primary" data-testid="find-a-time-link">
            {t("form.find_a_time")}
          </button>
        )}
        {timelineOffered && timeline && (
          <SchedulingTimeline attendees={attendees} start={availabilityWindow.start!} end={availabilityWindow.end!} onPick={handlePickSlot} savedWindow={savedWindow} />
        )}
        {isEdit && statusCounts && existingParticipants.length > 0 && (
          <p className="text-xs text-muted-foreground mt-1.5">
            {t("participants.status_summary", { accepted: statusCounts.accepted, pending: statusCounts.tentative + statusCounts["needs-action"] })}
          </p>
        )}
      </div>
      {attendees.length > 0 && userIsOrganizer && (
        <KitoCard>
          <KitoSwitchRow label={t("participants.send_invitations")} checked={sendInvitations} onChange={setSendInvitations} />
        </KitoCard>
      )}
    </>
  );
}

function Description({ form }: { form: EventForm }) {
  const { t } = form.display;
  const { description, setDescription } = form.when;
  return (
    <KitoCard>
      <textarea
        data-kito-ev-description=""
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder={t("form.description")}
        aria-label={t("form.description")}
        rows={5}
        maxLength={10000}
      />
    </KitoCard>
  );
}

function Attachments({ form, files }: { form: EventForm; files: ReturnType<typeof useKitoEventFiles> }) {
  const { t } = form.display;
  const tComposer = useTranslations("email_composer");
  const { userIsOrganizer } = form.permissions;
  const { keptAttachments, pendingAttachments, setPendingAttachments, setRemovedAttachments, downloadAttachment, canAttachFiles, attachInputRef, handlePickAttachments } = form.files;
  const mayAdd = canAttachFiles && userIsOrganizer;
  if (keptAttachments.length === 0 && pendingAttachments.length === 0 && !mayAdd) return null;
  return (
    <KitoCard testId="kito-event-attachments">
      <div data-kito-row="" data-kito-row-static="" data-kito-ev-attach="">
        <span data-kito-row-label="">{t("attachments.title")}</span>
      </div>
      <div data-kito-ev-attach-list="">
        <EventAttachmentList
          attachments={keptAttachments}
          onDownload={downloadAttachment}
          onRemove={userIsOrganizer ? (key) => setRemovedAttachments((r) => [...r, key]) : undefined}
          pending={pendingAttachments}
          onRemovePending={(id) => setPendingAttachments((p) => p.filter((x) => x.id !== id))}
        />
      </div>
      {/* r5k (17.12.2026, variant C): both ways as rows of the card, no menu in between - "Add file"
          opens the device's own picker, "Attach from Files" the Files sheet (kito plus, kito max). */}
      {mayAdd && (
        <>
          <KitoRowButton icon={<Paperclip />} label={t("attachments.add")} tone="action" onClick={() => attachInputRef.current?.click()} testId="kito-event-add-file" />
          {files.offered && (
            <KitoRowButton icon={<FolderOpen />} label={tComposer("attach_from_files")} tone="action" onClick={() => files.setOpen(true)} testId="kito-event-attach-files" />
          )}
          <input ref={attachInputRef} type="file" multiple hidden onChange={handlePickAttachments} />
        </>
      )}
    </KitoCard>
  );
}
