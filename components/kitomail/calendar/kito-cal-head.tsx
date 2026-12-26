"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ContextMenuItem,
  Globe,
  KitoMyCalendarsSheet,
  MobileHeader,
  Printer,
  RefreshCw,
  Upload,
  kitoHeadRest,
  type CalendarToolbarProps,
  type CalendarViewMode,
} from "@/components/kitomail/calendar/kito-cal-bridge";

const VIEWS: CalendarViewMode[] = ["month", "week", "day", "agenda"];

/**
 * kitomail (r7z, 26.12.2026, phone, Mizu): the calendar's head. Mail's head pill, and below it one
 * row: the month (its year only in Month), Today and the view menu. Outside Month the name of the
 * month leads back to it. No arrows: a swipe turns the page.
 *
 * The pill and the bars at the bottom go and come back with the scrolling as in Mail
 * (components/providers/kito-head-auto-hide.tsx). While the pill is away that marks this head with
 * `data-kito-kal-weg`: kitomail.css (1z-z219) then moves the row up and makes it glass; with the
 * pill there it is opaque.
 *
 * `data-kito-kal-ansicht` names the view for the stylesheet, `data-kito-kal-suche` the open search.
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
}: CalendarToolbarProps) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [myCalendarsOpen, setMyCalendarsOpen] = useState(false);

  // Another view starts with everything in place; its own way to its first position is no scrolling.
  const shownView = useRef(viewMode);
  useEffect(() => {
    if (shownView.current === viewMode) return;
    shownView.current = viewMode;
    kitoHeadRest();
  }, [viewMode]);

  const searching = !!mobileSearchField;
  const inMonth = viewMode === "month";
  const hasDates = viewMode !== "tasks" && !title;
  // What is on screen, which may have been scrolled away from the selected day.
  const shown = visibleDate ?? selectedDate;
  const monthName = new Intl.DateTimeFormat(locale, { month: "long" }).format(shown);
  const views = enableCalendarTasks ? [...VIEWS, "tasks" as const] : VIEWS;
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
    <div data-kito-kal-kopf="" data-kito-kal-ansicht={viewMode} data-kito-kal-suche={searching ? "" : undefined}>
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
      {!searching && (
        <div data-kito-kal-band="">
          {!hasDates || inMonth ? (
            <div data-kito-kal-titel="">
              <span>{hasDates ? monthName : title ?? t("views.tasks")}</span>
              {hasDates && <small>{new Intl.DateTimeFormat(locale, { year: "numeric" }).format(shown)}</small>}
            </div>
          ) : (
            <button
              type="button"
              data-kito-kal-titel=""
              aria-label={`${monthName}, ${t("back_to_month")}`}
              onClick={onNavigateBack ?? (() => onViewModeChange("month"))}
            >
              <ChevronLeft aria-hidden="true" />
              <span>{monthName}</span>
            </button>
          )}
          {hasDates && (
            <button type="button" data-kito-kal-knopf="" onClick={() => { kitoHeadRest(); onToday(); }}>
              {t("views.today")}
            </button>
          )}
          {showViewSwitcher && (
            // The system's own menu: a native select over the pill.
            <label data-kito-kal-knopf="">
              <span aria-hidden="true">{t(`views.${viewMode}`)}</span>
              <ChevronDown aria-hidden="true" />
              <select
                data-kito-kal-wahl=""
                value={viewMode}
                onChange={(e) => onViewModeChange(e.target.value as CalendarViewMode)}
                aria-label={t("toolbar.select_view", { view: t(`views.${viewMode}`) })}
              >
                {views.map((v) => (
                  <option key={v} value={v}>{t(`views.${v}`)}</option>
                ))}
              </select>
            </label>
          )}
        </div>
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
