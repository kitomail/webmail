"use client";

import type { ReactNode } from "react";
import { useKitoCalNamed } from "@/components/kitomail/calendar/kito-cal-shown";

/**
 * kitomail (r8q, 28.12.2026): the name of a month (yyyy-MM) or a year (yyyy) in its list. Once the
 * head says it the name itself lies right behind the head, whose glass would show it a second time:
 * `data-kito-kal-name="head"` marks it and kitomail.css (1z-z232) takes it away while the whole head
 * is there.
 */
export function KitoCalName({ of, top, children }: { of: string; top?: number; children: ReactNode }) {
  const named = useKitoCalNamed(of);
  return <h2 data-kito-kal-name={named ? "head" : ""} style={{ top }}>{children}</h2>;
}
