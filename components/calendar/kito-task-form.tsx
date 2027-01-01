"use client";

import { useState } from "react";
import { parseISO } from "date-fns";
import { ChevronRight, Subtask, Trash2 } from "@/components/icons";
import { CalendarSelect } from "@/components/calendar/calendar-select";
import { RecurrenceEditor } from "@/components/calendar/recurrence-editor";
import { RecurrenceScopeDialog, type RecurrenceEditScope } from "@/components/calendar/recurrence-scope-dialog";
import type { RecurrenceOption } from "@/components/calendar/recurrence-field";
import type { TaskForm } from "@/components/calendar/task-modal";
import { KitoSelectRow, KitoSwitchRow } from "@/components/kitomail/kito-choice";
import { KitoDateInput } from "@/components/kitomail/kito-date-input";
import { KitoCard, KitoHint, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoTimeField } from "@/components/kitomail/kito-time-field";
import { KitoWhen } from "@/components/kitomail/kito-wheel-button";
import { PluginSlot } from "@/components/plugins/plugin-slot";
import { Dialog } from "@/components/ui/dialog";
import { useCollectionNames } from "@/hooks/use-collection-names";
import { useKitoDiscard } from "@/hooks/use-kito-discard";
import { formStart } from "@/lib/calendar-event-form-values";
import type { CalendarTask } from "@/lib/jmap/types";
import { displayNow } from "@/lib/timezone";

/**
 * kitomail: on the phone the task is a form sheet like Create event (Style Guide,
 * Formular-Blatt): X and check mark in the head, fields in cards, Delete as a red row
 * at the bottom (11.12.2026), no footer. The sheet opens without the keyboard. What the fields hold
 * and what a save writes is the editor's own (task-modal.tsx).
 */
export function KitoTaskForm({ form, scoped, onSave }: {
  form: TaskForm;
  /** The changes are for some of the occurrences: a sheet asks for which. */
  scoped: boolean;
  onSave: (scope?: RecurrenceEditScope) => void;
}) {
  const {
    task, onDelete, onClose, onAddSubtask, t, tUx, tP2, isEdit, titleRef, pluginTaskProps, writableCalendars, shownParent, title, setTitle,
    description, setDescription, dueDate, setDueDate, dueTime, setDueTime, showTime, setShowTime, priority, setPriority, progress, setProgress,
    calendarId, setCalendarId, calendarOptions, recurrenceField, recurrence, customRule, showRecurrenceEditor, setShowRecurrenceEditor,
    handleRecurrenceEditorSave, handleRecurrenceEditorCancel, alertOption, setAlertOption, setAlertTouched, saving, isDirty,
  } = form;
  const shownName = useCollectionNames();
  const { whenDiscarded, dialog } = useKitoDiscard(isDirty);
  const [today] = useState(displayNow);
  const repeatable = !!(dueDate || task?.start);
  const list = calendarOptions.find((c) => c.id === calendarId);
  const [askScope, setAskScope] = useState(false);
  const save = () => { if (scoped) setAskScope(true); else onSave(); };
  return (
    <>
      <Dialog
        isOpen
        onClose={() => whenDiscarded(onClose)}
        title={isEdit ? t("tasks.edit") : t("tasks.create")}
        sheetSave={{ onSave: save, disabled: !title.trim() || saving, label: t("tasks.save") }}
        testId="kito-task-form"
      >
        <div data-kito-page="" data-kito-task-form="">
          {shownParent && (
            <KitoHint>
              <span data-testid="task-parent" data-kito-task-parent="">
                <Subtask aria-hidden="true" />
                {t("tasks.subtask_of", { title: shownParent.title || t("tasks.no_title") })}
              </span>
            </KitoHint>
          )}
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                ref={titleRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t("tasks.title_placeholder")}
                aria-label={t("tasks.title_placeholder")}
              />
            </div>
            <div data-kito-row="" data-kito-row-static="">
              <textarea
                data-kito-ev-description=""
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("tasks.description_placeholder")}
                aria-label={t("form.description")}
                rows={3}
              />
            </div>
          </KitoCard>
          {task && onAddSubtask && writableCalendars.some((c) => task.calendarIds?.[c.id]) && (
            <KitoCard>
              <KitoRowButton icon={<Subtask />} label={t("tasks.add_subtask")} tone="action" onClick={() => onAddSubtask(task)} testId="task-add-subtask" />
            </KitoCard>
          )}
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="" data-kito-ev-when="">
              <span data-kito-row-label="">{t("tasks.due_date")}</span>
              <KitoWhen>
                <KitoDateInput value={dueDate} onChange={setDueDate} aria-label={t("tasks.due_date")} data-testid="kito-task-due" />
                {showTime && <KitoTimeField value={dueTime} onChange={setDueTime} label={t("tasks.due_date")} />}
              </KitoWhen>
            </div>
            {dueDate && (
              <KitoSwitchRow
                label={t("tasks.include_time")}
                checked={showTime}
                onChange={(on) => { setShowTime(on); if (on && !dueTime) setDueTime("09:00"); }}
                testId="kito-task-include-time"
              />
            )}
            {repeatable && (
              <KitoSelectRow
                label={t("recurrence.title")}
                value={recurrence}
                options={[
                  { value: "none", label: t("recurrence.none") },
                  { value: "daily", label: t("recurrence.daily") },
                  { value: "weekly", label: t("recurrence.weekly") },
                  { value: "monthly", label: t("recurrence.monthly") },
                  { value: "yearly", label: t("recurrence.yearly") },
                  { value: "custom", label: recurrenceField.customRuleSummary || t("recurrence.custom") },
                ]}
                onChange={(v) => recurrenceField.chooseRecurrence(v as RecurrenceOption)}
              />
            )}
            {recurrence === "custom" && !showRecurrenceEditor && repeatable && (
              <KitoRowButton label={t("recurrence.edit_custom")} tone="action" onClick={() => setShowRecurrenceEditor(true)} />
            )}
          </KitoCard>
          {showRecurrenceEditor && (
            <div data-kito-ev-extra="">
              <RecurrenceEditor
                rule={customRule}
                eventStart={(() => {
                  const from = dueDate ? formStart(dueDate, dueTime, !(showTime && dueTime)) : task?.start;
                  const d = from ? parseISO(from) : null;
                  return d && !isNaN(d.getTime()) ? d : today;
                })()}
                onSave={handleRecurrenceEditorSave}
                onCancel={handleRecurrenceEditorCancel}
              />
            </div>
          )}
          <KitoCard>
            <KitoSelectRow
              label={t("tasks.priority")}
              value={priority}
              options={[
                { value: "none", label: t("tasks.priority_none") },
                { value: "high", label: t("tasks.priority_high") },
                { value: "medium", label: t("tasks.priority_medium") },
                { value: "low", label: t("tasks.priority_low") },
              ]}
              onChange={(v) => setPriority(v as typeof priority)}
            />
            <KitoSelectRow
              label={t("tasks.progress")}
              value={progress ?? "needs-action"}
              options={[
                { value: "needs-action", label: tUx("task_status_not_started") },
                { value: "in-process", label: tUx("task_status_in_progress") },
                { value: "completed", label: t("tasks.progress_completed") },
                { value: "cancelled", label: t("tasks.progress_cancelled") },
              ]}
              onChange={(v) => setProgress(v as CalendarTask["progress"])}
            />
            {calendarOptions.length > 1 && (
              <div data-kito-row="" data-kito-row-static="" data-kito-select-row="" data-kito-ev-calendar="">
                <span data-kito-row-label="">{tP2("task_list_label")}</span>
                <span data-kito-row-value="">{list ? shownName.calendar(list) : ""}</span>
                <ChevronRight aria-hidden="true" data-kito-row-chevron="" />
                <CalendarSelect kind="task" calendars={calendarOptions} value={calendarId} onChange={setCalendarId} aria-label={tP2("task_list_label")} />
              </div>
            )}
            <KitoSelectRow
              label={t("tasks.alert")}
              value={alertOption}
              options={[
                { value: "none", label: t("tasks.alert_none") },
                { value: "at_time", label: t("tasks.alert_at_time") },
                { value: "5", label: t("tasks.alert_5min") },
                { value: "15", label: t("tasks.alert_15min") },
                { value: "30", label: t("tasks.alert_30min") },
                { value: "60", label: t("tasks.alert_1hr") },
                { value: "1440", label: t("tasks.alert_1day") },
              ]}
              onChange={(v) => { setAlertOption(v as typeof alertOption); setAlertTouched(true); }}
            />
          </KitoCard>
          {pluginTaskProps && <PluginSlot name="task-detail-section" className="w-full empty:hidden" extraProps={pluginTaskProps} />}
          {isEdit && onDelete && task && (
            <KitoCard>
              <KitoRowButton icon={<Trash2 />} label={t("tasks.delete")} tone="danger" onClick={() => onDelete(task.id)} testId="kito-task-delete" />
            </KitoCard>
          )}
        </div>
      </Dialog>
      <RecurrenceScopeDialog
        isOpen={askScope}
        actionType="edit"
        itemType="task"
        onSelect={(scope) => { setAskScope(false); onSave(scope); }}
        onClose={() => setAskScope(false)}
      />
      {dialog}
    </>
  );
}
