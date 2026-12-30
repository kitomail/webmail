import type { CalendarEvent, Calendar } from "@/lib/jmap/types";
import { namedColorHex } from "@/lib/css-named-colors";

// A colour name ("red", as other calendar apps write it) as its hex value, so
// it draws, tints and maps to the colour-blind palette like a hex colour.
export function sanitizeColor(color: string | null | undefined, fallback = "#9B59EE"): string {
  if (!color) return fallback;
  if (/^#[0-9a-fA-F]{3,8}$/.test(color)) return color;
  if (/^(rgb|hsl)a?\([\d\s,.%/]+\)$/.test(color)) return color;
  return namedColorHex(color) ?? fallback;
}

export function getEventColor(event: CalendarEvent, calendar?: Calendar): string {
  // kitomail (r8k, 28.12.2026): an event has its calendar's colour, always. One of its own, from
  // before or from another app, stays on the server and is not shown.
  return sanitizeColor(calendar ? calendar.color : event.color);
}
