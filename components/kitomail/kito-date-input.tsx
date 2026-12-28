"use client";

import { KitoWheelDateButton } from "@/components/kitomail/kito-wheel-button";
import { useKitoWheels } from "@/hooks/use-kito-wheels";
import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";

/**
 * kitomail (r8i, 27.12.2026): a date in one of the phone's forms that may be left empty (a
 * birthday, a task's due date, a search's From and To). The iPhone's picker has no button to
 * delete: its "Reset" goes back to the field's default value, the `value` attribute. React keeps
 * that equal to the date for a controlled input, so "Reset" did nothing and a date could not be
 * taken out again. Here the date is set as the value alone and the default stays empty.
 *
 * r8o (28.12.2026): on Android kitomail's own wheels (hooks/use-kito-wheels.ts), with a button that
 * takes the date out. `over`: the row shows the date itself, the field lies unseen over it.
 */
export function KitoDateInput({ value, onChange, over = false, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange"> & {
  /** "yyyy-MM-dd", or "" for none. */
  value: string;
  onChange: (value: string) => void;
  over?: boolean;
  "data-testid"?: string;
}) {
  const wheels = useKitoWheels();
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (input.current && input.current.value !== value) input.current.value = value;
  });
  if (wheels) {
    return <KitoWheelDateButton value={value} onChange={onChange} label={props["aria-label"] ?? ""} clearable over={over} testId={props["data-testid"]} />;
  }
  return <input {...props} ref={input} type="date" onChange={(e) => onChange(e.target.value)} />;
}

/**
 * kitomail (r8o): a date that is always set (an event's start and end, the end of a series): the
 * browser's field as it was, on Android kitomail's wheels.
 */
export function KitoDateField({ value, onChange, label, title, className }: {
  /** "yyyy-MM-dd". */
  value: string;
  onChange: (value: string) => void;
  label: string;
  /** The name of the sheet, where the label only makes sense in its row. */
  title?: string;
  className?: string;
}) {
  const wheels = useKitoWheels();
  if (wheels) return <KitoWheelDateButton value={value} onChange={onChange} label={label} title={title} className={className} />;
  return <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className={className} aria-label={label} />;
}
