"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * kitomail (r4m, 13.12.2026): on the phone each folder opened from its parent is a step in
 * the browser history, so the back swipe (Back) goes one folder up, as the arrow does. The step
 * is made on the tap, before the folder is drawn: iOS takes its back-swipe picture then. Going
 * up by the arrow or the path to the folder the step came from goes back through that step
 * instead of adding one; a jump elsewhere takes the place of the step on screen.
 */
export const KITO_FOLDER_KEY = "__kitoFolder";
export interface KitoFolderStep { path: string; parent: string }

export function kitoParentPath(path: string): string {
  const parts = path.split("/").filter(Boolean);
  parts.pop();
  return parts.length ? `/${parts.join("/")}` : "/";
}

interface Options {
  enabled: boolean;
  currentPath: string;
  /** Opens a folder by its path (a Back into a step). */
  openPath: (path: string) => void;
  /** Whether the window still shows Files after a Back (else another page takes over). */
  stillHere: () => boolean;
}

/** Returns `step(path)`: true when the move was handed to Back (the caller then does nothing). */
export function useKitoFolderSteps({ enabled, currentPath, openPath, stillHere }: Options) {
  const currentRef = useRef(currentPath);
  currentRef.current = currentPath;
  const openRef = useRef(openPath);
  openRef.current = openPath;
  const stillHereRef = useRef(stillHere);
  stillHereRef.current = stillHere;

  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const onPop = (event: PopStateEvent) => {
      // Back out of Files altogether: the page that comes takes over.
      if (!stillHereRef.current()) return;
      const raw = (event.state ?? {}) as Record<string, unknown>;
      // A preview or another layer closing is not a folder step.
      if (raw.__closeOnBack) return;
      const step = raw[KITO_FOLDER_KEY] as KitoFolderStep | undefined;
      const target = step?.path ?? "/";
      if (target === currentRef.current) return;
      openRef.current(target);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [enabled]);

  return useCallback((path: string): boolean => {
    if (!enabled || typeof window === "undefined") return false;
    const here = currentRef.current;
    if (path === here) return false;
    const state = (window.history.state ?? {}) as Record<string, unknown>;
    const step = state[KITO_FOLDER_KEY] as KitoFolderStep | undefined;
    if (kitoParentPath(path) === here) {
      const next: KitoFolderStep = { path, parent: here };
      window.history.pushState({ ...state, [KITO_FOLDER_KEY]: next }, "");
      return false;
    }
    if (step && step.parent === path) {
      // One folder up the way it came: Back, which opens it (above).
      window.history.back();
      return true;
    }
    if (step) {
      const moved: KitoFolderStep = { path, parent: step.parent };
      window.history.replaceState({ ...state, [KITO_FOLDER_KEY]: moved }, "");
    }
    return false;
  }, [enabled]);
}
