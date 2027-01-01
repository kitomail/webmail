"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { KitoActionSheet } from "@/components/kitomail/action-sheet";
import type { RecurrenceEditScope } from "@/components/calendar/recurrence-scope-dialog";
import { isRecurringTask } from "@/lib/calendar-task-scope";
import type { CalendarTask } from "@/lib/jmap/types";

/**
 * kitomail (30.12.2026): on the phone a sheet asks before a task is deleted (Style Guide,
 * Rückfragen); wider screens ask in the task itself (calendar-question.tsx). One of a series says
 * how much of it goes, in Bulwark's words, and a tap on a line answers.
 */
export function KitoDeleteTask({ task, onAnswer }: {
  task: CalendarTask | null;
  onAnswer: (scope: RecurrenceEditScope | null) => void;
}) {
  const t = useTranslations("calendar");
  const repeats = !!task && isRecurringTask(task);
  if (task && repeats) {
    return (
      <KitoActionSheet
        isOpen
        onClose={() => onAnswer(null)}
        title={t("delete_dialog.task_title")}
        message={`${t("recurrence_scope.task_repeats")} ${t("recurrence_scope.delete_no_undo")}`}
        cancelText={t("recurrence_scope.cancel")}
        actions={[
          { label: t("recurrence_scope.delete_this_task"), destructive: true, onSelect: () => onAnswer("this") },
          { label: t("recurrence_scope.delete_following_tasks"), destructive: true, onSelect: () => onAnswer("this_and_future") },
          { label: t("recurrence_scope.delete_all_tasks"), destructive: true, onSelect: () => onAnswer("all") },
        ]}
      />
    );
  }
  return (
    <ConfirmDialog
      isOpen={!!task}
      onClose={() => onAnswer(null)}
      onConfirm={() => onAnswer("this")}
      title={t("delete_dialog.task_title")}
      message={t("delete_dialog.task_message", { title: task?.title || t("tasks.no_title") })}
      confirmText={t("delete_dialog.confirm")}
      variant="destructive"
    />
  );
}
