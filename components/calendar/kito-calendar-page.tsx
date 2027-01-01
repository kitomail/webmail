"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import { Check } from "@/components/icons";
import { useCollectionNames } from "@/hooks/use-collection-names";
import { groupCalendarsByAccount, takesEvents } from "@/lib/calendar-targets";
import { useAccountStore } from "@/stores/account-store";
import { sanitizeColor } from "@/lib/calendar-event-color";
import { KitoCard, KitoGroupLabel } from "@/components/kitomail/kito-rows";
import { Dialog } from "@/components/ui/dialog";
import { useCvdColor } from "@/hooks/use-cvd-color";
import type { Calendar } from "@/lib/jmap/types";

/** The calendars by account, as components/calendar/calendar-select.tsx groups them. */
function useCalendarGroups(items: Calendar[]) {
  const accounts = useAccountStore((s) => s.accounts);
  const activeAccountId = useAccountStore((s) => s.activeAccountId);
  return useMemo(() => groupCalendarsByAccount(items, accounts, activeAccountId), [items, accounts, activeAccountId]);
}

/** kitomail: a calendar's colour as a dot (kitomail.css, [data-kito-cal-swatch]). */
export function KitoCalendarDot({ calendar }: { calendar: Calendar | undefined }) {
  const paint = useCvdColor();
  return <span data-kito-cal-swatch="" style={{ backgroundColor: paint(sanitizeColor(calendar?.color)) }} aria-hidden="true" />;
}

/**
 * kitomail (r8k, 28.12.2026): an event's calendar on the phone, picked on a page of its own: the
 * device's own menu can't show the calendars' colours.
 */
export function KitoCalendarPage({ isOpen, title, calendars, value, onSelect, onBack, onCloseAll }: {
  isOpen: boolean;
  title: string;
  calendars: Calendar[];
  value: string;
  onSelect: (calendarId: string) => void;
  onBack: () => void;
  onCloseAll: () => void;
}) {
  const tShell = useTranslations("shell");
  const shownName = useCollectionNames();
  const t = useTranslations("ux_p2_pim_cal");
  const label = (calendar: Calendar) => {
    const name = shownName.calendar(calendar);
    return takesEvents(calendar, calendars) ? name : t("task_list_not_in_calendar", { name });
  };
  const groups = useCalendarGroups(calendars);
  return (
    <Dialog
      isOpen={isOpen}
      onClose={onBack}
      title={title}
      sheetBack={{ onBack, label: tShell("back"), onCloseAll }}
      testId="kito-event-calendar-page"
    >
      <div data-kito-page="">
        {groups.map((group) => (
          <div key={group.key} data-kito-choice-group="">
            {group.label !== null && <KitoGroupLabel>{group.label}</KitoGroupLabel>}
            <KitoCard>
              {group.calendars.map((calendar) => (
                <button key={calendar.id} type="button" data-kito-row="" aria-pressed={calendar.id === value} onClick={() => onSelect(calendar.id)}>
                  <KitoCalendarDot calendar={calendar} />
                  <span data-kito-row-label="">{label(calendar)}</span>
                  {calendar.id === value && <Check aria-hidden="true" data-kito-row-check="" />}
                </button>
              ))}
            </KitoCard>
          </div>
        ))}
      </div>
    </Dialog>
  );
}
