"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { KitoDateSheet, KitoTimeSheet, KitoWhenSheet } from "@/components/kitomail/kito-wheels";
import { useKitoWheels } from "@/hooks/use-kito-wheels";
import { shortDate } from "@/lib/kito-wheels";
import { formatTimeOfDay } from "@/lib/time-of-day";
import { useSettingsStore } from "@/stores/settings-store";

/**
 * kitomail (r8o): the date or time in a form where kitomail's wheels pick it. `over` is a button
 * that lies unseen over a row that shows the value itself, as the phone's own field does there;
 * otherwise the button is the value.
 */
export function KitoWheelDateButton({ value, onChange, label, title = label, clearable = false, over = false, className, testId }: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  title?: string;
  clearable?: boolean;
  over?: boolean;
  className?: string;
  testId?: string;
}) {
  const locale = useLocale();
  const t = useTranslations("contacts.form");
  const [open, setOpen] = useState(false);
  const text = shortDate(value, locale);
  return (
    <>
      <button type="button" className={className} data-kito-wheel-open={over ? "over" : "date"} data-empty={text ? undefined : ""}
        aria-label={text ? `${label}, ${text}` : label} aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid={testId}>
        {over ? null : text || t("anniversary_date")}
      </button>
      <KitoDateSheet isOpen={open} title={title} value={value} onClose={() => setOpen(false)}
        onPick={(date) => { setOpen(false); onChange(date); }}
        onClear={clearable ? () => { setOpen(false); onChange(""); } : undefined} />
    </>
  );
}

export function KitoWheelTimeButton({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const timeFormat = useSettingsStore((s) => s.timeFormat);
  const [open, setOpen] = useState(false);
  const text = formatTimeOfDay(value, timeFormat);
  return (
    <>
      {/* "2:30 PM" stays in that order in a right-to-left language. */}
      <button type="button" dir="ltr" data-kito-wheel-open="time" aria-label={`${label}, ${text}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {text}
      </button>
      <KitoTimeSheet isOpen={open} title={label} value={value} onClose={() => setOpen(false)} onPick={(time) => { setOpen(false); onChange(time); }} />
    </>
  );
}

/** r8p: a day and a time in one sheet, unseen over a row that shows them itself (out of office). */
export function KitoWheelWhenButton({ value, onChange, label, start, testId }: {
  /** "yyyy-MM-ddTHH:mm", or "" for none. */
  value: string;
  onChange: (value: string) => void;
  label: string;
  start?: string;
  testId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-kito-wheel-open="over" aria-label={label} aria-haspopup="dialog" onClick={() => setOpen(true)} data-testid={testId} />
      <KitoWhenSheet isOpen={open} title={label} value={value} start={start} onClose={() => setOpen(false)}
        onPick={(when) => { setOpen(false); onChange(when); }}
        onClear={() => { setOpen(false); onChange(""); }} />
    </>
  );
}

/**
 * A row's date and time together: on a narrow phone they go under the label as one, instead of
 * running out of the card. Without the wheels the row stays as it was.
 */
export function KitoWhen({ children }: { children: ReactNode }) {
  return useKitoWheels() ? <span data-kito-when-values="">{children}</span> : <>{children}</>;
}
