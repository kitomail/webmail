"use client";

import { useEffect, useRef } from "react";
import { dayKey, parseDay, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { widenWindow } from "@/components/kitomail/calendar/use-kito-cal-events";

/** The part of Bulwark's props (ScrollWindowViewProps) that says which days it holds. */
export interface KitoWindowProps {
  focus: { date: Date; nonce: number };
  rangeStart: Date;
  rangeEnd: Date;
  windowKey: string;
  onExtendStart?: () => void;
  onExtendEnd?: () => void;
  isLoading?: boolean;
  /** Bulwark's own way to another day (jumpTo). */
  onJump?: (date: Date) => void;
}

/**
 * kitomail (r8c, 26.12.2026): keeps the days `from`…`to` (yyyy-MM-dd) of the week and the day
 * loaded. Bulwark widens its window of days, or starts one at `selected` where that ends.
 */
export function useKitoCalWindow(
  { focus, rangeStart, rangeEnd, windowKey, onExtendStart, onExtendEnd, isLoading, onJump }: KitoWindowProps,
  { selected, from, to, weekStartsOn }: { selected: string; from: string; to: string; weekStartsOn: WeekStart },
): void {
  // Opened on another day than Bulwark was led to last (picked in the month, scrolled to in the agenda).
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (dayKey(focus.date) !== selected) onJump?.(parseDay(selected));
  });
  useEffect(() => {
    if (isLoading) return;
    const before = from < dayKey(rangeStart);
    const after = to > dayKey(rangeEnd);
    if (!before && !after) return;
    widenWindow({ windowKey, weekStartsOn, rangeStart, rangeEnd, from, to, onExtendStart, onExtendEnd });
    if ((before && !onExtendStart) || (after && !onExtendEnd)) onJump?.(parseDay(selected));
  }, [from, to, windowKey, weekStartsOn, rangeStart, rangeEnd, isLoading, onExtendStart, onExtendEnd, onJump, selected]);
}
