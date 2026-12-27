/**
 * kitomail (r8c, 26.12.2026): the time the day is to open at (minutes from midnight), when "+3" in
 * the week led there. Taken once.
 */
let minutes: number | null = null;
let minutesLeft: number | null = null;

export function keepKitoCalHour(next: number | null): void {
  minutes = next;
}

export function takeKitoCalHour(): number | null {
  const kept = minutes;
  minutes = null;
  return kept;
}

/** r8i: the time the week or the day was at as it went (use-kito-cal-steps.ts keeps it for Back). */
export function leaveKitoCalHour(last: number): void {
  minutesLeft = last;
}

export function takeKitoCalHourLeft(): number | null {
  const kept = minutesLeft;
  minutesLeft = null;
  return kept;
}
