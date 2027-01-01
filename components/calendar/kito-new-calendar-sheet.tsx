"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import { KitoCard, KitoRowButton } from "@/components/kitomail/kito-rows";
import { CalendarColorPicker } from "@/components/settings/calendar-management-settings";
import { KITO_NEW_CALENDAR_COLOR } from "@/components/settings/kito-calendar-management";

/**
 * kitomail (11.12.2026, variant B): New calendar on the phone - a form
 * sheet with the name and „Farbe ›“, which opens Bulwark's calendar colours on
 * a page of their own (a tap picks and goes back). The check mark creates it.
 * Used by Settings › Calendars and by My calendars in the calendar; from the
 * latter the arrow on the left goes back to the list.
 */
export function KitoNewCalendarSheet({ isOpen, onClose, onBack, onCreate, busy }: {
  isOpen: boolean;
  onClose: () => void;
  /** One level back (My calendars) in place of the X. */
  onBack?: () => void;
  /** Resolves true once the calendar exists; the sheet then closes itself. */
  onCreate: (name: string, color: string) => Promise<boolean>;
  busy?: boolean;
}) {
  const t = useTranslations("calendar.management");
  const tShell = useTranslations("shell");
  const [name, setName] = useState("");
  const [color, setColor] = useState(KITO_NEW_CALENDAR_COLOR);
  const [colorPage, setColorPage] = useState(false);

  // Every opening starts empty.
  useEffect(() => {
    if (isOpen) { setName(""); setColor(KITO_NEW_CALENDAR_COLOR); setColorPage(false); }
  }, [isOpen]);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    if (await onCreate(trimmed, color)) onClose();
  };
  const dot = <span data-kito-cal-swatch="" style={{ backgroundColor: color }} aria-hidden="true" />;

  return (
    <>
      <Dialog
        isOpen={isOpen && !colorPage}
        onClose={onClose}
        title={t("add_calendar")}
        sheetSave={{ onSave: () => { void save(); }, disabled: !name.trim() || !!busy, label: t("create") }}
        sheetBack={onBack ? { onBack, label: tShell("back") } : undefined}
      >
        <div data-kito-page="" data-testid="kito-new-calendar">
          <KitoCard>
            <div data-kito-row="" data-kito-row-static="">
              <input
                data-kito-input=""
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void save(); } }}
                placeholder={t("name_placeholder")}
                aria-label={t("name")}
                data-testid="kito-new-calendar-name"
              />
            </div>
          </KitoCard>
          <KitoCard>
            <KitoRowButton label={t("color")} value={dot} onClick={() => setColorPage(true)} testId="kito-new-calendar-color" />
          </KitoCard>
        </div>
      </Dialog>

      <Dialog
        isOpen={isOpen && colorPage}
        onClose={() => setColorPage(false)}
        title={t("color")}
        sheetBack={{ onBack: () => setColorPage(false), label: tShell("back"), onCloseAll: onClose }}
      >
        <div data-kito-page="" data-testid="kito-new-calendar-color-page">
          <KitoCard>
            <div data-kito-cal-colors="">
              <CalendarColorPicker value={color} onChange={(c) => { setColor(c); setColorPage(false); }} allowCustom />
            </div>
          </KitoCard>
        </div>
      </Dialog>
    </>
  );
}
