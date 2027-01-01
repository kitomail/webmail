"use client";

import { useEffect, useState } from "react";
import { displayNow } from "@/components/kitomail/calendar/kito-cal-bridge";
import { dayKey } from "@/components/kitomail/calendar/kito-cal-months";

/** kitomail (r8a, 26.12.2026): today (yyyy-MM-dd), also when the app stays open over midnight or comes back the next day. */
export function useKitoCalToday(): string {
  const [today, setToday] = useState(() => dayKey(displayNow()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      const now = displayNow();
      setToday(dayKey(now));
      clearTimeout(timer);
      const midnight = new Date(now);
      midnight.setHours(24, 0, 1, 0);
      timer = setTimeout(check, midnight.getTime() - now.getTime());
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
