"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ContextMenuItem,
  Globe,
  KitoMyCalendarsSheet,
  KitoTodayIcon,
  MobileHeader,
  Printer,
  RefreshCw,
  Upload,
  kitoHeadRest,
  useCalendarLocale,
  useCalendarStore,
  useKitoStep,
  type CalendarViewMode,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { KITO_MONTH_FORMS, leaveKitoYear, setKitoMonthForm, useKitoMonthForm, type KitoMonthForm } from "@/components/kitomail/calendar/kito-cal-form";
import { dayKey, monthKey, parseDay, weekDays, weeksOfMonth } from "@/components/kitomail/calendar/kito-cal-months";
import { keepKitoCalPlace } from "@/components/kitomail/calendar/kito-cal-place";
import { kitoCalShown, useKitoCalShownMonth } from "@/components/kitomail/calendar/kito-cal-shown";
import { setKitoCalSlot } from "@/components/kitomail/calendar/kito-cal-slot";
import { KitoCalTitle } from "@/components/kitomail/calendar/kito-cal-title";
import { useKitoCalToday } from "@/components/kitomail/calendar/use-kito-cal-day";
import { useKitoCalOwn } from "@/components/kitomail/calendar/use-kito-cal-own";
import type { KitoCalToolbarProps } from "@/components/kitomail/calendar/kito-cal-toolbar";
import { useKitoCalSteps } from "@/components/kitomail/calendar/use-kito-cal-steps";

const VIEWS: CalendarViewMode[] = ["month", "week", "day", "agenda"];

/**
 * kitomail (r7z, 26.12.2026, phone, Mizu): the calendar's head. Mail's head pill, and below it one
 * row: the month and its year, Today and the view menu. Outside Month the name of the
 * month leads back to it. No arrows: a swipe turns the page.
 *
 * The pill and the bars at the bottom go and come back with the scrolling as in Mail
 * (components/providers/kito-head-auto-hide.tsx). While the pill is away that marks this head with
 * `data-kito-kal-weg`: kitomail.css (1z-z219, 1z-z232) then moves the row up.
 *
 * `data-kito-kal-ansicht` names the view for the stylesheet, `data-kito-kal-suche` a search that has
 * taken the view's place.
 *
 * r8a: with the block's own month the menu offers its three forms, the head carries the letters of
 * the weekdays (`data-kito-kal-form` names the form), and a view may put something of its own under
 * them (kito-cal-slot.ts). `data-kito-kal-gleitet` marks what goes with the pill.
 *
 * r8c: the week, the day and the agenda are the block's own as well and put their days there; the
 * form then names the view. Another view starts with what is on screen, also after scrolling.
 *
 * r8d: the tasks as well; they have no weekdays and put their filters there.
 *
 * r8b (26.12.2026): opening the search changes the pill alone. Until something is typed the view is
 * still there, and so are its month, Today, the view menu and the weekdays (`data-kito-kal-sucht`
 * keeps the pill in place meanwhile); the view does not jump.
 *
 * r8q (28.12.2026): the head is glass all the time, also with the pill there (`data-kito-kal-glas`,
 * behind the row, the weekdays and what the view puts there; it goes with them). A calendar system
 * without the block's own views keeps the opaque head.
 *
 * r8j (27.12.2026): the year, a form of the month for the menu, has its number for a name and no
 * weekdays. The month's name leads to it, as the other views' leads to the month.
 *
 * r8y (30.12.2026): every view names the year with the month (kito-cal-title.tsx). Today is a sheet
 * with the day's number instead of the word, which took the year's place.
 */
export function KitoCalHead({
  selectedDate,
  visibleDate,
  viewMode,
  onToday,
  onViewModeChange,
  onImport,
  onSubscribe,
  onRefresh,
  onPrint,
  onNavigateBack,
  calendars,
  selectedCalendarIds,
  onToggleVisibility,
  enableCalendarTasks,
  onMenuClick,
  sidebarOpen,
  onOpenSearch,
  mobileSearchField,
  onCloseSearch,
  title,
  showViewSwitcher = true,
  found = false,
}: KitoCalToolbarProps) {
  const t = useTranslations("calendar");
  const tSearch = useTranslations("global_search");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [myCalendarsOpen, setMyCalendarsOpen] = useState(false);

  const own = useKitoCalOwn();
  const today = useKitoCalToday();
  const monthForm = useKitoMonthForm();
  const { weekStartsOn } = useCalendarLocale();
  const searching = !!mobileSearchField;
  const results = searching && found;
  const inMonth = viewMode === "month";
  const inYear = own && inMonth && monthForm === "year";
  // The tasks have no weekdays, and are the block's own with every calendar.
  const inTasks = viewMode === "tasks";
  const form = inTasks ? viewMode : !own || title ? undefined : inMonth ? monthForm : viewMode;

  // Another view starts with everything in place; its own way to its first position is no scrolling.
  const view = own && inMonth ? `${viewMode}:${monthForm}` : viewMode;
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    kitoHeadRest();
  }, [view]);
  // r8i: every view is one step for Back, and the open search one on top of it.
  const backTo = useKitoCalSteps({ view: viewMode, form: monthForm, selectedDate, onView: onViewModeChange });
  useKitoStep({ levels: searching ? 1 : 0, onBack: () => onCloseSearch?.(), stays: true });
  // The month keeps its place for the way back from a day, not from anywhere else. r8j: the year
  // is left with the month, and not what the calendar opens with again.
  const before = useRef(viewMode);
  useEffect(() => {
    const was = before.current;
    before.current = viewMode;
    if (was === viewMode) return;
    if (viewMode !== "month" && viewMode !== "day") keepKitoCalPlace(null);
    if (was === "month") leaveKitoYear();
  }, [viewMode]);
  useEffect(() => leaveKitoYear, []);

  const hasDates = !inTasks && !title;
  // What is on screen, which may have been scrolled away from the selected day.
  const shownMonth = useKitoCalShownMonth();
  const shown = form && hasDates && shownMonth ? parseDay(`${shownMonth}-01`) : visibleDate ?? selectedDate;
  const monthName = new Intl.DateTimeFormat(locale, { month: "long" }).format(shown);
  const yearName = new Intl.DateTimeFormat(locale, { year: "numeric" }).format(shown);
  const viewName = t(inYear ? "views.kito_month_year" : `views.${viewMode}`);
  const views = enableCalendarTasks ? [...VIEWS, "tasks" as const] : VIEWS;
  const letters = useMemo(() => {
    const narrow = new Intl.DateTimeFormat(locale, { weekday: "narrow" });
    return weekDays(weeksOfMonth(new Date(2027, 0, 1), weekStartsOn)[0]).map((day) => narrow.format(day));
  }, [locale, weekStartsOn]);
  const pickView = (value: string) => {
    const [mode, picked] = value.split(":") as [CalendarViewMode, KitoMonthForm | undefined];
    if (picked) setKitoMonthForm(picked);
    if (mode !== viewMode) leaveTo(mode);
  };
  const leaveTo = (mode: CalendarViewMode) => {
    // Scrolled away from the picked day: the other view starts there. A month stands for today, or its first day.
    const scrolledTo = kitoCalShown();
    if (form && hasDates && scrolledTo) {
      const day = !inMonth ? scrolledTo : monthKey(scrolledTo) === monthKey(selectedDate) ? selectedDate
        : monthKey(scrolledTo) === today.slice(0, 7) ? parseDay(today) : scrolledTo;
      if (dayKey(day) !== dayKey(selectedDate)) useCalendarStore.getState().setSelectedDate(day);
    }
    onViewModeChange(mode);
  };
  const canPickCalendars = !!(calendars && selectedCalendarIds && onToggleVisibility);
  const menuItems = canPickCalendars || onImport || onSubscribe || onRefresh || onPrint ? (close: () => void) => {
    const pick = (action: () => void) => () => { close(); action(); };
    return (
      <>
        {canPickCalendars && <ContextMenuItem icon={CalendarDays} label={t("my_calendars")} onClick={pick(() => setMyCalendarsOpen(true))} />}
        {onImport && <ContextMenuItem icon={Upload} label={t("toolbar.import")} onClick={pick(onImport)} />}
        {onSubscribe && <ContextMenuItem icon={Globe} label={t("toolbar.subscribe")} onClick={pick(onSubscribe)} />}
        {onRefresh && <ContextMenuItem icon={RefreshCw} label={tCommon("refresh")} onClick={pick(onRefresh)} />}
        {onPrint && <ContextMenuItem icon={Printer} label={tCommon("print")} onClick={pick(onPrint)} />}
      </>
    );
  } : undefined;

  return (
    <div
      data-kito-kal-kopf=""
      data-kito-kal-ansicht={viewMode}
      data-kito-kal-form={results ? undefined : form}
      data-kito-kal-suche={results ? "" : undefined}
      data-kito-kal-sucht={searching ? "" : undefined}
    >
      <MobileHeader
        // Without a search (Tasks) the pill names the app; the view has its name in the row below.
        title={title ?? t("title")}
        onMenu={onMenuClick}
        menuOpen={sidebarOpen}
        onOpenSearch={searching ? undefined : onOpenSearch}
        searchPlaceholder={t("search.title")}
        searchBack={searching && onCloseSearch ? { onBack: onCloseSearch, label: t("search.close") } : undefined}
        searchField={mobileSearchField ?? undefined}
        menuItems={menuItems}
      />
      {!results && (
        <div data-kito-kal-band="" data-kito-kal-gleitet="">
          {!hasDates || inYear ? (
            <div data-kito-kal-titel="">
              <span>{hasDates ? yearName : title ?? t("views.tasks")}</span>
            </div>
          ) : inMonth && !own ? (
            <div data-kito-kal-titel="">
              <span>{monthName}</span>
              <small>{yearName}</small>
            </div>
          ) : inMonth ? (
            <button
              type="button"
              data-kito-kal-titel=""
              aria-label={`${monthName} ${yearName}, ${t("views.kito_month_year")}`}
              onClick={() => { if (!backTo("year")) setKitoMonthForm("year"); }}
            >
              <ChevronLeft aria-hidden="true" />
              <KitoCalTitle date={shown} locale={locale} />
            </button>
          ) : (
            <button
              type="button"
              data-kito-kal-titel=""
              aria-label={`${monthName} ${yearName}, ${t("back_to_month")}`}
              onClick={() => {
                if (backTo("month")) return;
                if (onNavigateBack) onNavigateBack();
                else leaveTo("month");
              }}
            >
              <ChevronLeft aria-hidden="true" />
              <KitoCalTitle date={shown} locale={locale} />
            </button>
          )}
          {hasDates && (
            <button
              type="button"
              data-kito-kal-knopf="heute"
              aria-label={t("views.today")}
              onClick={() => { kitoHeadRest(); onToday(); }}
            >
              <KitoTodayIcon day={parseDay(today).getDate()} />
            </button>
          )}
          {showViewSwitcher && (
            // The system's own menu: a native select over the pill.
            <label data-kito-kal-knopf="">
              <span aria-hidden="true">{viewName}</span>
              <ChevronDown aria-hidden="true" />
              <select
                data-kito-kal-wahl=""
                value={view}
                onChange={(e) => pickView(e.target.value)}
                aria-label={t("toolbar.select_view", { view: viewName })}
                data-title={tSearch("view_label")}
              >
                {views.flatMap((v) => (v === "month" && own
                  ? KITO_MONTH_FORMS.map((f) => <option key={f} value={`month:${f}`}>{t(`views.kito_month_${f}`)}</option>)
                  : <option key={v} value={v}>{t(`views.${v}`)}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      {!results && form && (
        <>
          <div data-kito-kal-glas="" data-kito-kal-gleitet="" aria-hidden="true" />
          {hasDates && !inYear && (
            <div data-kito-kal-tage="" data-kito-kal-gleitet="" aria-hidden="true">
              {letters.map((letter, i) => <span key={i}>{letter}</span>)}
            </div>
          )}
          <div ref={setKitoCalSlot} data-kito-kal-fach="" data-kito-kal-gleitet="" />
        </>
      )}
      {canPickCalendars && (
        <KitoMyCalendarsSheet
          isOpen={myCalendarsOpen}
          onClose={() => setMyCalendarsOpen(false)}
          calendars={calendars!}
          selectedCalendarIds={selectedCalendarIds!}
          onToggleVisibility={onToggleVisibility!}
        />
      )}
    </div>
  );
}
