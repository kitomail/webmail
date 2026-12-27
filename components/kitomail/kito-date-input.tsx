"use client";

import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";

/**
 * kitomail (r8i, 27.12.2026): a date in one of the phone's forms that may be left empty (a
 * birthday, a task's due date, a search's From and To). The iPhone's picker has no button to
 * delete: its "Reset" goes back to the field's default value, the `value` attribute. React keeps
 * that equal to the date for a controlled input, so "Reset" did nothing and a date could not be
 * taken out again. Here the date is set as the value alone and the default stays empty.
 */
export function KitoDateInput({ value, onChange, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "onChange"> & {
  /** "yyyy-MM-dd", or "" for none. */
  value: string;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (input.current && input.current.value !== value) input.current.value = value;
  });
  return <input {...props} ref={input} type="date" onChange={(e) => onChange(e.target.value)} />;
}
