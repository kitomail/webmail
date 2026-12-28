import type { ListDateSection } from "./list-date-groups";
import { getWallClock } from "./timezone";

/**
 * kitomail (28.12.2026): the message list by day, week, month and year. Today,
 * Yesterday, This week, Last week, This month, then every month of this year
 * and the year before under its name, and a whole year for anything older.
 *
 * Bulwark's own groups (lib/list-date-groups) end with Older, which took in
 * everything before last month. The list uses these instead; how threads
 * become sections stays Bulwark's (sectionThreadsByDate).
 */
export type KitoListPeriod =
  | "today" | "yesterday" | "this_week" | "last_week" | "this_month"
  | `month-${number}-${number}` | `year-${number}` | "undated";

const DAY_MS = 86_400_000;

/**
 * Tells the period a date goes under, as of `now`. Days are calendar days in
 * `timeZone`; a week starts on `firstDayOfWeek` (0 Sunday, 1 Monday,
 * 6 Saturday), as in the calendar. A date in the future is Today. Made once
 * per list, so today is worked out once and not for every row.
 */
export function kitoListPeriods(now: Date, timeZone: string, firstDayOfWeek: number): (date: Date | string) => KitoListPeriod {
  const today = getWallClock(now, timeZone);
  const todayDay = Date.UTC(today.year, today.month - 1, today.day) / DAY_MS;
  const weekday = new Date(todayDay * DAY_MS).getUTCDay();
  const weekStart = todayDay - ((weekday - firstDayOfWeek + 7) % 7);
  return (date) => {
    const d = typeof date === "string" ? new Date(date) : date;
    if (Number.isNaN(d.getTime())) return "undated";
    const at = getWallClock(d, timeZone);
    const day = Date.UTC(at.year, at.month - 1, at.day) / DAY_MS;
    if (day >= todayDay) return "today";
    if (day === todayDay - 1) return "yesterday";
    if (day >= weekStart) return "this_week";
    if (day >= weekStart - 7) return "last_week";
    if (at.year === today.year && at.month === today.month) return "this_month";
    return at.year >= today.year - 1 ? `month-${at.year}-${at.month}` : `year-${at.year}`;
  };
}

/** Bulwark's own words for the periods; `date` is the `date` namespace, `list` is `email_list`. */
const WORDS: Partial<Record<string, ["list" | "date", string]>> = {
  pinned: ["list", "pinned"],
  today: ["list", "date_groups.today"],
  yesterday: ["list", "date_groups.yesterday"],
  this_week: ["date", "this_week"],
  last_week: ["list", "date_groups.last_week"],
  this_month: ["date", "this_month"],
  undated: ["list", "date_groups.older"],
};

/** The header of a period; months are named in `locale` ("December 2026"), years are the number. */
export function kitoListPeriodLabel(
  key: ListDateSection["key"],
  t: { list: (key: string) => string; date: (key: string) => string },
  locale: string | undefined,
): string {
  const word = WORDS[key];
  if (word) return t[word[0]](word[1]);
  const month = /^month-(\d+)-(\d+)$/.exec(key);
  if (month) {
    const name = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" })
      .format(new Date(Date.UTC(Number(month[1]), Number(month[2]) - 1, 1)));
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  }
  return key.replace(/^year-/, "");
}
