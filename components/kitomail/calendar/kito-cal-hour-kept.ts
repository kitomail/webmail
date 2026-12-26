/**
 * kitomail (r8c, 26.12.2026): the time the day is to open at (minutes from midnight), when "+3" in
 * the week led there. Taken once.
 */
let minutes: number | null = null;

export function keepKitoCalHour(next: number | null): void {
  minutes = next;
}

export function takeKitoCalHour(): number | null {
  const kept = minutes;
  minutes = null;
  return kept;
}
