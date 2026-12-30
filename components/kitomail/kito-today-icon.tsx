/**
 * kitomail (r8y, 30.12.2026): the calendar's button for today on the phone, a calendar sheet with
 * the day's number. The word took the place the month and its year need. The number is for the eye:
 * the button has its name in aria-label.
 *
 * Without hooks: the calendar's loading picture is drawn on the server, where the day is not known,
 * and leaves the sheet empty.
 */
export function KitoTodayIcon({ day }: { day?: number }) {
  return (
    <svg data-kito-heute="" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <rect x="2" y="3.2" width="18" height="17" rx="3.4" />
      <path d="M2.6 6.9h16.8" strokeWidth="2.6" strokeLinecap="butt" />
      <path d="M7 1.4v2.4M15 1.4v2.4" />
      {day !== undefined && <text x="11" y="17.3" textAnchor="middle" fontSize="9.8" fontWeight="700" fill="currentColor" stroke="none">{day}</text>}
    </svg>
  );
}
