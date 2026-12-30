"use client";

import { useMemo, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { parseDay } from "@/components/kitomail/calendar/kito-cal-months";
import { KitoCalWeek, type KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import type { KitoCalDrag } from "@/components/kitomail/calendar/kito-cal-lift";
import { useKitoCalPager } from "@/components/kitomail/calendar/use-kito-cal-pager";
import { KITO_CAL_OWN_TOUCH, useKitoCalPress, type KitoPoint } from "@/components/kitomail/calendar/use-kito-cal-press";

/** The strip's height with the numbers alone, and with dots under them (px, at the normal font size). */
export const KITO_STRIP_HEIGHT = { days: 44, list: 52 } as const;

/**
 * kitomail (r8c, 26.12.2026): the seven days in the head of the week, the day and the agenda. A
 * swipe turns to the next week. `weeks` are the first days of the week before, this one and the
 * next; `below` draws what the week has under its days (its whole-day events). Another picked day
 * draws the week on screen anew and nothing else: in the agenda it changes while the list scrolls.
 */
export function KitoCalStrip({ weeks, height, week, scale, data, selected, track, along, onPick, onTurn, onCreate, onTap, onPress, lifts, below }: {
  weeks: Date[];
  /** Of the whole strip, and of the days' line. */
  height: number;
  week: number;
  scale: number;
  data: KitoWeekData;
  selected: string;
  track?: RefObject<HTMLDivElement | null>;
  /** The part of the view that goes sideways with it. */
  along?: RefObject<HTMLElement | null>;
  onPick: (day: Date) => void;
  onTurn: (step: -1 | 1) => void;
  onCreate?: (day: Date) => void;
  /** A tap and a long press below the days. */
  onTap?: (target: Element) => void;
  onPress?: (target: Element, point: KitoPoint, turnPage: (step: -1 | 1) => void) => KitoCalDrag | void;
  /** Whether the long press may lift something (useKitoCalPress). */
  lifts?: boolean;
  below?: (first: Date) => ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const ownTrack = useRef<HTMLDivElement>(null);
  const moving = track ?? ownTrack;
  const marked = useMemo<KitoWeekData>(() => ({ ...data, selected }), [data, selected]);
  const turnPage = useKitoCalPager(frame, moving, String(weeks[1].getTime()), onTurn, along);
  const dayOf = (target: Element) => target.closest<HTMLElement>("[data-kito-kal-tag]")?.dataset.kitoKalTag;
  useKitoCalPress(frame, {
    onTap: (target) => {
      const day = dayOf(target);
      if (day) onPick(parseDay(day));
      else onTap?.(target);
    },
    onPress: (onCreate || onPress) && ((target, point) => {
      const day = dayOf(target);
      if (!day) return onPress?.(target, point, turnPage);
      onCreate?.(parseDay(day));
    }),
    lifts,
  });
  return (
    <div
      ref={frame}
      data-kito-kal-fenster=""
      data-kito-kal-streifen={data.form}
      style={{ height, "--kal-t": scale, "--kal-wo": `${week}px` } as CSSProperties}
      {...KITO_CAL_OWN_TOUCH}
    >
      <div ref={moving} data-kito-kal-bahn="">
        {weeks.map((first, i) => (
          // Only the week in the middle is there to read and to tap.
          <div key={first.getTime()} inert={i !== 1} style={{ insetInlineStart: `${(i - 1) * 100}%` }}>
            <KitoCalWeek first={first} data={i === 1 ? marked : data} />
            {below?.(first)}
          </div>
        ))}
      </div>
    </div>
  );
}
