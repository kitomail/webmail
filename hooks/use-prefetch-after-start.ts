"use client";

import { useEffect, useState } from "react";

/** How long links on the bare app root wait for the mail view's address before they prefetch anyway. */
export const START_PREFETCH_TIMEOUT_MS = 5000;

/** kitomail (r9j): how often the rail's links look whether the pages they fetched ahead are still there. */
export const PAGES_LOOK_MS = 60_000;

let ready = false;

/**
 * Whether the app's own links (the rail's Calendar, Contacts, Files, Settings)
 * may prefetch their routes yet. Not on the bare app root while the page
 * starts: the mail view rewrites "/" to its folder's address as it comes up,
 * and Next prefetches every visible link again when the address changes, so
 * links that prefetched before that sent each request twice, while the first
 * rows were still on their way. Once the address has moved on (or after
 * START_PREFETCH_TIMEOUT_MS on "/") they prefetch as before, and so does any
 * rail mounted later.
 */
export function usePrefetchAfterStart(pathname: string): boolean {
  const atRoot = pathname === "/";
  const [timedOut, setTimedOut] = useState(false);
  if (!atRoot) ready = true;
  useEffect(() => {
    if (ready || !atRoot) return;
    const timer = setTimeout(() => {
      ready = true;
      setTimedOut(true);
    }, START_PREFETCH_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [atRoot]);
  return ready || timedOut || !atRoot;
}

/**
 * kitomail (r9j): whether the rail's links fetch their whole page ahead
 * (`prefetch` of next/link). Without it a tap on Calendar first asked the
 * server for the page and only then changed over: a round trip on every
 * change, and over a phone's network often long enough for the loading bar.
 * A page here is the same few hundred bytes for everybody, its app and the
 * segments of the address; what it shows comes over JMAP as before.
 *
 * Next drops such a page after five minutes (experimental.staleTimes.static
 * in next.config.ts). So the links look again when the app comes back into
 * view, and every PAGES_LOOK_MS while it is: for one render they don't
 * prefetch, which makes them start over. A page that is still there costs no
 * request.
 */
export function usePagesAhead(pathname: string): boolean {
  const started = usePrefetchAfterStart(pathname);
  const [again, setAgain] = useState(false);
  useEffect(() => {
    if (!started) return;
    if (again) {
      setAgain(false);
      return;
    }
    const look = () => {
      if (document.visibilityState !== "hidden") setAgain(true);
    };
    const timer = setInterval(look, PAGES_LOOK_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [started, again]);
  return started && !again;
}
