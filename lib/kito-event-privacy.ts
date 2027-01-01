import type { Calendar, CalendarEvent } from '@/lib/jmap/types';

/**
 * kitomail (r8k, 28.12.2026): the visibility a new event starts with. Private, but public in a
 * calendar the user lets others read: private there would show them a time without a title. In
 * someone else's calendar only its owner sets it, and the server refuses anything but public.
 * An event that exists keeps what it has.
 */
export function newEventPrivacy(calendar: Pick<Calendar, 'isShared' | 'shareWith'> | null | undefined): NonNullable<CalendarEvent['privacy']> {
  if (!calendar) return 'private';
  const read = Object.values(calendar.shareWith ?? {}).some((rights) => rights?.mayReadItems);
  return calendar.isShared || read ? 'public' : 'private';
}
