"use client";

import { TimeField } from "@/components/ui/time-field";
import { useMediaQuery } from "@/hooks/use-media-query";
import { formatTimeOfDay } from "@/lib/time-of-day";
import { useSettingsStore } from "@/stores/settings-store";

/**
 * kitomail (r8e, 27.12.2026): a time in one of the phone's forms. A tap opens the phone's own
 * picker, on the iPhone the wheels, on Android the clock; Bulwark's TimeField there brings the
 * keyboard with letters. The time shown is in the app's 12- or 24-hour setting, which a time input
 * does not know: the input lies unseen over it, as on the vacation page (data-kito-date).
 *
 * A narrow window without a touch screen keeps TimeField: there the unseen input would be typed in.
 */
export function KitoTimeField({ value, onChange, label }: {
  /** "HH:mm" (24-hour). */
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const touch = useMediaQuery("(any-pointer: coarse)");
  const timeFormat = useSettingsStore((s) => s.timeFormat);
  if (!touch) return <TimeField value={value} onChange={onChange} aria-label={label} />;
  return (
    <span data-kito-time="">
      {/* "2:30 PM" stays in that order in a right-to-left language. */}
      <span aria-hidden="true" dir="ltr">{formatTimeOfDay(value, timeFormat)}</span>
      <input
        type="time"
        data-kito-date=""
        value={value}
        // The iPhone's "Reset" empties the field: an event has a time, so the last one stays.
        onChange={(e) => { if (e.target.value) onChange(e.target.value.slice(0, 5)); }}
        aria-label={label}
      />
    </span>
  );
}
