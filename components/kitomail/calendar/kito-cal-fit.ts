/**
 * kitomail (30.12.2026): how many entries of a week fit, as Bulwark did it up to 1.22: "+2" takes the
 * last line. Since 1.26 Bulwark's own month has its "+2" beside the date and counts otherwise; ours
 * (kito-cal-week.tsx, kito-cal-whole.tsx) keep it in the last line.
 */
interface FitSegment { startIndex: number; span: number; row: number }

/**
 * What a fixed-height week shows of each day (pim-6). A day with no more
 * entries than `capacity` rows shows them all; a fuller one shows one row
 * fewer and "+n more" in the last. An event over several days shows only
 * where all its days have room for its row, and counts as more elsewhere.
 * `limits[d]` is the first row day d doesn't draw an entry in (its "+n more"
 * row when `hidden[d]` > 0). With `moreInHeader` the link sits beside the
 * date instead and every row shows an entry: a week of one row (150 % zoom)
 * shows each day's first event, not a lone "+2 more".
 */
export function fitMonthWeek(
  segments: FitSegment[],
  dayEventRows: number[],
  dayTaskCounts: number[],
  capacity: number,
  moreInHeader = false,
): { limits: number[]; hidden: number[]; isShown: (segment: FitSegment) => boolean } {
  const limits = dayEventRows.map((rows, d) => (!moreInHeader && rows + dayTaskCounts[d] > capacity ? capacity - 1 : capacity));
  const isShown = (segment: FitSegment) => {
    for (let d = segment.startIndex; d < segment.startIndex + segment.span; d++) {
      if (segment.row >= limits[d]) return false;
    }
    return true;
  };
  const countHidden = () => limits.map((limit, d) => {
    const events = segments.filter((s) => d >= s.startIndex && d < s.startIndex + s.span && !isShown(s)).length;
    const tasks = dayTaskCounts[d] - Math.min(dayTaskCounts[d], Math.max(0, limit - dayEventRows[d]));
    return events + tasks;
  });
  let hidden = countHidden();
  // An event hidden for a neighbour's sake needs a "+n more" row here too.
  for (let pass = 0; !moreInHeader && pass < limits.length; pass++) {
    let changed = false;
    hidden.forEach((count, d) => {
      if (count > 0 && limits[d] === capacity) {
        limits[d] = capacity - 1;
        changed = true;
      }
    });
    if (!changed) break;
    hidden = countHidden();
  }
  return { limits, hidden, isShown };
}
