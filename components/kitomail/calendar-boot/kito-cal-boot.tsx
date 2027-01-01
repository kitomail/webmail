import type { ReactNode } from "react";
import type { CalendarSkeletonText } from "@/components/boot-skeleton/calendar-skeleton";
import { Bar, Circle, repeat, textWidth } from "@/components/boot-skeleton/kit";
import { KitoTodayIcon } from "@/components/kitomail/kito-today-icon";
import { ChevronDown, ChevronLeft, Menu, Plus, Search, UnfoldVertical } from "@/components/icons";
import type { CalendarViewMode as AnyViewMode, TeamViewMode } from "@/stores/calendar/types";

/** The phone has no team views. */
type CalendarViewMode = Exclude<AnyViewMode, TeamViewMode>;

/**
 * kitomail (r8d, 26.12.2026): the phone's calendar in Mizu while it loads, in the shapes of the
 * finished page (components/kitomail/calendar): the pill, the row with Today and the view menu, and
 * what the view has under it.
 *
 * It is drawn on the server, before the app runs: no hooks, and nothing of the calendar's block,
 * which is for the browser. The boot script names the view on <html> (`boot-cal-*`). It is there in
 * every design and hidden; kitomail.css (1z-z222) shows it on the phone in Mizu in the place of
 * Bulwark's. Only words that are the same in the finished page stand in it, all else is a shape.
 */
const VIEWS: CalendarViewMode[] = ["month", "week", "day", "agenda", "tasks"];

/** Shown for the view on <html>. */
const SHOWN: Record<CalendarViewMode, string> = {
  month: "hidden boot-cal-month:block",
  week: "hidden boot-cal-week:block",
  day: "hidden boot-cal-day:block",
  agenda: "hidden boot-cal-agenda:block",
  tasks: "hidden boot-cal-tasks:block",
};

export function KitoCalBoot({ text }: { text?: CalendarSkeletonText }) {
  return (
    <div data-kito-kal-boot="" aria-hidden="true" className="hidden">
      {VIEWS.map((view) => (
        <div key={view} data-kito-kal-boot-seite={view} className={SHOWN[view]}>
          <div data-kito-kal-boot-pille="">
            <Menu />
            {view === "tasks" ? <b>{text?.title}</b> : <><Search /><span>{text?.search}</span></>}
            <Circle />
          </div>
          <div data-kito-kal-boot-zeile="">
            {view !== "tasks" && <ChevronLeft />}
            {view === "tasks" ? <b>{text?.views?.tasks}</b> : <Bar w="9rem" />}
            {view !== "tasks" && <span data-heute=""><KitoTodayIcon /></span>}
            {text?.views && <span>{text.views[view]}<ChevronDown /></span>}
          </div>
          <KitoCalBootView view={view} text={text} />
        </div>
      ))}
    </div>
  );
}

/** What a view has under the head's row. `inPage`: the head is there already, with the weekdays. */
export function KitoCalBootView({ view, text, inPage = false }: { view: CalendarViewMode; text?: CalendarSkeletonText; inPage?: boolean }) {
  return (
    <div data-kito-kal-boot-bild={view} aria-hidden="true">
      {!inPage && view !== "tasks" && <Seven><Bar w=".6rem" /></Seven>}
      {view === "month" && repeat(6, () => <Seven tall><Bar w="1.2rem" /></Seven>)}
      {(view === "week" || view === "day" || view === "agenda") && <Seven strip><Circle /></Seven>}
      {view === "day" && <div data-datum=""><UnfoldVertical /><Bar w="11rem" /></div>}
      {(view === "week" || view === "day") && repeat(9, () => <div data-stunde=""><Bar w="1.9rem" /></div>)}
      {view === "agenda" && repeat(4, (i) => (
        <div data-tag="">
          <Bar w={textWidth(i, 30, 20)} />
          {repeat(1 + (i % 2), (j) => <Line w={textWidth(i * 2 + j, 30, 35)}><Bar w="2.6rem" /></Line>)}
        </div>
      ))}
      {view === "tasks" && (
        <>
          <div data-filter="">{text?.taskFilters?.map((word) => <span key={word}>{word}</span>)}</div>
          <div data-neu=""><Plus /><span>{text?.quickAdd}</span></div>
          {repeat(8, (i) => <Line w={textWidth(i, 30, 35)}><i /></Line>)}
        </>
      )}
    </div>
  );
}

/** Seven columns: the weekdays, a week of the month, or the strip of days. */
function Seven({ tall, strip, children }: { tall?: boolean; strip?: boolean; children: ReactNode }) {
  return <div data-sieben="" data-woche={tall ? "" : undefined} data-streifen={strip ? "" : undefined}>{repeat(7, () => <span>{children}</span>)}</div>;
}

/** A line of a list: what stands first (a time, a ring), and two lines of text. */
function Line({ w, children }: { w: string; children: ReactNode }) {
  return (
    <div data-zeile="">
      <span>{children}</span>
      <span><Bar w={w} /><Bar w="5rem" /></span>
    </div>
  );
}
