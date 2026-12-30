"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import { Check, Plus } from "@/components/icons";
import { KitoCard, KitoGroupLabel, KitoRowButton } from "@/components/kitomail/kito-rows";
import { KitoNewCalendarSheet } from "@/components/calendar/kito-new-calendar-sheet";
import { CALENDAR_KIND_COMPONENTS } from "@/components/calendar/calendar-kind-picker";
import { useCvdColor } from "@/hooks/use-cvd-color";
import { useCollectionNames } from "@/hooks/use-collection-names";
import { useAuthStore } from "@/stores/auth-store";
import { useCalendarStore } from "@/stores/calendar-store";
import { toast } from "@/stores/toast-store";
import type { Calendar } from "@/lib/jmap/types";

/**
 * kitomail (11.12.2026): „My calendars“ on the phone, from the calendar's
 * ⋮. One card with the calendars (round colour dot, name, check mark while
 * shown - a tap shows or hides it, as Bulwark's filter), shared calendars
 * under their account's name as Bulwark groups them, and „+ New calendar“,
 * which opens the New calendar sheet one level down.
 */
export function KitoMyCalendarsSheet({ isOpen, onClose, calendars, selectedCalendarIds, onToggleVisibility }: {
  isOpen: boolean;
  onClose: () => void;
  calendars: Calendar[];
  selectedCalendarIds: string[];
  onToggleVisibility: (id: string) => void;
}) {
  const t = useTranslations("calendar");
  const tMgmt = useTranslations("calendar.management");
  const shownName = useCollectionNames();
  const paint = useCvdColor();
  const client = useAuthStore((s) => s.client);
  const createCalendar = useCalendarStore((s) => s.createCalendar);
  const [newOpen, setNewOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const own = calendars.filter((c) => !c.isShared);
  const groups = new Map<string, { accountName: string; cals: Calendar[] }>();
  for (const c of calendars.filter((cal) => cal.isShared)) {
    const key = c.accountId || c.accountName || c.id;
    if (!groups.has(key)) groups.set(key, { accountName: c.accountName || key, cals: [] });
    groups.get(key)!.cals.push(c);
  }

  const row = (cal: Calendar) => {
    const shown = selectedCalendarIds.includes(cal.id);
    return (
      <KitoRowButton
        key={cal.id}
        icon={<span data-kito-cal-swatch="" style={{ backgroundColor: paint(cal.color || "#9B59EE") }} />}
        label={shownName.calendar(cal)}
        value={shown ? <Check aria-hidden="true" data-kito-row-check="" /> : null}
        chevron={false}
        onClick={() => onToggleVisibility(cal.id)}
        testId={`kito-my-calendar-${cal.id}`}
      />
    );
  };

  const create = async (name: string, color: string) => {
    if (!client) return false;
    setBusy(true);
    try {
      const created = await createCalendar(client, { name, color, isVisible: true, isSubscribed: true }, { components: CALENDAR_KIND_COMPONENTS.events });
      if (!created) { toast.error(tMgmt("error_create")); return false; }
      toast.success(tMgmt("calendar_created"));
      return true;
    } catch {
      toast.error(tMgmt("error_create"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Dialog isOpen={isOpen && !newOpen} onClose={onClose} title={t("my_calendars")}>
        <div data-kito-page="" data-testid="kito-my-calendars">
          {own.length > 0 && <KitoCard>{own.map(row)}</KitoCard>}
          {Array.from(groups.values()).map((group) => (
            <div key={group.accountName}>
              <KitoGroupLabel>{group.accountName}</KitoGroupLabel>
              <KitoCard>{group.cals.map(row)}</KitoCard>
            </div>
          ))}
          {client && (
            <KitoCard>
              <KitoRowButton icon={<Plus />} label={tMgmt("add_calendar")} tone="action" onClick={() => setNewOpen(true)} testId="kito-my-calendars-new" />
            </KitoCard>
          )}
        </div>
      </Dialog>
      <KitoNewCalendarSheet
        isOpen={isOpen && newOpen}
        onBack={() => setNewOpen(false)}
        onClose={() => { setNewOpen(false); }}
        onCreate={create}
        busy={busy}
      />
    </>
  );
}
