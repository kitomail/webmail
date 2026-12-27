"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import {
  KITO_BASE,
  kitoPageName,
  kitoPageState,
  kitoStepBack,
  kitoStepsBusy,
  kitoStepsSettled,
  pushKitoPage,
  useCalendarStore,
  type CalendarViewMode,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { setKitoMonthForm, type KitoMonthForm } from "@/components/kitomail/calendar/kito-cal-form";
import { keepKitoCalHour, takeKitoCalHourLeft } from "@/components/kitomail/calendar/kito-cal-hour-kept";
import { dayKey, monthKey, parseDay } from "@/components/kitomail/calendar/kito-cal-months";
import { keepKitoCalPlace, takeKitoCalPlaceLeft, type KitoCalPlace } from "@/components/kitomail/calendar/kito-cal-place";
import { kitoCalShown } from "@/components/kitomail/calendar/kito-cal-shown";

/** A view as it was left: Back finds it there again. */
interface KitoCalLeft {
  view: CalendarViewMode;
  form: KitoMonthForm | null;
  /** The picked day (yyyy-MM-dd). */
  day: string;
  place: KitoCalPlace | null;
  /** The time at the top of the week or the day (minutes from midnight). */
  hour: number | null;
  /** The view this one was opened from. */
  from: CalendarViewMode | null;
}

/** By the name of its history entry (KITO_BASE). In memory only: gone with the page. */
const left = new Map<string, KitoCalLeft>();

const nameOf = (view: CalendarViewMode, form: KitoMonthForm | null) => (view === "month" ? `${view}:${form}` : view);

/**
 * kitomail (r8i, 27.12.2026): every view of the calendar is one step for Back, as everything that
 * opens on the phone (lib/kito-steps.ts): from a day back to the month at the same place, from the
 * week back to the agenda it was picked in. Turning pages is none. The view is also found as it was
 * when Back leads here from Mail or Contacts.
 *
 * Returns `backTo(view)`: true when that view is one step below and Back has been asked to go
 * there, so that ‹ and the swipe do the same.
 */
export function useKitoCalSteps({ view, form, selectedDate, onView }: {
  view: CalendarViewMode;
  form: KitoMonthForm;
  selectedDate: Date;
  onView: (view: CalendarViewMode) => void;
}): (view: CalendarViewMode) => boolean {
  const month = view === "month" ? form : null;
  const now = { view, form: month, day: dayKey(selectedDate) };
  // What was on screen before this commit, and the entry it stands on.
  const on = useRef<{ view: CalendarViewMode; form: KitoMonthForm | null; day: string; from: CalendarViewMode | null }>({ ...now, from: null });
  const here = useRef<string | null>(null);
  const back = useRef<{ entry: string; from: CalendarViewMode | null } | null>(null);
  const show = useRef(onView);
  useEffect(() => { show.current = onView; });

  const keep = useCallback((gone: boolean) => {
    if (!here.current) return;
    const { view: old, form: oldForm, day, from } = on.current;
    const place = takeKitoCalPlaceLeft();
    const hour = takeKitoCalHourLeft();
    // Scrolled on: the day it was at (the head picks that day before it changes the view).
    const at = old !== "agenda" ? day : gone ? dayKey(kitoCalShown() ?? parseDay(day)) : dayKey(useCalendarStore.getState().selectedDate);
    const inSight = !place || place.shown.includes(monthKey(parseDay(at)));
    left.set(here.current, { view: old, form: oldForm, day: inSight ? at : `${place.month}-01`, place, hour, from });
  }, []);

  const restore = useCallback((entry: string, was: KitoCalLeft) => {
    const same = nameOf(was.view, was.form) === nameOf(on.current.view, on.current.form);
    if (same) here.current = entry;
    else back.current = { entry, from: was.from };
    // From a day in another month the way back leads to that month, as its arrow says.
    if (!(was.view === "month" && on.current.view === "day") && was.day !== on.current.day) {
      useCalendarStore.getState().setSelectedDate(parseDay(was.day));
    }
    if (same) return;
    if (was.form) setKitoMonthForm(was.form);
    if (was.view === "month") keepKitoCalPlace(was.place);
    if (was.hour !== null) keepKitoCalHour(was.hour);
    // A day is a look at one, not the view to start with next time.
    if (was.view === "day") useCalendarStore.getState().showViewMode("day");
    else show.current(was.view);
  }, []);

  // Before anything of the new view is painted: iOS takes its picture for the swipe with the entry.
  useLayoutEffect(() => {
    if (here.current === null) return;
    const before = on.current;
    if (nameOf(before.view, before.form) === nameOf(now.view, now.form)) {
      on.current = { ...now, from: before.from };
      return;
    }
    keep(false);
    const landed = back.current;
    back.current = null;
    if (landed) {
      here.current = landed.entry;
      on.current = { ...now, from: landed.from };
      return;
    }
    pushKitoPage(kitoPageState());
    on.current = { ...now, from: before.view };
    here.current = null;
    // At once, or when a menu's entry that is just going has gone.
    const name = () => { here.current = kitoPageName(); };
    if (!kitoStepsBusy()) name();
    else void kitoStepsSettled().then(name);
  });

  useLayoutEffect(() => {
    here.current = kitoPageName();
    const was = left.get(here.current);
    if (was) restore(here.current, was);
    const onPop = (event: PopStateEvent) => {
      const entry = (event.state as Record<string, unknown> | null)?.[KITO_BASE];
      if (typeof entry !== "string" || entry === here.current) return;
      const target = left.get(entry);
      if (target) restore(entry, target);
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      keep(true);
      here.current = null;
    };
  }, [keep, restore]);

  return useCallback((to) => {
    if (on.current.from !== to || back.current) return false;
    kitoStepBack();
    return true;
  }, []);
}
